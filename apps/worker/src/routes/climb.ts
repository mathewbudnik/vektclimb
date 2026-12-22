// GET /api/climbs/:id: everything the climb page shows about one climb, game-free (no XP, territory, holder or bounty).
// Works signed in or out; a signed-in viewer also gets their own send and project, and who else sent it.
import { ClimbPageSchema, gradeLabelOf, pieceName, isGymSlug, type ClimbPage, type ClimbSenders, type WallKind } from '@vekt/shared';
import { Hono } from 'hono';
import { getAuth, requirePlayer } from '../auth';
import { crewOrFollower, relationsOf } from '../feed/person';
import { heldIds, inChunks, marks, namesSeenBy } from '../names';
import type { Env } from '../index';
import { hiddenGradeSets, hidesSetters } from '../setter/climberView';
import { WALL_NAME_SQL } from '../setter/admin';
import { crowdStarsFor, ratingFor } from '../ratings';
import { localDay } from '../visits';
import { NOT_VOID, REPEAT_LIVE } from '../voids';

type Row = {
  id: string;
  wall_id: string;
  wall_name: string;
  wall_kind: string;
  gym_id: string;
  gym_slug: string;
  tz: string;
  grade_label: string;
  grade_numeric: number | null;
  hold_color: string;
  hold_color2: string | null;
  style_tags_json: string | null;
  consensus_grade: number | null;
  set_at: number | null;
  set_started_at: number;
  live: number;
  setter_ids_json: string | null;
};

const MAX_SENDERS = 10;
/** The Who sent it list: the latest this many. */
const LIST_SENDERS = 200;
// A real send: not a repeat and past any hold. Whether it scored for territory is none of this page's business.
// A deleted send is not one; a repeat counts when its unique send was deleted (REPEAT_LIVE).
export const REAL_SEND = `(a.is_repeat = 0 OR ${REPEAT_LIVE}) AND (a.hold_until IS NULL OR a.hold_until <= ?) AND ${NOT_VOID}`;

const strings = (json: string | null): string[] => {
  try {
    const v: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [];
  } catch {
    return [];
  }
};

export async function viewerId(c: { req: { raw: Request }; env: Env } & Parameters<typeof getAuth>[0]): Promise<string | null> {
  if (!c.req.raw.headers.get('cookie') && !c.req.raw.headers.get('authorization')) return null;
  try {
    const id = (await getAuth(c).api.getSession({ headers: c.req.raw.headers }))?.user.id;
    if (!id) return null;
    // Only a finished, live profile gets the viewer-specific parts (as requirePlayer decides); the rest read as signed out.
    const p = await c.env.DB.prepare('SELECT birth_year, deleted_at FROM players WHERE id = ?').bind(id).first<{ birth_year: number | null; deleted_at: number | null }>();
    return p && p.birth_year != null && p.deleted_at == null ? id : null;
  } catch {
    return null;
  }
}

export const climbPageRoutes = new Hono<{ Bindings: Env }>();

climbPageRoutes.get('/:id', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');
  const db = c.env.DB;
  const id = c.req.param('id');
  const now = Date.now();

  const row = await db
    .prepare(
      `SELECT c.id, w.id AS wall_id, ${WALL_NAME_SQL} AS wall_name, coalesce(sw.kind, w.kind) AS wall_kind, g.id AS gym_id, g.slug AS gym_slug, g.timezone AS tz,
              c.grade_label, c.grade_numeric, c.hold_color, c.hold_color2, c.style_tags_json, c.consensus_grade, c.set_at, s.started_at AS set_started_at,
              (s.status != 'archived' AND c.removed_at IS NULL) AS live,
              (SELECT x.setter_ids_json FROM setter_climbs x WHERE x.live_climb_id = c.id AND x.deleted_at IS NULL ORDER BY x.created_at DESC, x.id DESC LIMIT 1) AS setter_ids_json
       FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
       LEFT JOIN setter_walls sw ON sw.wall_id = w.id
       WHERE c.id = ?`,
    )
    .bind(id)
    .first<Row>();
  if (!row) return c.json({ error: 'climb_not_found' }, 404);

  const kind: WallKind = row.wall_kind === 'rope' ? 'rope' : 'boulder';
  const viewer = await viewerId(c);
  const [gradeHidden, hideSetters, sends, tags, staff, crowdStars] = await Promise.all([
    hiddenGradeSets(db, row.gym_id, now),
    hidesSetters(db, row.gym_id),
    senderCount(db, id, now),
    db
      .prepare(
        `SELECT tag, count(*) AS count FROM (
           SELECT terrain AS tag, user_id FROM climb_tags WHERE climb_id = ?1 UNION ALL
           SELECT hold, user_id FROM climb_tags WHERE climb_id = ?1 UNION ALL
           SELECT movement, user_id FROM climb_tags WHERE climb_id = ?1
         ) t JOIN players p ON p.id = t.user_id WHERE t.tag IS NOT NULL AND p.deleted_at IS NULL
         GROUP BY t.tag ORDER BY count(*) DESC, t.tag`,
      )
      .bind(id)
      .all<{ tag: string; count: number }>(),
    db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(row.gym_id).all<{ id: string; name: string }>(),
    crowdStarsFor(db, id),
  ]);

  const hidden = gradeHidden?.(row.set_started_at, kind) ?? false;
  const staffNames = new Map(staff.results.map((s) => [s.id, s.name]));
  const climberTags = tags.results;

  let youSent = false;
  let youProject = false;
  let recentSenders: ClimbPage['recentSenders'] = [];
  let rating: ClimbPage['rating'] = null;
  if (viewer) {
    const [mine, project, senders, ratings] = await Promise.all([
      db.prepare(`SELECT 1 AS x FROM ascents a WHERE a.user_id = ? AND a.climb_id = ? AND ${REAL_SEND} LIMIT 1`).bind(viewer, id, now).first(),
      db.prepare('SELECT 1 AS x FROM projects WHERE user_id = ? AND climb_id = ?').bind(viewer, id).first(),
      sendersFor(db, viewer, row, now, MAX_SENDERS),
      ratingFor(db, { climbId: id, viewerId: viewer, gradeHidden: hidden || row.grade_numeric == null }),
    ]);
    youSent = mine != null;
    youProject = project != null;
    recentSenders = senders;
    rating = ratings;
  }

  const body: ClimbPage = {
    id: row.id,
    gymSlug: row.gym_slug,
    wallId: row.wall_id,
    wallName: isGymSlug(row.gym_slug) ? pieceName(row.gym_slug, row.wall_name) : row.wall_name,
    grade: hidden ? gradeLabelOf(null, kind) : row.grade_label,
    gradeNumeric: hidden ? null : row.grade_numeric,
    kind,
    holdColor: row.hold_color,
    holdColor2: row.hold_color2,
    setDate: row.set_at ?? row.set_started_at,
    setters: hideSetters ? [] : strings(row.setter_ids_json).flatMap((s) => staffNames.get(s) ?? []),
    setterTags: strings(row.style_tags_json),
    climberTags,
    crowdGrade: hidden ? null : row.consensus_grade,
    sends,
    recentSenders,
    youSent,
    youProject,
    live: row.live === 1,
    rating,
    crowdStars,
  };
  return c.json(ClimbPageSchema.parse(body));
});

climbPageRoutes.get('/:id/senders', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const db = c.env.DB;
  const id = c.req.param('id');
  const now = Date.now();
  const row = await db
    .prepare('SELECT c.id, g.slug AS gym_slug, g.timezone AS tz FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id WHERE c.id = ?')
    .bind(id)
    .first<SentAt>();
  if (!row) return c.json({ error: 'climb_not_found' }, 404);
  const [total, senders] = await Promise.all([senderCount(db, id, now), sendersFor(db, player.id, row, now, LIST_SENDERS)]);
  const people = senders.map(({ id: userId, ...s }) => ({ userId, own: userId === player.id, ...s }));
  return c.json({ people, unnamed: Math.max(0, total - people.length) } satisfies ClimbSenders);
});

/** Every climber with a real send of it, named or not. */
async function senderCount(db: D1Database, climbId: string, now: number): Promise<number> {
  const row = await db
    .prepare(
      `SELECT count(DISTINCT a.user_id) AS n FROM ascents a JOIN players p ON p.id = a.user_id
       WHERE a.climb_id = ? AND p.is_character = 0 AND p.deleted_at IS NULL AND ${REAL_SEND}`,
    )
    .bind(climbId, now)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

type SentAt = Pick<Row, 'id' | 'gym_slug' | 'tz'>;

/**
 * The latest senders the viewer may see: nobody blocked either way, no private session (but the viewer's own), no private
 * account unless the viewer is its crew or followed it before, no hidden or held name unless that climber is in the viewer's
 * crew, no character, deleted or suspended account.
 */
async function sendersFor(db: D1Database, viewer: string, row: SentAt, now: number, max: number): Promise<ClimbPage['recentSenders']> {
  const [rel, { results }] = await Promise.all([
    relationsOf(db, viewer),
    db
      .prepare(
        `SELECT a.user_id, a.effective_at AS at, a.is_flash AS flash, p.show_name, p.private_account AS priv, coalesce(p.suspended_until, 0) > ? AS closed FROM ascents a JOIN players p ON p.id = a.user_id
         WHERE a.climb_id = ? AND p.is_character = 0 AND p.deleted_at IS NULL AND ${REAL_SEND}
         ORDER BY a.effective_at DESC, a.id DESC LIMIT ?`,
      )
      .bind(now, row.id, now, max * 20)
      .all<{ user_id: string; at: number; flash: number; show_name: number; priv: number; closed: number }>(),
  ]);
  const { blocked, crew } = rel;
  const ids = [...new Set(results.map((r) => r.user_id))];
  const [held, priv] = await Promise.all([
    heldIds(db, 'player', ids),
    inChunks(ids, async (chunk) => {
      const r = await db
        .prepare(`SELECT user_id, day FROM session_privacy WHERE private = 1 AND gym_slug = ? AND user_id IN (${marks(chunk.length)})`)
        .bind(row.gym_slug, ...chunk)
        .all<{ user_id: string; day: string }>();
      return r.results;
    }),
  ]);
  const privateDays = new Set(priv.map((p) => `${p.user_id}|${p.day}`));
  const seen = new Set<string>();
  const shown = results.filter((r) => {
    if (seen.has(r.user_id) || blocked.has(r.user_id)) return false;
    const self = r.user_id === viewer;
    if (!self && (r.closed === 1 || (r.priv === 1 && !crewOrFollower(rel, r.user_id)))) return false;
    if (!self && privateDays.has(`${r.user_id}|${localDay(r.at, row.tz)}`)) return false;
    if (!self && (r.show_name === 0 || held.has(r.user_id)) && !crew.has(r.user_id)) return false;
    seen.add(r.user_id);
    return true;
  }).slice(0, max);
  const names = await namesSeenBy(db, viewer, shown.map((r) => r.user_id));
  return shown.map((r) => ({ id: r.user_id, name: names.get(r.user_id) ?? '', at: r.at, flash: r.flash === 1 }));
}
