// K14: the gym page and staff posts. GET /api/gyms/:slug/page (News, New this week, Classics), POST /api/gyms/:slug/posts,
// DELETE /api/gyms/:slug/posts/:id. Staff are found by email in `setter_staff`, read only: `requireStaff` is never called here
// because it writes (it adds an owner row and fills `user_id`). Game-free: nothing here reads XP, territory or the league.
import {
  CLASSIC_MIN_RATERS,
  CLASSIC_MIN_STARS,
  CLASSICS_MAX,
  GYM_NEWS_DAYS,
  GYM_NEWS_MAX,
  GYM_POST_MAX,
  GymHoursSchema,
  GymPageSchema,
  GymPostBodySchema,
  GymSlugSchema,
  NEW_THIS_WEEK_MAX,
  gradeLabelOf,
  isGymSlug,
  pieceName,
  type GymClimbRow,
  type GymNewsItem,
  type GymNewsPost,
  type WallKind,
} from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { getAuth, ownerEmails, refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { isClean } from '../moderation';
import { WALL_NAME_SQL } from '../setter/admin';
import { hiddenGradeSets, hidesSetters } from '../setter/climberView';
import { NOT_VOID } from '../voids';
import { gymBySlug } from './gym';

const NO_STORE = 'private, no-store';
const DAY_MS = 86_400_000;
/** Posts a gym may have in any rolling 24 hours (deleted ones count). */
export const GYM_POSTS_PER_DAY = 10;

type C = Context<{ Bindings: Env }>;
type GymRef = { id: string; slug: string; name: string };

const fail = (error: string, status: 400 | 404, extra: Record<string, unknown> = {}) =>
  Response.json({ error, ...extra }, { status, headers: { 'Cache-Control': NO_STORE } });
const notStaff = () => Response.json({ error: 'not_staff' }, { status: 403, headers: { 'Cache-Control': NO_STORE } });

/** The gym named in the URL, or the 400/404 to send. */
async function gymFor(c: C): Promise<GymRef | Response> {
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return fail('bad_slug', 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  return gym ? { id: gym.id, slug: gym.slug, name: gym.name } : fail('gym_not_found', 404);
}

/**
 * The viewer's staff standing at a gym: their `setter_staff` row there (any role, not removed), matched by lower-cased email,
 * or an owner (`OWNER_EMAILS`) with no row. Null when neither. Reads only.
 */
export async function staffAt(c: C, gymId: string): Promise<{ staffId: string | null } | null> {
  const session = await getAuth(c).api.getSession({ headers: c.req.raw.headers });
  const email = session?.user.email?.trim().toLowerCase();
  if (!email) return null;
  const row = await c.env.DB
    .prepare('SELECT id FROM setter_staff WHERE gym_id = ? AND email = ? AND removed_at IS NULL')
    .bind(gymId, email)
    .first<{ id: string }>();
  if (row) return { staffId: row.id };
  return ownerEmails(c.env).has(email) ? { staffId: null } : null;
}

type StaffName = { id: string; name: string; email: string };
/** Staff names by row id. A name that is just the email's local part is what an owner's auto-added row gets, so it is left out (the gym's name shows instead). */
const nameMap = (rows: StaffName[]): Map<string, string> =>
  new Map(rows.filter((s) => s.name.toLowerCase() !== s.email.split('@')[0]!.toLowerCase()).map((s) => [s.id, s.name]));

/** The name a post shows: the poster's staff name, unless the gym hides setters or the poster has no staff row (then the gym's). */
const authorOf = (gym: GymRef, hideSetters: boolean, staffId: string | null, names: Map<string, string>): { author: string; fromGym: boolean } => {
  const name = !hideSetters && staffId ? names.get(staffId) : undefined;
  return name ? { author: name, fromGym: false } : { author: gym.name, fromGym: true };
};

type ClimbRow = {
  id: string;
  wall_id: string;
  wall_name: string;
  wall_kind: string;
  grade_label: string;
  hold_color: string;
  hold_color2: string | null;
  set_date: number;
  set_started_at: number;
};

const CLIMB_COLUMNS = `c.id, w.id AS wall_id, ${WALL_NAME_SQL} AS wall_name, coalesce(sw.kind, w.kind) AS wall_kind, c.grade_label, c.hold_color, c.hold_color2,
  coalesce(c.set_at, s.started_at) AS set_date, s.started_at AS set_started_at`;
const LIVE_FROM = `FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id LEFT JOIN setter_walls sw ON sw.wall_id = w.id`;
const NEW_FROM = `${LIVE_FROM}
  WHERE w.gym_id = ?1 AND s.status != 'archived' AND c.removed_at IS NULL
    AND coalesce(c.set_at, s.started_at) > ?2 AND coalesce(c.set_at, s.started_at) <= ?3`;

export const gymPageRoutes = new Hono<{ Bindings: Env }>();

gymPageRoutes.get('/:slug/page', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
  const gym = await gymFor(c);
  if (gym instanceof Response) return gym;
  const db = c.env.DB;
  const now = Date.now();

  const [staff, hideSetters, hidden, staffNames, sets, postRows, fresh, freshTotal, classics, mine, clock] = await Promise.all([
    staffAt(c, gym.id),
    hidesSetters(db, gym.id),
    hiddenGradeSets(db, gym.id, now),
    db.prepare('SELECT id, name, email FROM setter_staff WHERE gym_id = ?').bind(gym.id).all<StaffName>(),
    db
      .prepare(
        `SELECT s.id, w.id AS wall_id, ${WALL_NAME_SQL} AS wall_name, s.started_at AS at,
                (SELECT count(*) FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL) AS climbs
         FROM sets s JOIN walls w ON w.id = s.wall_id
         WHERE w.gym_id = ?1 AND s.status != 'archived' AND s.started_at > ?2 AND s.started_at <= ?3
           AND EXISTS (SELECT 1 FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL)
         ORDER BY s.started_at DESC, s.id LIMIT ?4`,
      )
      .bind(gym.id, now - GYM_NEWS_DAYS * DAY_MS, now, GYM_NEWS_MAX)
      .all<{ id: string; wall_id: string; wall_name: string; at: number; climbs: number }>(),
    db
      .prepare(
        `SELECT k.id, k.author_id, k.staff_id, k.body, k.created_at FROM gym_posts k JOIN players p ON p.id = k.author_id
         WHERE k.gym_id = ?1 AND k.deleted_at IS NULL AND k.created_at > ?3 AND p.deleted_at IS NULL
           AND (k.author_id = ?2 OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'gym_post' AND h.target_id = k.id AND h.resolved_at IS NULL))
           AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ?2 AND r.target_type = 'gym_post' AND r.target_id = k.id)
         ORDER BY k.created_at DESC, k.id DESC LIMIT ?4`,
      )
      .bind(gym.id, player.id, now - GYM_NEWS_DAYS * DAY_MS, GYM_NEWS_MAX)
      .all<{ id: string; author_id: string; staff_id: string | null; body: string; created_at: number }>(),
    db
      .prepare(`SELECT ${CLIMB_COLUMNS} ${NEW_FROM} ORDER BY set_date DESC, w.display_order, c.spatial_index, c.id LIMIT ?4`)
      .bind(gym.id, now - 7 * DAY_MS, now, NEW_THIS_WEEK_MAX)
      .all<ClimbRow>(),
    db.prepare(`SELECT count(*) AS n ${NEW_FROM}`).bind(gym.id, now - 7 * DAY_MS, now).first<{ n: number }>(),
    // The crowd is K7's, without the viewer: their own stars never count, so probing them can't reveal the others'. A real player, not deleted, with a send that was not deleted. Membership only; the average never leaves here.
    db
      .prepare(
        `SELECT ${CLIMB_COLUMNS} ${LIVE_FROM}
         JOIN climb_ratings r ON r.climb_id = c.id JOIN players p ON p.id = r.user_id
         WHERE w.gym_id = ?1 AND s.status != 'archived' AND c.removed_at IS NULL AND r.stars IS NOT NULL
           AND p.is_character = 0 AND p.deleted_at IS NULL
           AND r.user_id != ?5
           AND EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = r.user_id AND a.climb_id = r.climb_id AND ${NOT_VOID})
         GROUP BY c.id HAVING count(r.stars) >= ?2 AND avg(r.stars) >= ?3
         ORDER BY avg(r.stars) DESC, count(r.stars) DESC, set_date DESC, c.id LIMIT ?4`,
      )
      .bind(gym.id, CLASSIC_MIN_RATERS, CLASSIC_MIN_STARS, CLASSICS_MAX, player.id)
      .all<ClimbRow>(),
    db
      .prepare(
        `SELECT EXISTS (SELECT 1 FROM gym_follows WHERE user_id = ?1 AND gym_slug = ?2) AS following,
                coalesce((SELECT home_gym_id = ?2 FROM players WHERE id = ?1), 0) AS home`,
      )
      .bind(player.id, gym.slug)
      .first<{ following: number; home: number }>(),
    db.prepare('SELECT timezone, open_hours_json FROM gyms WHERE id = ?').bind(gym.id).first<{ timezone: string; open_hours_json: string }>(),
  ]);

  const wallLabel = (name: string) => (isGymSlug(gym.slug) ? pieceName(gym.slug, name) : name);
  const climbRow = (r: ClimbRow): GymClimbRow => {
    const kind: WallKind = r.wall_kind === 'rope' ? 'rope' : 'boulder';
    return {
      climbId: r.id,
      wallId: r.wall_id,
      wallName: wallLabel(r.wall_name),
      grade: hidden?.(r.set_started_at, kind) ? gradeLabelOf(null, kind) : r.grade_label,
      kind,
      holdColor: r.hold_color,
      holdColor2: r.hold_color2,
      setDate: r.set_date,
    };
  };

  const names = nameMap(staffNames.results);
  const news: GymNewsItem[] = [
    ...postRows.results.map((p): GymNewsPost => ({ kind: 'post', id: p.id, at: p.created_at, body: p.body, ...authorOf(gym, hideSetters, p.staff_id, names), canDelete: staff !== null })),
    ...sets.results.map((s): GymNewsItem => ({ kind: 'set', id: `set:${s.id}`, at: s.at, wallId: s.wall_id, wallName: wallLabel(s.wall_name), climbs: s.climbs })),
  ]
    .sort((a, b) => b.at - a.at || (a.kind === b.kind ? 0 : a.kind === 'post' ? -1 : 1) || (a.id < b.id ? -1 : 1))
    .slice(0, GYM_NEWS_MAX);

  return c.json(
    GymPageSchema.parse({
      gym: { slug: gym.slug, name: gym.name },
      canPost: staff !== null,
      news,
      newThisWeek: fresh.results.map(climbRow),
      newThisWeekTotal: freshTotal?.n ?? 0,
      classics: classics.results.map(climbRow),
      following: mine?.following === 1,
      home: mine?.home === 1,
      hours: hoursOf(clock),
    }),
  );
});

/** The gym's opening hours for its page; null when the stored week does not read as one (the page still loads). */
function hoursOf(row: { timezone: string; open_hours_json: string } | null) {
  if (!row) return null;
  try {
    const parsed = GymHoursSchema.safeParse({ timezone: row.timezone, days: JSON.parse(row.open_hours_json) });
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Follow caps per player: the 21st gym is refused. */
export const GYM_FOLLOWS_MAX = 20;

gymPageRoutes.put('/:slug/follow', async (c) => {
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
  const player = await requirePlayer(c);
  const gym = await gymFor(c);
  if (gym instanceof Response) return gym;
  const db = c.env.DB;
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO gym_follows (user_id, gym_slug, created_at)
       SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM gym_follows WHERE user_id = ?1) < ?4`,
    )
    .bind(player.id, gym.slug, Date.now(), GYM_FOLLOWS_MAX)
    .run();
  if (r.meta.changes === 0) {
    const had = await db.prepare('SELECT 1 AS n FROM gym_follows WHERE user_id = ? AND gym_slug = ?').bind(player.id, gym.slug).first();
    if (!had) return c.json({ error: 'too_many' }, 409);
  }
  return c.json({ following: true });
});

gymPageRoutes.delete('/:slug/follow', async (c) => {
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
  const player = await requirePlayer(c);
  const gym = await gymFor(c);
  if (gym instanceof Response) return gym;
  await c.env.DB.prepare('DELETE FROM gym_follows WHERE user_id = ? AND gym_slug = ?').bind(player.id, gym.slug).run();
  return c.json({ following: false });
});

gymPageRoutes.post('/:slug/posts', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const gym = await gymFor(c);
  if (gym instanceof Response) return gym;
  // Who may post is settled before anything about the body, so a non-staff player learns nothing from the answers.
  const staff = await staffAt(c, gym.id);
  if (!staff) return notStaff();
  const parsed = GymPostBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'body', max: GYM_POST_MAX }, 400);
  await refuseIfSuspended(c, player.id);
  // The refusal names no word and echoes none: it would teach the filter.
  if (!isClean(parsed.data.body, 'comment')) return c.json({ error: 'post_not_allowed' }, 400);

  // The daily count and the insert are one statement, so parallel posts can't slip past the limit.
  const db = c.env.DB;
  const id = crypto.randomUUID();
  const now = Date.now();
  const r = await db
    .prepare(
      `INSERT INTO gym_posts (id, gym_id, author_id, staff_id, body, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6
       WHERE (SELECT count(*) FROM gym_posts WHERE gym_id = ?2 AND created_at > ?7) < ?8`,
    )
    .bind(id, gym.id, player.id, staff.staffId, parsed.data.body, now, now - DAY_MS, GYM_POSTS_PER_DAY)
    .run();
  if (r.meta.changes === 0) return c.json({ error: 'rate_limited' }, 429);

  const [hideSetters, named] = await Promise.all([
    hidesSetters(db, gym.id),
    staff.staffId ? db.prepare('SELECT id, name, email FROM setter_staff WHERE id = ?').bind(staff.staffId).all<StaffName>() : Promise.resolve({ results: [] }),
  ]);
  const post: GymNewsPost = {
    kind: 'post',
    id,
    at: now,
    body: parsed.data.body,
    ...authorOf(gym, hideSetters, staff.staffId, nameMap(named.results)),
    canDelete: true,
  };
  return c.json(post, 201);
});

gymPageRoutes.delete('/:slug/posts/:id', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const gym = await gymFor(c);
  if (gym instanceof Response) return gym;
  if (!(await staffAt(c, gym.id))) return notStaff();
  // No suspension check: a suspended staff member may still take a post down. A held post can be deleted only by its author (the app owner's Remove handles the rest). The body is wiped; the row stays for the daily count.
  const r = await c.env.DB
    .prepare(
      `UPDATE gym_posts SET deleted_at = ?1, body = '' WHERE id = ?2 AND gym_id = ?3 AND deleted_at IS NULL
         AND (author_id = ?4 OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'gym_post' AND h.target_id = gym_posts.id AND h.resolved_at IS NULL))`,
    )
    .bind(Date.now(), c.req.param('id'), gym.id, player.id)
    .run();
  if (r.meta.changes === 0) return fail('not_found', 404);
  return c.body(null, 204);
});
