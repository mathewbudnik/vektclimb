// GET /api/climbs/:id: everything the climb page shows about one climb, game-free (no XP, territory, holder or bounty).
// Works signed in or out; a signed-in viewer also gets their own send and project, and who else sent it.
import { ClimbPageSchema, gradeLabelOf, pieceName, isGymSlug, type ClimbPage, type WallKind } from '@vekt/shared';
import { Hono } from 'hono';
import { getAuth } from '../auth';
import { blockedWith } from '../blocks';
import { crewOf } from '../feed/audience';
import { heldIds, inChunks, marks, namesSeenBy } from '../names';
import type { Env } from '../index';
import { hiddenGradeSets, hidesSetters } from '../setter/climberView';
import { WALL_NAME_SQL } from '../setter/admin';
import { localDay } from '../visits';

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
// A real send: scored or logged with the game off, not a repeat, and past any hold (as the feed counts them).
const REAL_SEND = "a.is_repeat = 0 AND (a.counts_for_territory = 1 OR a.reason = 'game_off') AND (a.hold_until IS NULL OR a.hold_until <= ?)";

const strings = (json: string | null): string[] => {
  try {
    const v: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [];
  } catch {
    return [];
  }
};

async function viewerId(c: { req: { raw: Request }; env: Env } & Parameters<typeof getAuth>[0]): Promise<string | null> {
  if (!c.req.raw.headers.get('cookie') && !c.req.raw.headers.get('authorization')) return null;
  try {
    return (await getAuth(c).api.getSession({ headers: c.req.raw.headers }))?.user.id ?? null;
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
  const [gradeHidden, hideSetters, sends, tags, staff] = await Promise.all([
    hiddenGradeSets(db, row.gym_id, now),
    hidesSetters(db, row.gym_id),
    db
      .prepare(
        `SELECT count(DISTINCT a.user_id) AS n FROM ascents a JOIN players p ON p.id = a.user_id
         WHERE a.climb_id = ? AND p.is_character = 0 AND p.deleted_at IS NULL AND ${REAL_SEND}`,
      )
      .bind(id, now)
      .first<{ n: number }>(),
    db
      .prepare(`SELECT t.terrain, t.hold, t.movement FROM climb_tags t JOIN players p ON p.id = t.user_id WHERE t.climb_id = ? AND p.deleted_at IS NULL`)
      .bind(id)
      .all<{ terrain: string | null; hold: string | null; movement: string | null }>(),
    db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(row.gym_id).all<{ id: string; name: string }>(),
  ]);

  const hidden = gradeHidden?.(row.set_started_at, kind) ?? false;
  const staffNames = new Map(staff.results.map((s) => [s.id, s.name]));
  const counts = new Map<string, number>();
  for (const t of tags.results) for (const tag of [t.terrain, t.hold, t.movement]) if (tag) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const climberTags = [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

  let youSent = false;
  let youProject = false;
  let recentSenders: ClimbPage['recentSenders'] = [];
  if (viewer) {
    const [mine, project, senders] = await Promise.all([
      db.prepare('SELECT 1 AS x FROM ascents a WHERE a.user_id = ? AND a.climb_id = ? AND a.is_repeat = 0 AND (a.counts_for_territory = 1 OR a.reason = \'game_off\') LIMIT 1').bind(viewer, id).first(),
      db.prepare('SELECT 1 AS x FROM projects WHERE user_id = ? AND climb_id = ?').bind(viewer, id).first(),
      sendersFor(db, viewer, row, now),
    ]);
    youSent = mine != null;
    youProject = project != null;
    recentSenders = senders;
  }

  const body: ClimbPage = {
    id: row.id,
    gymSlug: row.gym_slug,
    wallId: row.wall_id,
    wallName: isGymSlug(row.gym_slug) ? pieceName(row.gym_slug, row.wall_name) : row.wall_name,
    grade: hidden ? gradeLabelOf(null, kind) : row.grade_label,
    gradeNumeric: hidden ? null : row.grade_numeric,
    holdColor: row.hold_color,
    holdColor2: row.hold_color2,
    setDate: row.set_at ?? row.set_started_at,
    setters: hideSetters ? [] : strings(row.setter_ids_json).flatMap((s) => staffNames.get(s) ?? []),
    setterTags: strings(row.style_tags_json),
    climberTags,
    crowdGrade: hidden ? null : row.consensus_grade,
    sends: sends?.n ?? 0,
    recentSenders,
    youSent,
    youProject,
    live: row.live === 1,
  };
  return c.json(ClimbPageSchema.parse(body));
});

/**
 * The latest senders the viewer may see, by the feed's rules: nobody blocked either way, no private session (but the
 * viewer's own), no hidden or held name unless that climber is in the viewer's crew, no character or deleted account.
 */
async function sendersFor(db: D1Database, viewer: string, row: Row, now: number): Promise<ClimbPage['recentSenders']> {
  const [blocked, crew, { results }] = await Promise.all([
    blockedWith(db, viewer),
    crewOf(db, viewer),
    db
      .prepare(
        `SELECT a.user_id, a.logged_at AS at, a.is_flash AS flash, p.show_name FROM ascents a JOIN players p ON p.id = a.user_id
         WHERE a.climb_id = ? AND p.is_character = 0 AND p.deleted_at IS NULL AND ${REAL_SEND}
         ORDER BY a.logged_at DESC, a.id DESC LIMIT 200`,
      )
      .bind(row.id, now)
      .all<{ user_id: string; at: number; flash: number; show_name: number }>(),
  ]);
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
    if (!self && privateDays.has(`${r.user_id}|${localDay(r.at, row.tz)}`)) return false;
    if (!self && (r.show_name === 0 || held.has(r.user_id)) && !crew.has(r.user_id)) return false;
    seen.add(r.user_id);
    return true;
  }).slice(0, MAX_SENDERS);
  const names = await namesSeenBy(db, viewer, shown.map((r) => r.user_id));
  return shown.map((r) => ({ id: r.user_id, name: names.get(r.user_id) ?? '', at: r.at, flash: r.flash === 1 }));
}
