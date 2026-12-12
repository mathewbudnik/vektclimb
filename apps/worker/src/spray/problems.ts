// S3: problems on spray walls. Any signed-in player who isn't suspended sets one on a published wall's current photo; the wall's
// staff don't get extra setting rights, only the right to hide.
//   POST   /api/spray/walls/:id/problems     create (the phone makes the id, so a retry creates nothing new)
//   GET    /api/spray/problems/:id           one problem with its holds' outlines and roles
//   PATCH  /api/spray/problems/:id           the setter's edit, guarded on `baseVersion`; can publish a draft
//   DELETE /api/spray/problems/:id           the setter's soft delete (a suspended player may still remove their own)
//   POST   /api/spray/problems/:id/hide      staff of the wall's gym hide or unhide a published problem
// Who reads one: any signed-in player, unless it is a draft (the setter only), hidden (the setter and that gym's staff), under a
// moderation hold (the setter only), blocked either way or reported by the viewer. Every other case is the same 404.
// Writes are one `db.batch` whose first statement is the gate: it inserts a `spray_problem_saves` row only when every limit holds
// and the base is current, and each later statement is guarded on that row, so a stale or racing request writes nothing.
// Rows are soft-deleted and never removed here. Game-free: no XP, territory or league, and no ink or grade for the setter.
import {
  SPRAY_PROBLEM_MAX_BYTES,
  SprayProblemCreateSchema,
  SprayProblemPatchSchema,
  SprayProblemSchema,
  checkRoles,
  duplicateNumbers,
  hasLink,
  type FootRuleKey,
  type SprayProblem,
  type SprayRole,
  type Pt,
} from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { HTTPException } from 'hono/http-exception';
import { ownerEmails, refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { isClean } from '../moderation';
import { HIDDEN_NAME, playersSeenBy } from '../names';
import { staffAt } from '../routes/gymPage';
import { readImageBody } from './body';
import { SPRAY_SEND_LIVE } from './history';
import { BENCHMARK_SQL, REPLACED_AT_SQL } from './photoSql';
import { ID_SHAPE, NO_STORE, fail } from './routes';

type C = Context<{ Bindings: Env }>;

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;
/** Problems a player may create in any rolling 24 hours (deleted ones count). */
export const SPRAY_PROBLEMS_PER_DAY = 20;
/** Open drafts a player may hold on one wall. */
export const SPRAY_DRAFTS_PER_WALL = 10;
/** Creates, edits, deletes and hides a player may make in any rolling hour. */
export const SPRAY_PROBLEM_SAVES_PER_HOUR = 30;
/** Live problems (drafts included) on one photo. */
export const SPRAY_PROBLEMS_PER_PHOTO = 2000;
const HIDE_BODY_MAX = 1024;

const begin = (c: C) => {
  // Headers first: the 401 and 403 that requirePlayer throws are built from them.
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
};
const invalid = (reason: string, extra: Record<string, unknown> = {}) => fail('invalid', 400, { reason, ...extra });
const limited = (limit: 'day' | 'drafts' | 'hour' | 'photo') => fail('rate_limited', 429, { limit });

/** A problem with its wall, photo and gym; everything a `SprayProblem` needs apart from the holds and the viewer. */
type ProblemRow = {
  id: string;
  wall_id: string;
  gym_id: string;
  photo_id: string;
  setter_id: string | null;
  name: string;
  grade: number | null;
  foot_rule: string;
  foot_rule_text: string | null;
  description: string | null;
  tags: string;
  status: 'draft' | 'published';
  version: number;
  created_at: number;
  updated_at: number;
  published_at: number | null;
  hidden_at: number | null;
  wall_name: string;
  angle_deg: number;
  wall_status: string;
  current_photo_id: string | null;
  width: number;
  height: number;
  photo_version: number | null;
  /** S6: when the next photo went live (null on the current one). */
  replaced_at: number | null;
  gym_slug: string;
  gym_name: string;
  suspended_until: number | null;
  setter_gone: number;
  /** 1 when a player other than the setter has a live send or flash of it. */
  has_sends: number;
  /** S7: 1 when it is in its wall's benchmark list. */
  benchmark: number;
};
const PROBLEM_COLUMNS = `k.id, k.wall_id, k.gym_id, k.photo_id, k.setter_id, k.name, k.grade, k.foot_rule, k.foot_rule_text, k.description, k.tags,
  k.status, k.version, k.created_at, k.updated_at, k.published_at, k.hidden_at,
  w.name AS wall_name, w.angle_deg, w.status AS wall_status, w.current_photo_id, p.width, p.height, p.version AS photo_version, ${REPLACED_AT_SQL('p')} AS replaced_at,
  g.slug AS gym_slug, g.name AS gym_name, (SELECT suspended_until FROM players WHERE id = ?2) AS suspended_until,
  (k.setter_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM players s WHERE s.id = k.setter_id AND s.deleted_at IS NULL AND s.is_character = 0)) AS setter_gone,
  EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = k.id AND s.user_id IS NOT k.setter_id AND ${SPRAY_SEND_LIVE}) AS has_sends,
  ${BENCHMARK_SQL('k')} AS benchmark`;
const PROBLEM_JOINS = `FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id JOIN gyms g ON g.id = k.gym_id`;

/**
 * S3's visibility rule for a problem row `k` joined to its wall `w` and photo `p` (the text uses all three). `viewer` and `staff` are
 * SQL placeholders (staff is 0/1). The problem page, the browse list and the gym row's count all use this one text.
 */
export const problemVisibleSql = (viewer: string, staff: string): string =>
  `k.deleted_at IS NULL AND w.status != 'retired' AND p.discarded_at IS NULL
         AND (k.status = 'published' OR k.setter_id = ${viewer})
         AND (k.hidden_at IS NULL OR k.setter_id = ${viewer} OR ${staff} = 1)
         AND (k.setter_id IS NULL OR k.setter_id = ${viewer} OR k.setter_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ${viewer} UNION SELECT blocker_id FROM blocks WHERE blocked_id = ${viewer}))
         AND (k.setter_id = ${viewer} OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'spray_problem' AND h.target_id = k.id AND h.resolved_at IS NULL))
         AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ${viewer} AND r.target_type = 'spray_problem' AND r.target_id = k.id)`;

/**
 * S6: photo alias `pp` holds a problem this viewer can open, as two index-friendly seeks (a published one, or the viewer's own draft)
 * instead of the one OR in `problemVisibleSql`, which stops the `spray_problems_photo_idx` seek at the photo. Same answer.
 */
export const photoHasVisibleProblem = (pp: string, viewer: string, staff: string): string =>
  `(EXISTS (SELECT 1 FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id
              WHERE k.photo_id = ${pp}.id AND k.status = 'published' AND k.deleted_at IS NULL AND ${problemVisibleSql(viewer, staff)})
    OR EXISTS (SELECT 1 FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id
              WHERE k.photo_id = ${pp}.id AND k.status = 'draft' AND k.deleted_at IS NULL AND k.setter_id = ${viewer} AND ${problemVisibleSql(viewer, staff)}))`;

/**
 * The problem as this viewer may see it, or the 404 to send (the same 404 for every hidden case). Reads the gym id first, because
 * whether the viewer is that gym's staff decides the hidden rule.
 */
export async function problemFor(c: C, id: string, viewerId: string): Promise<(ProblemRow & { staff: boolean }) | Response> {
  if (!ID_SHAPE.test(id)) return fail('not_found', 404);
  const db = c.env.DB;
  const gym = await db.prepare('SELECT gym_id FROM spray_problems WHERE id = ?').bind(id).first<{ gym_id: string }>();
  if (!gym) return fail('not_found', 404);
  const staff = (await staffAt(c, gym.gym_id)) !== null;
  // ?1 problem, ?2 viewer, ?3 viewer is staff at the problem's gym
  const row = await db
    .prepare(
      `SELECT ${PROBLEM_COLUMNS} ${PROBLEM_JOINS}
       WHERE k.id = ?1 AND ${problemVisibleSql('?2', '?3')}`,
    )
    .bind(id, viewerId, staff ? 1 : 0)
    .first<ProblemRow>();
  return row ? { ...row, staff } : fail('not_found', 404);
}

type HoldRow = { hold_id: string; role: SprayRole; points: string; removed_at: number | null; seq: number | null };
/** The problem's holds in draw order: start, hand, foot, finish, then the order the holds were marked. A removed hold keeps its last outline. */
async function holdsOf(db: D1Database, problemId: string): Promise<HoldRow[]> {
  const { results } = await db
    .prepare(
      `SELECT ph.hold_id, ph.role, ph.seq, h.points, h.removed_at FROM spray_problem_holds ph JOIN spray_holds h ON h.id = ph.hold_id
       WHERE ph.problem_id = ?
       ORDER BY CASE ph.role WHEN 'start' THEN 0 WHEN 'hand' THEN 1 WHEN 'foot' THEN 2 ELSE 3 END, h.created_at, h.id`,
    )
    .bind(problemId)
    .all<HoldRow>();
  return results;
}

type Viewer = { id: string; name: string };

/**
 * Who set it: the caller's own name, or what `playersSeenBy` shows this viewer (one place decides a hidden name). No ink, grade or
 * level. A deleted or missing account is null, and a hidden name reads `A climber` with no id. (`feedPeople` would add `relationsOf`
 * and a second look at the same rows: 8 statements instead of 3.)
 */
async function setterOf(db: D1Database, viewer: Viewer, row: Pick<ProblemRow, 'setter_id' | 'setter_gone'>): Promise<SprayProblem['setter']> {
  const id = row.setter_id;
  if (!id || row.setter_gone === 1) return null;
  if (id === viewer.id) return { userId: id, name: viewer.name };
  const name = (await playersSeenBy(db, viewer.id, [id])).get(id)?.name ?? HIDDEN_NAME;
  return name === HIDDEN_NAME ? { userId: null, name } : { userId: id, name };
}

/** 403 `suspended` for a suspension read in an earlier query: the same answer as `refuseIfSuspended`, without another statement. */
function refuseSuspended(c: C, until: number | null, now: number): void {
  if (until !== null && until > now) throw new HTTPException(403, { res: c.json({ error: 'suspended' }, 403) });
}

/**
 * Whether this signed-in player is staff at the gym (or an owner), in one statement. K14's `staffAt` is the rule and the gate on
 * every staff action; this only fills `canHide` on the setter's own write response, where its 3 statements would break the budget.
 */
async function isStaff(c: C, gymId: string, userId: string): Promise<boolean> {
  const r = await c.env.DB
    .prepare(
      `SELECT lower(trim(u.email)) AS email, EXISTS (SELECT 1 FROM setter_staff s WHERE s.gym_id = ?1 AND s.email = lower(trim(u.email)) AND s.removed_at IS NULL) AS staff
       FROM user u WHERE u.id = ?2`,
    )
    .bind(gymId, userId)
    .first<{ email: string | null; staff: number }>();
  return r !== null && (r.staff === 1 || (r.email !== null && ownerEmails(c.env).has(r.email)));
}

function toProblem(row: ProblemRow, holds: HoldRow[], viewerId: string, setter: SprayProblem['setter'], staff: boolean, now: number): SprayProblem {
  const own = row.setter_id === viewerId;
  const canEdit = own && !((row.suspended_until ?? 0) > now) && row.hidden_at === null;
  return SprayProblemSchema.parse({
    id: row.id,
    version: row.version,
    name: row.name,
    grade: row.grade,
    footRule: { key: row.foot_rule as FootRuleKey, text: row.foot_rule_text },
    description: row.description,
    tags: JSON.parse(row.tags) as string[],
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    wall: { id: row.wall_id, name: row.wall_name, angleDeg: row.angle_deg },
    gym: { slug: row.gym_slug, name: row.gym_name },
    photo: { id: row.photo_id, width: row.width, height: row.height, version: row.photo_version, current: row.current_photo_id === row.photo_id, replacedAt: row.replaced_at },
    setter,
    own,
    canEdit,
    canDelete: own && row.has_sends === 0,
    canEditHolds: canEdit && row.has_sends === 0 && row.current_photo_id === row.photo_id && row.wall_status !== 'retired',
    canHide: staff && row.status === 'published',
    hidden: row.hidden_at !== null,
    benchmark: row.benchmark === 1,
    holds: holds.map((h) => ({ id: h.hold_id, role: h.role, points: JSON.parse(h.points) as Pt[], removed: h.removed_at !== null, ...(h.seq === null ? {} : { n: h.seq }) })),
  });
}

/** Read a problem back for its setter after a write. `staff` is only worked out for a published one (a draft is never hidden by staff). */
async function respondOwn(c: C, row: ProblemRow, viewer: Viewer, now: number): Promise<SprayProblem> {
  const staff = row.status === 'published' && (await isStaff(c, row.gym_id, viewer.id));
  return toProblem(row, await holdsOf(c.env.DB, row.id), viewer.id, { userId: viewer.id, name: viewer.name }, staff, now);
}

/** The body as JSON, or the 400 to send. The cap and the stream are the caller's: nothing is read before who is sending is settled. */
async function readJson(c: C, max: number): Promise<unknown | Response> {
  const bytes = await readImageBody(c, max);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)) as unknown;
  } catch {
    return invalid('shape');
  }
}

type Texts = readonly (readonly [field: 'name' | 'description' | 'footRule', text: string | null | undefined])[];
/** The first free-text field that holds a link, else null. */
const linkIn = (texts: Texts) => texts.find(([, t]) => t && hasLink(t))?.[0] ?? null;
/** The first free-text field the word filter refuses, else null. The word is never echoed: it would teach the filter. */
const dirtyIn = (texts: Texts) => texts.find(([, t]) => t && !isClean(t, 'comment'))?.[0] ?? null;

/** The photo is the published wall's current one, and every hold in the set is live on it. ?2 is the problem. */
const holdsLiveSql = (set: string, n: string) =>
  `EXISTS (SELECT 1 FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id WHERE k.id = ?2 AND w.status = 'published' AND w.current_photo_id = k.photo_id)
   AND (SELECT count(*) FROM spray_holds WHERE photo_id = (SELECT photo_id FROM spray_problems WHERE id = ?2) AND removed_at IS NULL AND id IN (${set})) = ${n}`;
const LIVE_SENT = holdsLiveSql(`SELECT json_extract(value, '$.h') FROM json_each(?9)`, 'json_array_length(?9)');
const LIVE_STORED = holdsLiveSql(`SELECT hold_id FROM spray_problem_holds WHERE problem_id = ?2`, '(SELECT count(*) FROM spray_problem_holds WHERE problem_id = ?2)');

export const sprayProblemRoutes = new Hono<{ Bindings: Env }>();

// ---------- create ----------

type WallRow = {
  id: string;
  gym_id: string;
  name: string;
  angle_deg: number;
  status: string;
  current_photo_id: string | null;
  gym_slug: string;
  gym_name: string;
  width: number | null;
  height: number | null;
  photo_version: number | null;
  suspended_until: number | null;
};

const CREATE_GATE = `INSERT INTO spray_problem_saves (id, problem_id, user_id, kind, created_at)
  SELECT ?1, ?2, ?3, 'create', ?4
  WHERE NOT EXISTS (SELECT 1 FROM spray_problems WHERE id = ?2)
    AND (SELECT count(*) FROM spray_problem_saves WHERE user_id = ?3 AND kind = 'create' AND created_at > ?5) < ?6
    AND (SELECT count(*) FROM spray_problem_saves WHERE user_id = ?3 AND created_at > ?7) < ?8
    AND (?9 = 'published' OR (SELECT count(*) FROM spray_problems WHERE setter_id = ?3 AND wall_id = ?10 AND status = 'draft' AND deleted_at IS NULL) < ?11)
    AND (SELECT count(*) FROM spray_problems WHERE photo_id = ?12 AND deleted_at IS NULL) < ?13
    AND EXISTS (SELECT 1 FROM spray_walls w WHERE w.id = ?10 AND w.status = 'published' AND w.current_photo_id = ?12)
    AND (SELECT count(*) FROM spray_holds WHERE photo_id = ?12 AND removed_at IS NULL
         AND id IN (SELECT json_extract(value, '$.h') FROM json_each(?14))) = json_array_length(?14)`;
const CREATE_ROW = `INSERT INTO spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, foot_rule_text, description, tags, status, version, created_at, updated_at, published_at)
  SELECT ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, 0, ?14, ?14, CASE WHEN ?13 = 'published' THEN ?14 END
  WHERE EXISTS (SELECT 1 FROM spray_problem_saves WHERE id = ?1)`;
const CREATE_HOLDS = `INSERT INTO spray_problem_holds (problem_id, hold_id, role, seq)
  SELECT ?2, json_extract(value, '$.h'), json_extract(value, '$.r'), json_extract(value, '$.n') FROM json_each(?3) WHERE EXISTS (SELECT 1 FROM spray_problem_saves WHERE id = ?1)`;
/** One read that says why the gate wrote nothing. ?1 id, ?2 user, ?3 wall, ?4 photo, ?5 holds json, ?6 day start, ?7 hour start. */
const CREATE_WHY = `SELECT (SELECT setter_id FROM spray_problems WHERE id = ?1) AS owner, (SELECT wall_id FROM spray_problems WHERE id = ?1) AS on_wall,
  (SELECT 1 FROM spray_problems WHERE id = ?1) AS taken,
  (SELECT status FROM spray_walls WHERE id = ?3) AS wall_status, (SELECT current_photo_id FROM spray_walls WHERE id = ?3) AS current_photo_id,
  (SELECT count(*) FROM spray_holds WHERE photo_id = ?4 AND removed_at IS NULL AND id IN (SELECT json_extract(value, '$.h') FROM json_each(?5))) AS live,
  (SELECT count(*) FROM spray_problem_saves WHERE user_id = ?2 AND kind = 'create' AND created_at > ?6) AS day,
  (SELECT count(*) FROM spray_problem_saves WHERE user_id = ?2 AND created_at > ?7) AS hour,
  (SELECT count(*) FROM spray_problems WHERE setter_id = ?2 AND wall_id = ?3 AND status = 'draft' AND deleted_at IS NULL) AS drafts,
  (SELECT count(*) FROM spray_problems WHERE photo_id = ?4 AND deleted_at IS NULL) AS photo`;

sprayProblemRoutes.post('/walls/:id/problems', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const wallId = c.req.param('id');
  if (!ID_SHAPE.test(wallId)) return fail('not_found', 404);
  const db = c.env.DB;
  const wall = await db
    .prepare(
      `SELECT w.id, w.gym_id, w.name, w.angle_deg, w.status, w.current_photo_id, g.slug AS gym_slug, g.name AS gym_name,
              p.width, p.height, p.version AS photo_version, (SELECT suspended_until FROM players WHERE id = ?1) AS suspended_until
       FROM spray_walls w JOIN gyms g ON g.id = w.gym_id LEFT JOIN spray_wall_photos p ON p.id = w.current_photo_id WHERE w.id = ?2`,
    )
    .bind(player.id, wallId)
    .first<WallRow>();
  if (!wall || wall.status !== 'published' || !wall.current_photo_id || wall.width === null || wall.height === null) return fail('not_found', 404);
  refuseSuspended(c, wall.suspended_until, Date.now());

  // Nothing has been read from the body until here.
  const raw = await readJson(c, SPRAY_PROBLEM_MAX_BYTES);
  if (raw instanceof Response) return raw;
  const parsed = SprayProblemCreateSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const body = parsed.data;
  const description = body.description ?? null;
  const footText = body.footRule.text ?? null;
  const texts: Texts = [['name', body.name], ['description', description], ['footRule', footText]];
  const linked = linkIn(texts);
  if (linked) return invalid('link', { field: linked });
  const roleBad = checkRoles(body.holds);
  if (roleBad) return invalid(roleBad);
  if (duplicateNumbers(body.holds)) return invalid('duplicate_number');
  const dirty = dirtyIn(texts);
  if (dirty) return fail('text_not_allowed', 400, { field: dirty });
  // The phone drew on a photo that has since been replaced: say so before anything about its holds.
  if (body.photoId !== undefined && body.photoId !== wall.current_photo_id) return fail('not_current', 409);

  const token = crypto.randomUUID();
  const now = Date.now();
  const holds = JSON.stringify(body.holds);
  const photoId = wall.current_photo_id;
  const results = await db.batch([
    db
      .prepare(CREATE_GATE)
      .bind(token, body.id, player.id, now, now - DAY_MS, SPRAY_PROBLEMS_PER_DAY, now - HOUR_MS, SPRAY_PROBLEM_SAVES_PER_HOUR, body.status, wall.id, SPRAY_DRAFTS_PER_WALL, photoId, SPRAY_PROBLEMS_PER_PHOTO, holds),
    db.prepare(CREATE_ROW).bind(token, body.id, wall.id, wall.gym_id, photoId, player.id, body.name, body.grade, body.footRule.key, footText, description, JSON.stringify(body.tags), body.status, now),
    db.prepare(CREATE_HOLDS).bind(token, body.id, holds),
    ...(body.status === 'published' ? [db.prepare(GRADE_HISTORY).bind(token, body.id, now)] : []),
  ]);
  const viewer = { id: player.id, name: player.displayName };
  if (results[0]!.meta.changes === 0) {
    const why = await db
      .prepare(CREATE_WHY)
      .bind(body.id, player.id, wall.id, photoId, holds, now - DAY_MS, now - HOUR_MS)
      .first<{ owner: string | null; on_wall: string | null; taken: number | null; wall_status: string | null; current_photo_id: string | null; live: number; day: number; hour: number; drafts: number; photo: number }>();
    if (!why) return limited('hour');
    if (why.taken) {
      if (why.owner === player.id && why.on_wall === wall.id) {
        const stored = await problemFor(c, body.id, player.id);
        // Deleted (or otherwise gone from view): the id is spent. A retry answers only when it is the same problem: a changed body
        // for a spent id must not be dropped quietly behind a 200.
        if (stored instanceof Response) return fail('id_taken', 409);
        const storedHolds = await holdsOf(db, body.id);
        const same =
          stored.name === body.name && stored.grade === body.grade && stored.foot_rule === body.footRule.key && stored.foot_rule_text === footText &&
          stored.description === description && stored.tags === JSON.stringify(body.tags) && stored.status === body.status &&
          storedHolds.length === body.holds.length && body.holds.every((h) => storedHolds.some((r) => r.hold_id === h.h && r.role === h.r && r.seq === (h.n ?? null)));
        if (!same) return fail('id_taken', 409);
        return c.json(toProblem(stored, storedHolds, player.id, await setterOf(db, viewer, stored), stored.staff, now));
      }
      return fail('id_taken', 409);
    }
    if (why.wall_status !== 'published') return fail('not_found', 404);
    if (why.current_photo_id !== photoId) return fail('not_current', 409);
    if (why.live !== body.holds.length) return invalid('hold_gone');
    if (why.day >= SPRAY_PROBLEMS_PER_DAY) return limited('day');
    if (why.hour >= SPRAY_PROBLEM_SAVES_PER_HOUR) return limited('hour');
    if (body.status === 'draft' && why.drafts >= SPRAY_DRAFTS_PER_WALL) return limited('drafts');
    return limited('photo');
  }
  const row: ProblemRow = {
    id: body.id, wall_id: wall.id, gym_id: wall.gym_id, photo_id: photoId, setter_id: player.id, name: body.name, grade: body.grade,
    foot_rule: body.footRule.key, foot_rule_text: footText, description, tags: JSON.stringify(body.tags), status: body.status, version: 0,
    created_at: now, updated_at: now, published_at: body.status === 'published' ? now : null, hidden_at: null,
    wall_name: wall.name, angle_deg: wall.angle_deg, wall_status: wall.status, current_photo_id: photoId, width: wall.width, height: wall.height,
    photo_version: wall.photo_version, replaced_at: null, gym_slug: wall.gym_slug, gym_name: wall.gym_name, suspended_until: null, setter_gone: 0, has_sends: 0, benchmark: 0,
  };
  return c.json(await respondOwn(c, row, viewer, now), 201);
});

// ---------- read one ----------

sprayProblemRoutes.get('/problems/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const row = await problemFor(c, c.req.param('id'), player.id);
  if (row instanceof Response) return row;
  const db = c.env.DB;
  const holds = await holdsOf(db, row.id);
  const setter = await setterOf(db, { id: player.id, name: player.displayName }, row);
  return c.json(toProblem(row, holds, player.id, setter, row.staff, Date.now()));
});

// ---------- edit ----------

/** The caller's own live problem with its wall, photo and gym, or null: missing, deleted, someone else's, on a retired wall or a discarded photo. */
const ownProblem = (db: D1Database, id: string, userId: string) =>
  db
    .prepare(
      `SELECT ${PROBLEM_COLUMNS} ${PROBLEM_JOINS}
       WHERE k.id = ?1 AND k.setter_id = ?2 AND k.deleted_at IS NULL AND w.status != 'retired' AND p.discarded_at IS NULL`,
    )
    .bind(id, userId)
    .first<ProblemRow>();

/** ?1 save id, ?2 problem, ?3 user, ?4 now, ?5 base version, ?6 hour start, ?7 hour cap, ?8 check the holds (0/1), ?9 holds json (or NULL). */
const EDIT_GATE = (live: string) => `INSERT INTO spray_problem_saves (id, problem_id, user_id, kind, created_at)
  SELECT ?1, ?2, ?3, 'edit', ?4
  WHERE EXISTS (SELECT 1 FROM spray_problems WHERE id = ?2 AND version = ?5 AND setter_id = ?3 AND deleted_at IS NULL)
    AND (SELECT count(*) FROM spray_problem_saves WHERE user_id = ?3 AND created_at > ?6) < ?7
    AND (?8 = 0 OR (${live}))`;
/** Changing the holds is refused once another climber has a live send of the problem. */
const OTHERS_SENT = (problem: string, user: string) => `EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = ${problem} AND s.user_id != ${user} AND ${SPRAY_SEND_LIVE})`;
const EDIT_GATE_SENT = EDIT_GATE(LIVE_SENT) + ` AND NOT ${OTHERS_SENT('?2', '?3')}`;
const EDIT_GATE_STORED = EDIT_GATE(LIVE_STORED);
const EDIT_UPDATE = `UPDATE spray_problems SET
    name = CASE WHEN ?3 = 1 THEN ?4 ELSE name END,
    grade = CASE WHEN ?5 = 1 THEN ?6 ELSE grade END,
    foot_rule = CASE WHEN ?7 = 1 THEN ?8 ELSE foot_rule END,
    foot_rule_text = CASE WHEN ?7 = 1 THEN ?9 ELSE foot_rule_text END,
    description = CASE WHEN ?10 = 1 THEN ?11 ELSE description END,
    tags = CASE WHEN ?12 = 1 THEN ?13 ELSE tags END,
    status = CASE WHEN ?14 IS NOT NULL THEN ?14 ELSE status END,
    published_at = COALESCE(published_at, CASE WHEN ?14 = 'published' THEN ?15 END),
    version = version + 1, updated_at = ?15
  WHERE id = ?2 AND EXISTS (SELECT 1 FROM spray_problem_saves WHERE id = ?1)`;
/** One row in the grade history when a published problem's grade differs from its latest row (?1 save, ?2 problem, ?3 now). The time moves past the last row so two writes in one millisecond keep both. */
const GRADE_HISTORY = `INSERT INTO spray_grade_history (problem_id, grade, at)
  SELECT k.id, k.grade, max(?3, ifnull((SELECT max(at) FROM spray_grade_history WHERE problem_id = k.id), 0) + 1)
  FROM spray_problems k WHERE k.id = ?2 AND k.status = 'published' AND EXISTS (SELECT 1 FROM spray_problem_saves WHERE id = ?1)
    AND (NOT EXISTS (SELECT 1 FROM spray_grade_history WHERE problem_id = k.id)
         OR (SELECT grade FROM spray_grade_history WHERE problem_id = k.id ORDER BY at DESC LIMIT 1) IS NOT k.grade)`;
const EDIT_DROP = `DELETE FROM spray_problem_holds WHERE problem_id = ?2
  AND hold_id NOT IN (SELECT json_extract(value, '$.h') FROM json_each(?3)) AND EXISTS (SELECT 1 FROM spray_problem_saves WHERE id = ?1)`;
const EDIT_UPSERT = `INSERT INTO spray_problem_holds (problem_id, hold_id, role, seq)
  SELECT ?2, json_extract(value, '$.h'), json_extract(value, '$.r'), json_extract(value, '$.n') FROM json_each(?3) WHERE EXISTS (SELECT 1 FROM spray_problem_saves WHERE id = ?1)
  ON CONFLICT (problem_id, hold_id) DO UPDATE SET role = excluded.role, seq = excluded.seq WHERE role != excluded.role OR seq IS NOT excluded.seq`;
/** One read that says why an edit's gate wrote nothing. ?1 id, ?2 holds json or NULL. */
const EDIT_WHY = `SELECT k.setter_id, k.version, k.deleted_at, w.status AS wall_status, w.current_photo_id, k.photo_id,
  EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = k.id AND s.user_id IS NOT k.setter_id AND ${SPRAY_SEND_LIVE}) AS has_sends,
  CASE WHEN ?2 IS NULL THEN (SELECT count(*) FROM spray_problem_holds WHERE problem_id = k.id) ELSE json_array_length(?2) END AS wanted,
  CASE WHEN ?2 IS NULL
    THEN (SELECT count(*) FROM spray_problem_holds ph JOIN spray_holds h ON h.id = ph.hold_id WHERE ph.problem_id = k.id AND h.photo_id = k.photo_id AND h.removed_at IS NULL)
    ELSE (SELECT count(*) FROM spray_holds WHERE photo_id = k.photo_id AND removed_at IS NULL AND id IN (SELECT json_extract(value, '$.h') FROM json_each(?2))) END AS live
  FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id WHERE k.id = ?1`;

sprayProblemRoutes.patch('/problems/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const id = c.req.param('id');
  if (!ID_SHAPE.test(id)) return fail('not_found', 404);
  const db = c.env.DB;
  const before = await ownProblem(db, id, player.id);
  if (!before) return fail('not_found', 404);
  refuseSuspended(c, before.suspended_until, Date.now());
  // Hidden by staff: the setter still sees it and can delete it, but cannot change or publish it until it is unhidden.
  if (before.hidden_at !== null) return fail('hidden', 403);

  const raw = await readJson(c, SPRAY_PROBLEM_MAX_BYTES);
  if (raw instanceof Response) return raw;
  const parsed = SprayProblemPatchSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const b = parsed.data;
  if (b.status === 'draft' && before.status === 'published') return invalid('status');
  if (b.photoId !== undefined && b.photoId !== before.current_photo_id) return fail('not_current', 409);
  // A draft stays a draft: asking for it again changes nothing, and with nothing else to change there is nothing to write.
  const status = b.status === 'published' ? 'published' : null;
  if (b.status === 'draft' && [b.name, b.grade, b.footRule, b.description, b.tags, b.holds].every((v) => v === undefined)) {
    return c.json(await respondOwn(c, before, { id: player.id, name: player.displayName }, Date.now()));
  }
  if (b.holds) {
    const roleBad = checkRoles(b.holds);
    if (roleBad) return invalid(roleBad);
    if (duplicateNumbers(b.holds)) return invalid('duplicate_number');
  }
  const description = b.description;
  const footText = b.footRule ? (b.footRule.text ?? null) : undefined;
  const texts: Texts = [['name', b.name], ['description', description], ['footRule', footText]];
  const linked = linkIn(texts);
  if (linked) return invalid('link', { field: linked });
  const dirty = dirtyIn(texts);
  if (dirty) return fail('text_not_allowed', 400, { field: dirty });

  const token = crypto.randomUUID();
  const now = Date.now();
  const holds = b.holds ? JSON.stringify(b.holds) : null;
  // The holds are checked when they are sent and when a draft is published (a hold may have gone since it was saved).
  const checkHolds = holds !== null || (status === 'published' && before.status === 'draft');
  const stmts = [
    db.prepare(holds !== null ? EDIT_GATE_SENT : EDIT_GATE_STORED).bind(token, id, player.id, now, b.baseVersion, now - HOUR_MS, SPRAY_PROBLEM_SAVES_PER_HOUR, checkHolds ? 1 : 0, ...(holds !== null ? [holds] : [])),
    db.prepare(EDIT_UPDATE).bind(
      token, id,
      b.name !== undefined ? 1 : 0, b.name ?? null,
      b.grade !== undefined ? 1 : 0, b.grade ?? null,
      b.footRule ? 1 : 0, b.footRule?.key ?? null, footText ?? null,
      description !== undefined ? 1 : 0, description ?? null,
      b.tags ? 1 : 0, b.tags ? JSON.stringify(b.tags) : null,
      status, now,
    ),
    ...(holds !== null ? [db.prepare(EDIT_DROP).bind(token, id, holds), db.prepare(EDIT_UPSERT).bind(token, id, holds)] : []),
    ...(b.grade !== undefined || status === 'published' ? [db.prepare(GRADE_HISTORY).bind(token, id, now)] : []),
  ];
  const results = await db.batch(stmts);
  if (results[0]!.meta.changes === 0) {
    const why = await db.prepare(EDIT_WHY).bind(id, holds).first<{ setter_id: string | null; version: number; deleted_at: number | null; wall_status: string; current_photo_id: string | null; photo_id: string; has_sends: number; wanted: number; live: number }>();
    if (!why || why.deleted_at !== null || why.setter_id !== player.id || why.wall_status === 'retired') return fail('not_found', 404);
    if (why.version !== b.baseVersion) return fail('problem_changed', 409, { version: why.version });
    if (holds !== null && why.has_sends === 1) return fail('has_sends', 409);
    if (checkHolds && (why.wall_status !== 'published' || why.current_photo_id !== why.photo_id)) return fail('not_current', 409);
    if (checkHolds && why.live !== why.wanted) return invalid('hold_gone');
    return limited('hour');
  }
  const after: ProblemRow = {
    ...before,
    name: b.name ?? before.name,
    grade: b.grade !== undefined ? b.grade : before.grade,
    foot_rule: b.footRule?.key ?? before.foot_rule,
    foot_rule_text: b.footRule ? footText! : before.foot_rule_text,
    description: description !== undefined ? description : before.description,
    tags: b.tags ? JSON.stringify(b.tags) : before.tags,
    status: status ?? before.status,
    version: before.version + 1,
    updated_at: now,
    published_at: before.published_at ?? (status === 'published' ? now : null),
  };
  return c.json(await respondOwn(c, after, { id: player.id, name: player.displayName }, now));
});

// ---------- delete ----------

sprayProblemRoutes.delete('/problems/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const id = c.req.param('id');
  if (!ID_SHAPE.test(id)) return fail('not_found', 404);
  const db = c.env.DB;
  const mine = await db.prepare('SELECT id FROM spray_problems WHERE id = ? AND setter_id = ? AND deleted_at IS NULL').bind(id, player.id).first();
  if (!mine) return fail('not_found', 404);
  // No suspension check: a suspended player may still remove their own.
  const token = crypto.randomUUID();
  const now = Date.now();
  const [gate] = await db.batch([
    db
      .prepare(
        `INSERT INTO spray_problem_saves (id, problem_id, user_id, kind, created_at)
         SELECT ?1, ?2, ?3, 'delete', ?4
         WHERE EXISTS (SELECT 1 FROM spray_problems WHERE id = ?2 AND setter_id = ?3 AND deleted_at IS NULL)
           AND (SELECT count(*) FROM spray_problem_saves WHERE user_id = ?3 AND created_at > ?5) < ?6
           AND NOT ${OTHERS_SENT('?2', '?3')}`,
      )
      .bind(token, id, player.id, now, now - HOUR_MS, SPRAY_PROBLEM_SAVES_PER_HOUR),
    db
      .prepare('UPDATE spray_problems SET deleted_at = ?2, updated_at = ?2 WHERE id = ?3 AND deleted_at IS NULL AND EXISTS (SELECT 1 FROM spray_problem_saves WHERE id = ?1)')
      .bind(token, now, id),
  ]);
  if (gate!.meta.changes === 0) {
    const still = await db
      .prepare(`SELECT id, ${OTHERS_SENT('?1', '?2')} AS has_sends FROM spray_problems WHERE id = ?1 AND setter_id = ?2 AND deleted_at IS NULL`)
      .bind(id, player.id)
      .first<{ has_sends: number }>();
    if (!still) return fail('not_found', 404);
    return still.has_sends === 1 ? fail('has_sends', 409) : limited('hour');
  }
  return c.body(null, 204);
});

// ---------- hide (staff) ----------

sprayProblemRoutes.post('/problems/:id/hide', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const id = c.req.param('id');
  if (!ID_SHAPE.test(id)) return fail('not_found', 404);
  const db = c.env.DB;
  // Staff first: whoever is not staff gets the same 403 for a missing, deleted, draft or published problem alike.
  const target = await db
    .prepare(
      `SELECT k.gym_id, k.status, k.deleted_at, w.status AS wall_status FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id WHERE k.id = ?`,
    )
    .bind(id)
    .first<{ gym_id: string; status: string; deleted_at: number | null; wall_status: string }>();
  const staff = target ? await staffAt(c, target.gym_id) : null;
  if (!target || !staff) return fail('not_staff', 403);
  if (target.status !== 'published' || target.deleted_at !== null || target.wall_status === 'retired') return fail('not_found', 404);
  await refuseIfSuspended(c, player.id);

  const raw = await readJson(c, HIDE_BODY_MAX);
  if (raw instanceof Response) return raw;
  const parsed = z.strictObject({ hidden: z.boolean() }).safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const hidden = parsed.data.hidden ? 1 : 0;
  const token = crypto.randomUUID();
  const now = Date.now();
  const [gate] = await db.batch([
    db
      .prepare(
        `INSERT INTO spray_problem_saves (id, problem_id, user_id, kind, created_at)
         SELECT ?1, ?2, ?3, 'hide', ?4
         WHERE EXISTS (SELECT 1 FROM spray_problems WHERE id = ?2 AND deleted_at IS NULL AND status = 'published')
           AND (SELECT count(*) FROM spray_problem_saves WHERE user_id = ?3 AND created_at > ?5) < ?6`,
      )
      .bind(token, id, player.id, now, now - HOUR_MS, SPRAY_PROBLEM_SAVES_PER_HOUR),
    // The version is not bumped, so the setter's edits don't conflict with a hide.
    db
      .prepare(
        `UPDATE spray_problems SET hidden_at = CASE WHEN ?2 = 1 THEN ?3 END, hidden_by_staff = CASE WHEN ?2 = 1 THEN ?4 END, updated_at = ?3
         WHERE id = ?5 AND EXISTS (SELECT 1 FROM spray_problem_saves WHERE id = ?1)`,
      )
      .bind(token, hidden, now, staff.staffId, id),
  ]);
  if (gate!.meta.changes === 0) {
    const live = await db.prepare("SELECT id FROM spray_problems WHERE id = ? AND deleted_at IS NULL AND status = 'published'").bind(id).first();
    return live ? limited('hour') : fail('not_found', 404);
  }
  return c.json({ hidden: hidden === 1 });
});
