// S7: lists, benchmarks, circuits and saves on spray walls. Game-free: no XP, territory, league or push, and nothing here touches `ascents`.
//   GET    /api/spray/walls/:id/lists                the wall's lists: the gym's (benchmarks first), the viewer's own, and their saves
//   POST   /api/spray/walls/:id/lists                make one (the phone makes the id, so a retry makes nothing new)
//   PUT    /api/spray/walls/:id/lists/order          staff: the order of the gym's lists (benchmarks always first)
//   GET    /api/spray/walls/:id/saved                the viewer's saved problems on the wall, newest first
//   GET/PATCH/DELETE /api/spray/lists/:id            read, edit, soft delete
//   PUT/DELETE /api/spray/lists/:id/problems/:pid    add or take out a problem        PUT /api/spray/lists/:id/order   the order of a list
//   PUT/DELETE /api/spray/problems/:id/benchmark     staff mark or unmark a benchmark  PUT/DELETE /api/spray/problems/:id/save   save, unsave
//   GET    /api/spray/problems/:id/lists             for the Add to list sheet
// A list belongs to one wall. A problem is a benchmark when it is in its wall's live `benchmarks` list. Who reads a list is decided in
// one place, `openSprayList`; who writes one in `writableList`. Every refusal is the one 404 an unknown id gets, so nobody can tell a
// private list from a missing one. Every write is one `db.batch` whose first statement is S5's gate (`actGate`): it writes a
// `spray_acts` row only under the hourly cap and while every rule still holds, and each later statement is guarded on that row.
import {
  SPRAY_BENCHMARKS_NAME,
  SPRAY_GYM_LISTS_MAX,
  SPRAY_LISTS_MAX,
  SPRAY_LIST_BODY_MAX,
  SPRAY_LIST_ITEMS_MAX,
  SPRAY_LIMITS,
  SprayBenchmarkAnswerSchema,
  SprayGymListOrderSchema,
  SprayListAddSchema,
  SprayListCreateSchema,
  SprayListOrderSchema,
  SprayListPageSchema,
  SprayListPatchSchema,
  SprayListSummarySchema,
  SprayProblemListsSchema,
  SpraySaveAnswerSchema,
  SprayWallListsSchema,
  textProblem,
  type SprayActKind,
  type SprayListKind,
  type SprayListSummary,
} from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { refuseIfSuspended, requirePlayer } from '../auth';
import { accountOpenSql } from '../feed/audience';
import type { Env } from '../index';
import { isClean, mixesScripts } from '../moderation';
import { HIDDEN_NAME, namesSeenBy } from '../names';
import { staffAt } from '../routes/gymPage';
import { readImageBody } from './body';
import { SPRAY_SEND_LIVE } from './history';
import { BENCHMARK_SQL } from './photoSql';
import { HOUR_MS, problemFor, problemVisibleSql } from './problems';
import { ID_SHAPE, NO_STORE, fail } from './routes';
import { actBinds, actGate, problemForWrite, writableSql } from './social';

export { BENCHMARK_SQL };

type C = Context<{ Bindings: Env }>;
const CREATE_BODY_MAX = 4096;

const begin = (c: C) => {
  // Headers first: the 401 and 403 that requirePlayer throws are built from them.
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
};
const invalid = (reason: string) => fail('invalid', 400, { reason });
const notFound = () => fail('not_found', 404);
const isUnique = (e: unknown) => /UNIQUE/i.test(e instanceof Error ? `${e.message} ${String((e as { cause?: unknown }).cause ?? '')}` : String(e));
const TOKEN_LIVE = (n: number) => `EXISTS (SELECT 1 FROM spray_acts WHERE id = ?${n})`;

/** The body as JSON, or the 400 to send. The cap and the stream are the caller's: nothing is read before who is sending is settled. */
async function readJson(c: C, max: number): Promise<unknown | Response> {
  const bytes = await readImageBody(c, max);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)) as unknown;
  } catch {
    return invalid('shape');
  }
}

/** 429 when the player is at the hourly cap for `kind`, else null. */
async function atCap(c: C, kind: SprayActKind, playerId: string): Promise<Response | null> {
  const n = await c.env.DB
    .prepare('SELECT count(*) AS n FROM spray_acts WHERE user_id = ?1 AND kind = ?2 AND created_at > ?3')
    .bind(playerId, kind, Date.now() - HOUR_MS)
    .first<{ n: number }>();
  return (n?.n ?? 0) >= SPRAY_LIMITS[kind] ? fail('rate_limited', 429, { limit: kind }) : null;
}

/** The name filter K11 uses for list names: word list in comment mode, plus the homoglyph check. The refusal names no word. */
const nameRefused = (name: string): Response | null => (!isClean(name, 'comment') || mixesScripts(name) ? fail('name_not_allowed', 400) : null);
/** A gym list's description: the problem description's text rules (no link), then the word filter. */
const textRefused = (text: string): Response | null =>
  textProblem('description', text) !== null || !isClean(text, 'comment') ? fail('text_not_allowed', 400, { field: 'description' }) : null;

// ---------- rules shared by the reads ----------

const ITEM_JOIN = `JOIN spray_problems k ON k.id = i.problem_id JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id`;
/** A listed problem as one viewer may see it: S3's one rule, on published problems. */
const VISIBLE = (viewer: string, staff: string) => `k.status = 'published' AND ${problemVisibleSql(viewer, staff)}`;
/** The viewer (?2) has a live send or flash of problem `k`. */
const SENT = `EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = k.id AND s.user_id = ?2 AND ${SPRAY_SEND_LIVE})`;

type OpenList = {
  id: string;
  gymId: string;
  wallId: string;
  kind: SprayListKind;
  ownerId: string | null;
  name: string;
  description: string | null;
  color: string | null;
  isPublic: boolean;
  updatedAt: number;
  /** The viewer owns it. */
  own: boolean;
  /** Staff of the list's gym (computed for gym lists, and for a personal list when it was asked for). */
  staff: boolean;
  wallName: string;
  angleDeg: number;
};
type ListRow = {
  id: string;
  gym_id: string;
  wall_id: string;
  kind: SprayListKind;
  owner_id: string | null;
  name: string;
  description: string | null;
  color: string | null;
  is_public: number;
  updated_at: number;
  wall_name: string;
  angle_deg: number;
};
const LIST_COLUMNS = 'l.id, l.gym_id, l.wall_id, l.kind, l.owner_id, l.name, l.description, l.color, l.is_public, l.updated_at, w.name AS wall_name, w.angle_deg';
const toOpen = (r: ListRow, viewerId: string, staff: boolean): OpenList => ({
  id: r.id,
  gymId: r.gym_id,
  wallId: r.wall_id,
  kind: r.kind,
  ownerId: r.owner_id,
  name: r.name,
  description: r.description,
  color: r.color,
  isPublic: r.is_public === 1,
  updatedAt: r.updated_at,
  own: r.owner_id === viewerId,
  staff,
  wallName: r.wall_name,
  angleDeg: r.angle_deg,
});

/**
 * The list when the viewer may read it, else null for every refusal. The list exists and is not deleted; its wall is not retired, and
 * is published unless the viewer is staff there. A gym list then opens for anyone. A personal list opens for its owner always, and for
 * anyone else only while it is public, its owner is not deleted, a character or suspended, nor a private account the viewer is not
 * in a crew with and did not follow before, nothing blocks either way, no moderation hold is open on it and the viewer has not
 * reported it. (?1 list, ?2 viewer, ?3 staff, ?4 now.) One statement, given whether the
 * viewer is the gym's staff; `openSprayList` reads that first.
 */
export async function readOpenList(db: D1Database, viewerId: string, listId: string, staff: boolean, now: number): Promise<OpenList | null> {
  const row = await db
    .prepare(
      `SELECT ${LIST_COLUMNS} FROM spray_lists l JOIN spray_walls w ON w.id = l.wall_id
       WHERE l.id = ?1 AND l.deleted_at IS NULL AND w.status != 'retired' AND (w.status = 'published' OR ?3 = 1)
         AND (l.kind != 'personal' OR l.owner_id = ?2 OR (
           l.is_public = 1
           AND EXISTS (SELECT 1 FROM players o WHERE o.id = l.owner_id AND o.deleted_at IS NULL AND o.is_character = 0 AND (o.suspended_until IS NULL OR o.suspended_until <= ?4) AND ${accountOpenSql('o', '?2')})
           AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ?2 AND b.blocked_id = l.owner_id) OR (b.blocker_id = l.owner_id AND b.blocked_id = ?2))
           AND NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'spray_list' AND h.target_id = l.id AND h.resolved_at IS NULL)
           AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ?2 AND r.target_type = 'spray_list' AND r.target_id = l.id)))`,
    )
    .bind(listId, viewerId, staff ? 1 : 0, now)
    .first<ListRow>();
  return row ? toOpen(row, viewerId, staff) : null;
}

/** The list when the viewer may read it (see `readOpenList`), else null. Reads the list's gym first: whether the viewer is its staff decides the draft-wall rule. */
export async function openSprayList(c: C, viewerId: string, listId: string, now: number): Promise<OpenList | null> {
  if (!ID_SHAPE.test(listId)) return null;
  const gym = await c.env.DB.prepare('SELECT gym_id FROM spray_lists WHERE id = ?').bind(listId).first<{ gym_id: string }>();
  if (!gym) return null;
  return readOpenList(c.env.DB, viewerId, listId, (await staffAt(c, gym.gym_id)) !== null, now);
}

/**
 * The list when the viewer may write it, else null (the caller sends the 404): the owner of a personal list, or staff of a gym list's
 * gym. The wall must not be retired (an owner may still delete their personal list there), and a draft wall is staff's alone.
 */
async function writableList(c: C, viewerId: string, listId: string, deleting = false): Promise<OpenList | null> {
  if (!ID_SHAPE.test(listId)) return null;
  const db = c.env.DB;
  const row = await db
    .prepare(
      `SELECT ${LIST_COLUMNS}, w.status AS wall_status FROM spray_lists l JOIN spray_walls w ON w.id = l.wall_id WHERE l.id = ? AND l.deleted_at IS NULL`,
    )
    .bind(listId)
    .first<ListRow & { wall_status: string }>();
  if (!row || (row.wall_status === 'retired' && !(deleting && row.kind === 'personal'))) return null;
  if (row.kind === 'personal') {
    if (row.owner_id !== viewerId) return null;
    if (row.wall_status === 'draft' && (await staffAt(c, row.gym_id)) === null) return null;
    return toOpen(row, viewerId, false);
  }
  if ((await staffAt(c, row.gym_id)) === null) return null;
  return toOpen(row, viewerId, true);
}

/** The gate's rule that the list is still live and still the caller's to write (?2 is the player). `list` and `staff` are placeholders. */
const LIST_WRITABLE = (list: string, staff: string, deleting = false) =>
  `EXISTS (SELECT 1 FROM spray_lists wl JOIN spray_walls ww ON ww.id = wl.wall_id WHERE wl.id = ${list} AND wl.deleted_at IS NULL AND (ww.status != 'retired'${deleting ? " OR wl.kind = 'personal'" : ''}) AND (wl.owner_id = ?2 OR (wl.kind != 'personal' AND ${staff} = 1)))`;

/** The wall for a read or a write, with whether the viewer is its gym's staff; or the 404 (unknown, retired, or a draft for a non-staff viewer). */
async function wallFor(c: C, wallId: string): Promise<{ id: string; gymId: string; name: string; angleDeg: number; status: string; staff: boolean; staffId: string | null } | Response> {
  if (!ID_SHAPE.test(wallId)) return notFound();
  const wall = await c.env.DB
    .prepare('SELECT id, gym_id, name, angle_deg, status FROM spray_walls WHERE id = ?')
    .bind(wallId)
    .first<{ id: string; gym_id: string; name: string; angle_deg: number; status: string }>();
  if (!wall || wall.status === 'retired') return notFound();
  const staff = await staffAt(c, wall.gym_id);
  if (wall.status === 'draft' && !staff) return notFound();
  return { id: wall.id, gymId: wall.gym_id, name: wall.name, angleDeg: wall.angle_deg, status: wall.status, staff: staff !== null, staffId: staff?.staffId ?? null };
}

export const sprayListRoutes = new Hono<{ Bindings: Env }>();

// ---------- a wall's lists ----------

type SumRow = { id: string; kind: SprayListKind; name: string; color: string | null; is_public: number; updated_at: number; mine: number; n: number; sent: number; past: number };
const toSummary = (r: SumRow): SprayListSummary =>
  SprayListSummarySchema.parse({ id: r.id, kind: r.kind, name: r.name, color: r.color, public: r.is_public === 1, count: r.n, sent: r.sent, pastCount: r.past, updatedAt: r.updated_at });

/** The counts of the lists named by the CTE `ls`, over the problems this viewer can see (?2 viewer, ?3 staff), in one pass over their items. */
const TALLY = `tally AS (
    SELECT i.list_id, count(*) AS n, sum(${SENT}) AS sent, sum(k.photo_id IS NOT w.current_photo_id) AS past
    FROM spray_list_items i ${ITEM_JOIN}
    WHERE i.list_id IN (SELECT id FROM ls) AND ${VISIBLE('?2', '?3')} GROUP BY i.list_id)`;
const LS_COLUMNS = 'l.id, l.kind, l.name, l.color, l.is_public, l.position, l.created_at, l.updated_at';
const WITH_COUNTS = (source: string, where: string, order: string) =>
  `WITH ls AS (${source}), ${TALLY}
   SELECT ls.id, ls.kind, ls.name, ls.color, ls.is_public, ls.updated_at, ls.mine, ifnull(t.n, 0) AS n, ifnull(t.sent, 0) AS sent, ifnull(t.past, 0) AS past
   FROM ls LEFT JOIN tally t ON t.list_id = ls.id ${where} ${order}`;

/** One list's summary for this viewer (?1 list, ?2 viewer, ?3 staff), shown whatever its counts. */
const SUMMARY_ONE = WITH_COUNTS(`SELECT ${LS_COLUMNS}, (l.kind = 'personal') AS mine FROM spray_lists l WHERE l.id = ?1`, '', '');
const summaryOne = (db: D1Database, listId: string, viewerId: string, staff: boolean) => db.prepare(SUMMARY_ONE).bind(listId, viewerId, staff ? 1 : 0);

/** The wall's lists (?1 wall, ?2 viewer, ?3 staff): gym kinds, and the viewer's own personal lists. A climber sees a gym list only with a problem they can see in it. */
const WALL_LISTS = WITH_COUNTS(
  `SELECT ${LS_COLUMNS}, 0 AS mine FROM spray_lists l WHERE l.wall_id = ?1 AND l.deleted_at IS NULL AND l.kind != 'personal'
   UNION ALL SELECT ${LS_COLUMNS}, 1 AS mine FROM spray_lists l WHERE l.wall_id = ?1 AND l.deleted_at IS NULL AND l.kind = 'personal' AND l.owner_id = ?2`,
  'WHERE (?3 = 1 OR ls.mine = 1 OR ifnull(t.n, 0) > 0)',
  "ORDER BY ls.mine, ls.kind = 'benchmarks' DESC, ls.position, ls.created_at, ls.id",
);
const SAVED_TALLY = `SELECT count(*) AS n, ifnull(sum(${SENT}), 0) AS sent, ifnull(sum(k.photo_id IS w.current_photo_id), 0) AS on_photo
  FROM spray_bookmarks b JOIN spray_problems k ON k.id = b.problem_id JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id
  WHERE b.user_id = ?2 AND k.wall_id = ?1 AND ${VISIBLE('?2', '?3')}`;

sprayListRoutes.get('/walls/:id/lists', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const wall = await wallFor(c, c.req.param('id'));
  if (wall instanceof Response) return wall;
  const db = c.env.DB;
  const binds = [wall.id, player.id, wall.staff ? 1 : 0] as const;
  const [lists, saved] = await db.batch([db.prepare(WALL_LISTS).bind(...binds), db.prepare(SAVED_TALLY).bind(...binds)]);
  const rows = lists!.results as SumRow[];
  const s = saved!.results[0] as { n: number; sent: number; on_photo: number };
  const mine = rows.filter((r) => r.mine === 1).sort((a, b) => b.updated_at - a.updated_at || (a.id < b.id ? -1 : 1));
  return c.json(
    SprayWallListsSchema.parse({
      canEdit: wall.staff,
      gym: rows.filter((r) => r.mine === 0).map(toSummary),
      saved: { count: s.n, sent: s.sent, onPhoto: s.on_photo },
      mine: mine.map(toSummary),
    }),
  );
});

// ---------- make a list ----------

/** A personal list on a retired wall can't be opened, so it doesn't count toward its owner's cap. */
const ON_LIVE_WALL = `NOT EXISTS (SELECT 1 FROM spray_walls rw WHERE rw.id = spray_lists.wall_id AND rw.status = 'retired')`;

/** Same list, same maker, same body: a retried create. */
function sameCreate(row: ListRow & { created_by_staff: string | null }, b: { kind: string; name: string; public: boolean; description: string | null; color: string | null }, playerId: string, wallId: string): boolean {
  return (
    row.wall_id === wallId &&
    row.kind === b.kind &&
    row.name === b.name &&
    row.description === b.description &&
    row.color === b.color &&
    (row.is_public === 1) === b.public &&
    (b.kind === 'personal' ? row.owner_id === playerId : row.owner_id === null)
  );
}

sprayListRoutes.post('/walls/:id/lists', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const wall = await wallFor(c, c.req.param('id'));
  if (wall instanceof Response) return wall;
  // Suspended players can't make or name a list: said before the body is read.
  await refuseIfSuspended(c, player.id);
  const raw = await readJson(c, CREATE_BODY_MAX);
  if (raw instanceof Response) return raw;
  const parsed = SprayListCreateSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const body = parsed.data;
  const gymKind = body.kind !== 'personal';
  if (gymKind && !wall.staff) return fail('not_staff', 403);
  const refused = nameRefused(body.name) ?? (body.description !== null ? textRefused(body.description) : null);
  if (refused) return refused;

  const db = c.env.DB;
  const replay = async (): Promise<Response> => {
    const row = await db
      .prepare(`SELECT ${LIST_COLUMNS}, l.created_by_staff FROM spray_lists l JOIN spray_walls w ON w.id = l.wall_id WHERE l.id = ?`)
      .bind(body.id)
      .first<ListRow & { created_by_staff: string | null }>();
    if (!row || row.id !== body.id || !sameCreate(row, body, player.id, wall.id)) return fail('duplicate_id', 409);
    const sum = await summaryOne(db, body.id, player.id, wall.staff).first<SumRow>();
    return sum ? c.json(toSummary(sum)) : fail('duplicate_id', 409);
  };
  if (await db.prepare('SELECT 1 AS x FROM spray_lists WHERE id = ?').bind(body.id).first()) return replay();

  const token = crypto.randomUUID();
  const now = Date.now();
  // ?6 id, ?7 wall, ?8 staff at the wall's gym, ?9 personal, ?10 and ?11 the caps.
  const target = `NOT EXISTS (SELECT 1 FROM spray_lists WHERE id = ?6)
    AND EXISTS (SELECT 1 FROM spray_walls WHERE id = ?7 AND status != 'retired' AND (status = 'published' OR ?8 = 1))
    AND ((?9 = 1 AND (SELECT count(*) FROM spray_lists WHERE owner_id = ?2 AND kind = 'personal' AND deleted_at IS NULL AND ${ON_LIVE_WALL}) < ?10)
      OR (?9 = 0 AND ?8 = 1 AND (SELECT count(*) FROM spray_lists WHERE wall_id = ?7 AND kind != 'personal' AND deleted_at IS NULL) < ?11))`;
  let results: D1Result[];
  try {
    results = await db.batch([
      db.prepare(actGate('list', target)).bind(...actBinds(token, player.id, 'list', now), body.id, wall.id, wall.staff ? 1 : 0, gymKind ? 0 : 1, SPRAY_LISTS_MAX, SPRAY_GYM_LISTS_MAX),
      db
        .prepare(
          `INSERT INTO spray_lists (id, gym_id, wall_id, kind, owner_id, created_by_staff, name, description, color, is_public, position, created_at, updated_at)
           SELECT ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11,
             CASE WHEN ?5 = 'personal' THEN 0 ELSE ifnull((SELECT max(position) FROM spray_lists WHERE wall_id = ?4 AND kind != 'personal' AND deleted_at IS NULL), 0) + 1 END, ?12, ?12
           WHERE ${TOKEN_LIVE(1)}`,
        )
        .bind(token, body.id, wall.gymId, wall.id, body.kind, gymKind ? null : player.id, gymKind ? wall.staffId : null, body.name, body.description, body.color, body.public ? 1 : 0, now),
    ]);
  } catch (e) {
    if (!isUnique(e)) throw e;
    return replay();
  }
  if (results[0]!.meta.changes === 0) {
    // 404 (the wall), then what the list is up against, then the rate limit, then a parallel create of the same id.
    if (!(await wallFor(c, wall.id).then((w) => !(w instanceof Response)))) return notFound();
    if (await db.prepare('SELECT 1 AS x FROM spray_lists WHERE id = ?').bind(body.id).first()) return replay();
    const n = await db
      .prepare(`SELECT (SELECT count(*) FROM spray_lists WHERE owner_id = ?1 AND kind = 'personal' AND deleted_at IS NULL AND ${ON_LIVE_WALL}) AS mine, (SELECT count(*) FROM spray_lists WHERE wall_id = ?2 AND kind != 'personal' AND deleted_at IS NULL) AS gym`)
      .bind(player.id, wall.id)
      .first<{ mine: number; gym: number }>();
    if (!gymKind && (n?.mine ?? 0) >= SPRAY_LISTS_MAX) return fail('lists_full', 409, { max: SPRAY_LISTS_MAX });
    if (gymKind && (n?.gym ?? 0) >= SPRAY_GYM_LISTS_MAX) return fail('lists_full', 409, { max: SPRAY_GYM_LISTS_MAX });
    return (await atCap(c, 'list', player.id)) ?? fail('duplicate_id', 409);
  }
  const made = await summaryOne(db, body.id, player.id, wall.staff).first<SumRow>();
  return made ? c.json(toSummary(made), 201) : fail('duplicate_id', 409);
});

// ---------- one list ----------

type ItemRow = { id: string; name: string; grade: number | null; foot_rule: string; foot_rule_text: string | null; added_at: number; sent: number; benchmark: number; current: number; hidden: number };
const ITEM_COLUMNS = `k.id, k.name, k.grade, k.foot_rule, k.foot_rule_text, ${SENT} AS sent, ${BENCHMARK_SQL('k')} AS benchmark,
  (k.photo_id IS w.current_photo_id) AS current, (k.hidden_at IS NOT NULL) AS hidden`;
const toItem = (r: ItemRow) => ({
  id: r.id,
  name: r.name,
  grade: r.grade,
  footRule: { key: r.foot_rule, text: r.foot_rule_text },
  sent: r.sent === 1,
  benchmark: r.benchmark === 1,
  current: r.current === 1,
  hidden: r.hidden === 1,
  addedAt: r.added_at,
});

sprayListRoutes.get('/lists/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const list = await openSprayList(c, player.id, c.req.param('id'), Date.now());
  if (!list) return notFound();
  const db = c.env.DB;
  const { results } = await db
    .prepare(
      `SELECT ${ITEM_COLUMNS}, i.added_at FROM spray_list_items i ${ITEM_JOIN}
       WHERE i.list_id = ?1 AND ${VISIBLE('?2', '?3')} ORDER BY i.position, i.problem_id LIMIT ${SPRAY_LIST_ITEMS_MAX}`,
    )
    .bind(list.id, player.id, list.staff ? 1 : 0)
    .all<ItemRow>();
  let owner: { id: string | null; name: string } | null = null;
  if (list.kind === 'personal' && list.ownerId) {
    if (list.own) owner = { id: list.ownerId, name: player.displayName };
    else {
      const shown = (await namesSeenBy(db, player.id, [list.ownerId])).get(list.ownerId) ?? HIDDEN_NAME;
      owner = { id: shown === HIDDEN_NAME ? null : list.ownerId, name: shown };
    }
  }
  return c.json(
    SprayListPageSchema.parse({
      id: list.id,
      kind: list.kind,
      name: list.name,
      description: list.description,
      color: list.color,
      public: list.isPublic,
      own: list.own,
      canEdit: list.kind === 'personal' ? list.own : list.staff,
      owner,
      wall: { id: list.wallId, name: list.wallName, angleDeg: list.angleDeg },
      items: results.map(toItem),
      count: results.length,
      sent: results.filter((r) => r.sent === 1).length,
      updatedAt: list.updatedAt,
    }),
  );
});

sprayListRoutes.patch('/lists/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const list = await writableList(c, player.id, c.req.param('id'));
  if (!list) return notFound();
  const gymKind = list.kind !== 'personal';
  if (gymKind) await refuseIfSuspended(c, player.id);
  const raw = await readJson(c, CREATE_BODY_MAX);
  // A suspended player can still switch a list public or private, but not rename it or write a description: say so before judging the body.
  if (!gymKind && (raw instanceof Response || (typeof raw === 'object' && raw !== null && ('name' in raw || 'description' in raw)))) await refuseIfSuspended(c, player.id);
  if (raw instanceof Response) return raw;
  const parsed = SprayListPatchSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const b = parsed.data;
  // Keys that don't fit the kind: personal lists take name and public; gym lists take name and description; a circuit also a colour;
  // the benchmarks list is named `Benchmarks` and takes only a description.
  const fits = {
    personal: ['name', 'public'],
    official: ['name', 'description'],
    circuit: ['name', 'description', 'color'],
    benchmarks: ['description'],
  }[list.kind];
  for (const [key, value] of Object.entries(b)) if (value !== undefined && !fits.includes(key)) return invalid('kind');
  const refused = (b.name !== undefined ? nameRefused(b.name) : null) ?? (b.description ? textRefused(b.description) : null);
  if (refused) return refused;

  const db = c.env.DB;
  const next = {
    name: b.name ?? list.name,
    isPublic: b.public ?? list.isPublic,
    description: b.description === undefined ? list.description : b.description,
    color: b.color ?? list.color,
  };
  const staff = list.staff ? 1 : 0;
  if (next.name === list.name && next.isPublic === list.isPublic && next.description === list.description && next.color === list.color) {
    const same = await summaryOne(db, list.id, player.id, list.staff).first<SumRow>();
    return same ? c.json(toSummary(same)) : notFound();
  }
  const token = crypto.randomUUID();
  const now = Date.now();
  const results = await db.batch([
    db.prepare(actGate('list', LIST_WRITABLE('?6', '?7'))).bind(...actBinds(token, player.id, 'list', now), list.id, staff),
    db
      .prepare(`UPDATE spray_lists SET name = ?3, description = ?4, color = ?5, is_public = ?6, updated_at = ?7 WHERE id = ?2 AND deleted_at IS NULL AND ${TOKEN_LIVE(1)}`)
      .bind(token, list.id, next.name, next.description, next.color, next.isPublic ? 1 : 0, now),
    summaryOne(db, list.id, player.id, list.staff),
  ]);
  if (results[0]!.meta.changes === 0) {
    if (!(await writableList(c, player.id, list.id))) return notFound();
    return (await atCap(c, 'list', player.id)) ?? fail('list_changed', 409);
  }
  const out = results[2]!.results[0] as SumRow | undefined;
  return out ? c.json(toSummary(out)) : notFound();
});

sprayListRoutes.delete('/lists/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const list = await writableList(c, player.id, c.req.param('id'), true);
  if (!list) return notFound();
  if (list.kind !== 'personal') await refuseIfSuspended(c, player.id);
  const db = c.env.DB;
  const token = crypto.randomUUID();
  const now = Date.now();
  const [gate] = await db.batch([
    db.prepare(actGate('list', LIST_WRITABLE('?6', '?7', true))).bind(...actBinds(token, player.id, 'list', now), list.id, list.staff ? 1 : 0),
    db
      .prepare(`UPDATE spray_lists SET deleted_at = ?3, name = '', description = NULL, color = NULL, is_public = 0, updated_at = ?3 WHERE id = ?2 AND deleted_at IS NULL AND ${TOKEN_LIVE(1)}`)
      .bind(token, list.id, now),
    db.prepare(`DELETE FROM spray_list_items WHERE list_id = ?2 AND ${TOKEN_LIVE(1)}`).bind(token, list.id),
  ]);
  if (gate!.meta.changes === 0) {
    if (!(await writableList(c, player.id, list.id, true))) return notFound();
    return (await atCap(c, 'list', player.id)) ?? fail('list_changed', 409);
  }
  return c.body(null, 204);
});

// ---------- the problems in a list ----------

/** Problems a list's cap counts: its rows whose problem is not deleted (hidden ones count, deleted ones don't). */
const CAP_COUNT = (list: string) => `(SELECT count(*) FROM spray_list_items ci JOIN spray_problems ck ON ck.id = ci.problem_id WHERE ci.list_id = ${list} AND ck.deleted_at IS NULL)`;
const countOf = async (db: D1Database, listId: string) => ((await db.prepare(`SELECT ${CAP_COUNT('?1')} AS n`).bind(listId).first<{ n: number }>())?.n ?? 0);
/** The count an add answers with: the problems this caller can see, as in the list summary (?1 list, ?2 caller, ?3 staff). */
const SEEN_COUNT = `SELECT count(*) AS n FROM spray_list_items i ${ITEM_JOIN} WHERE i.list_id = ?1 AND ${VISIBLE('?2', '?3')}`;
const seenCount = (db: D1Database, listId: string, viewerId: string, staff: boolean) => db.prepare(SEEN_COUNT).bind(listId, viewerId, staff ? 1 : 0);
const HAS_ITEM = (list: string, problem: string) => `EXISTS (SELECT 1 FROM spray_list_items WHERE list_id = ${list} AND problem_id = ${problem})`;
const TOUCH = 'UPDATE spray_lists SET updated_at = ?3 WHERE id = ?2 AND deleted_at IS NULL AND ';

sprayListRoutes.put('/lists/:id/problems/:problemId', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const list = await writableList(c, player.id, c.req.param('id'));
  if (!list) return notFound();
  if (list.kind !== 'personal') await refuseIfSuspended(c, player.id);
  // The problem as an add may see it: the S5 answers (404 unseen, 409 draft, hidden or held).
  const found = await problemForWrite(c, c.req.param('problemId') ?? '', player.id);
  if (found instanceof Response) return found;
  if (found.row.wall_id !== list.wallId) return fail('other_wall', 409);
  const db = c.env.DB;
  const problemId = found.row.id;
  if (await db.prepare('SELECT 1 AS x FROM spray_list_items WHERE list_id = ? AND problem_id = ?').bind(list.id, problemId).first()) {
    return c.json(SprayListAddSchema.parse({ added: false, count: (await seenCount(db, list.id, player.id, found.staff).first<{ n: number }>())?.n ?? 0 }));
  }
  const token = crypto.randomUUID();
  const now = Date.now();
  // ?6 list, ?7 staff at the list's gym, ?8 problem, ?9 staff at the problem's gym, ?10 the cap, ?11 the list's wall.
  const target = `${LIST_WRITABLE('?6', '?7')} AND ${writableSql('?8', '?9')} AND NOT ${HAS_ITEM('?6', '?8')}
    AND (SELECT wall_id FROM spray_problems WHERE id = ?8) = ?11 AND ${CAP_COUNT('?6')} < ?10`;
  const results = await db.batch([
    db.prepare(actGate('list_item', target)).bind(...actBinds(token, player.id, 'list_item', now), list.id, list.staff ? 1 : 0, problemId, found.staff ? 1 : 0, SPRAY_LIST_ITEMS_MAX, list.wallId),
    db
      .prepare(
        `INSERT OR IGNORE INTO spray_list_items (list_id, problem_id, position, added_at)
         SELECT ?2, ?3, ifnull((SELECT max(position) FROM spray_list_items WHERE list_id = ?2), 0) + 1, ?4 WHERE ${TOKEN_LIVE(1)}`,
      )
      .bind(token, list.id, problemId, now),
    db.prepare(`${TOUCH}${TOKEN_LIVE(1)}`).bind(token, list.id, now),
    seenCount(db, list.id, player.id, found.staff),
  ]);
  if (results[0]!.meta.changes === 0) {
    // 404 (the list), then the S5 problem answers, then the wall, then a parallel add, then the cap, then the rate limit.
    if (!(await writableList(c, player.id, list.id))) return notFound();
    const again = await problemForWrite(c, problemId, player.id);
    if (again instanceof Response) return again;
    if (await db.prepare('SELECT 1 AS x FROM spray_list_items WHERE list_id = ? AND problem_id = ?').bind(list.id, problemId).first()) {
      return c.json(SprayListAddSchema.parse({ added: false, count: (await seenCount(db, list.id, player.id, again.staff).first<{ n: number }>())?.n ?? 0 }));
    }
    if ((await countOf(db, list.id)) >= SPRAY_LIST_ITEMS_MAX) return fail('list_full', 409, { max: SPRAY_LIST_ITEMS_MAX });
    return (await atCap(c, 'list_item', player.id)) ?? fail('list_changed', 409);
  }
  return c.json(SprayListAddSchema.parse({ added: true, count: (results[3]!.results[0] as { n: number }).n }));
});

sprayListRoutes.delete('/lists/:id/problems/:problemId', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const list = await writableList(c, player.id, c.req.param('id'));
  if (!list) return notFound();
  if (list.kind !== 'personal') await refuseIfSuspended(c, player.id);
  const db = c.env.DB;
  const rawId = c.req.param('problemId') ?? '';
  if (!ID_SHAPE.test(rawId)) return notFound();
  const problemId = rawId.toLowerCase();
  if (!(await db.prepare('SELECT 1 AS x FROM spray_list_items WHERE list_id = ? AND problem_id = ?').bind(list.id, problemId).first())) return c.body(null, 204);
  const token = crypto.randomUUID();
  const now = Date.now();
  const [gate] = await db.batch([
    db.prepare(actGate('list_item', `${LIST_WRITABLE('?6', '?7')} AND ${HAS_ITEM('?6', '?8')}`)).bind(...actBinds(token, player.id, 'list_item', now), list.id, list.staff ? 1 : 0, problemId),
    db.prepare(`DELETE FROM spray_list_items WHERE list_id = ?2 AND problem_id = ?3 AND ${TOKEN_LIVE(1)}`).bind(token, list.id, problemId),
    db.prepare(`${TOUCH}${TOKEN_LIVE(1)}`).bind(token, list.id, now),
  ]);
  if (gate!.meta.changes === 0) {
    if (!(await writableList(c, player.id, list.id))) return notFound();
    return (await atCap(c, 'list_item', player.id)) ?? c.body(null, 204);
  }
  return c.body(null, 204);
});

/** The sent order is of the problems the caller can see: they must be exactly the list's members that pass the item rule for them (?2 caller, ?6 list, ?8 the json list, ?9 staff). */
const ORDER_MATCHES = `(SELECT count(*) FROM json_each(?8)) = (SELECT count(*) FROM spray_list_items i ${ITEM_JOIN} WHERE i.list_id = ?6 AND ${VISIBLE('?2', '?9')})
  AND NOT EXISTS (SELECT 1 FROM json_each(?8) j WHERE NOT EXISTS (SELECT 1 FROM spray_list_items i ${ITEM_JOIN} WHERE i.list_id = ?6 AND i.problem_id = j.value AND ${VISIBLE('?2', '?9')}))`;

sprayListRoutes.put('/lists/:id/order', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const list = await writableList(c, player.id, c.req.param('id'));
  if (!list) return notFound();
  if (list.kind !== 'personal') await refuseIfSuspended(c, player.id);
  const raw = await readJson(c, SPRAY_LIST_BODY_MAX);
  if (raw instanceof Response) return raw;
  const parsed = SprayListOrderSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  // Hidden problems are the gym staff's to see, so the staff flag is the list's gym's, whoever owns the list.
  const staff = list.staff || (await staffAt(c, list.gymId)) !== null;
  const db = c.env.DB;
  const token = crypto.randomUUID();
  const now = Date.now();
  const json = JSON.stringify(parsed.data.problems);
  const results = await db.batch([
    db.prepare(actGate('list_item', `${LIST_WRITABLE('?6', '?7')} AND ${ORDER_MATCHES}`)).bind(...actBinds(token, player.id, 'list_item', now), list.id, list.staff ? 1 : 0, json, staff ? 1 : 0),
    db
      .prepare(
        `UPDATE spray_list_items SET position = ifnull((SELECT j.key + 1 FROM json_each(?3) j WHERE j.value = spray_list_items.problem_id), 1000 + position)
         WHERE list_id = ?2 AND ${TOKEN_LIVE(1)}`,
      )
      .bind(token, list.id, json),
    db.prepare(`${TOUCH}${TOKEN_LIVE(1)}`).bind(token, list.id, now),
  ]);
  if (results[0]!.meta.changes === 0) {
    if (!(await writableList(c, player.id, list.id))) return notFound();
    return orderWhy(c, player.id, list.id, json, staff);
  }
  return c.json({ ok: true });
});

/** Why an order gate wrote nothing: the sent set no longer matches what the caller sees (409), else the hourly limit (429). */
async function orderWhy(c: C, playerId: string, listId: string, json: string, staff: boolean): Promise<Response> {
  // The same text as the gate, with the numbers it expects: ?1 is unused, ?2 the caller, ?6 the list, ?8 the order, ?9 staff.
  const row = await c.env.DB
    .prepare(`SELECT (${ORDER_MATCHES}) AS ok`)
    .bind(null, playerId, null, null, null, listId, null, json, staff ? 1 : 0)
    .first<{ ok: number }>();
  if (row?.ok !== 1) return fail('order_changed', 409);
  return (await atCap(c, 'list_item', playerId)) ?? fail('list_changed', 409);
}

// ---------- a wall's gym lists in order ----------

sprayListRoutes.put('/walls/:id/lists/order', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const wall = await wallFor(c, c.req.param('id'));
  if (wall instanceof Response) return wall;
  if (!wall.staff) return notFound();
  await refuseIfSuspended(c, player.id);
  const raw = await readJson(c, SPRAY_LIST_BODY_MAX);
  if (raw instanceof Response) return raw;
  const parsed = SprayGymListOrderSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const db = c.env.DB;
  const json = JSON.stringify(parsed.data.lists);
  const bench = await db
    .prepare(`SELECT 1 AS x FROM spray_lists WHERE wall_id = ?1 AND kind = 'benchmarks' AND deleted_at IS NULL AND id IN (SELECT value FROM json_each(?2))`)
    .bind(wall.id, json)
    .first();
  if (bench) return invalid('benchmarks');
  const token = crypto.randomUUID();
  const now = Date.now();
  // The sent ids must be exactly the wall's live gym lists other than the benchmarks one (?6 wall, ?7 the json list).
  const members = `SELECT id FROM spray_lists WHERE wall_id = ?6 AND kind NOT IN ('personal', 'benchmarks') AND deleted_at IS NULL`;
  const matches = `(SELECT count(*) FROM json_each(?7)) = (SELECT count(*) FROM (${members}))
    AND NOT EXISTS (SELECT 1 FROM json_each(?7) j WHERE j.value NOT IN (${members}))`;
  const results = await db.batch([
    db.prepare(actGate('list', matches)).bind(...actBinds(token, player.id, 'list', now), wall.id, json),
    db
      .prepare(
        `UPDATE spray_lists SET position = (SELECT j.key + 1 FROM json_each(?3) j WHERE j.value = spray_lists.id)
         WHERE wall_id = ?2 AND kind NOT IN ('personal', 'benchmarks') AND deleted_at IS NULL AND ${TOKEN_LIVE(1)}`,
      )
      .bind(token, wall.id, json),
  ]);
  if (results[0]!.meta.changes === 0) {
    const row = await db.prepare(`SELECT (${matches.replaceAll('?6', '?1').replaceAll('?7', '?2')}) AS ok`).bind(wall.id, json).first<{ ok: number }>();
    if (row?.ok !== 1) return fail('order_changed', 409);
    return (await atCap(c, 'list', player.id)) ?? fail('list_changed', 409);
  }
  return c.json({ ok: true });
});

// ---------- benchmarks ----------

/** The staff member's view of a problem for a benchmark toggle: the problem as they may see it, or the 404 for everyone who isn't that gym's staff. */
async function benchmarkTarget(c: C, playerId: string) {
  const row = await problemFor(c, c.req.param('id') ?? '', playerId);
  if (row instanceof Response) return row;
  if (!row.staff) return notFound();
  return row;
}

sprayListRoutes.put('/problems/:id/benchmark', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const row = await benchmarkTarget(c, player.id);
  if (row instanceof Response) return row;
  if (row.status !== 'published') return fail('not_published', 409);
  if (row.hidden_at !== null) return fail('problem_hidden', 409);
  await refuseIfSuspended(c, player.id);
  const db = c.env.DB;
  const answer = () => c.json(SprayBenchmarkAnswerSchema.parse({ benchmark: true }));
  const flag = async () => (await db.prepare(`SELECT ${BENCHMARK_SQL('k')} AS b FROM spray_problems k WHERE k.id = ?`).bind(row.id).first<{ b: number }>())?.b === 1;
  if (await flag()) return answer();
  const staffRow = await staffAt(c, row.gym_id);
  const token = crypto.randomUUID();
  const now = Date.now();
  // ?6 problem, ?7 staff, ?8 wall, ?9 the gym-list cap, ?10 the item cap. The wall's list is found again by a subquery, never by the id
  // made here: the insert may be a no-op because a parallel call already made the list.
  const LIVE_BENCH = `SELECT id FROM spray_lists WHERE wall_id = ?8 AND kind = 'benchmarks' AND deleted_at IS NULL`;
  const target = `${writableSql('?6', '?7')} AND NOT EXISTS (SELECT 1 FROM spray_list_items bi WHERE bi.problem_id = ?6 AND bi.list_id IN (${LIVE_BENCH}))
    AND (EXISTS (${LIVE_BENCH}) OR (SELECT count(*) FROM spray_lists WHERE wall_id = ?8 AND kind != 'personal' AND deleted_at IS NULL) < ?9)
    AND ${CAP_COUNT(`(${LIVE_BENCH})`)} < ?10`;
  const results = await db.batch([
    db.prepare(actGate('list_item', target)).bind(...actBinds(token, player.id, 'list_item', now), row.id, 1, row.wall_id, SPRAY_GYM_LISTS_MAX, SPRAY_LIST_ITEMS_MAX),
    db
      .prepare(
        `INSERT INTO spray_lists (id, gym_id, wall_id, kind, owner_id, created_by_staff, name, is_public, position, created_at, updated_at)
         SELECT ?2, ?3, ?4, 'benchmarks', NULL, ?5, ?6, 0, 0, ?7, ?7 WHERE ${TOKEN_LIVE(1)} ON CONFLICT DO NOTHING`,
      )
      .bind(token, crypto.randomUUID(), row.gym_id, row.wall_id, staffRow?.staffId ?? null, SPRAY_BENCHMARKS_NAME, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO spray_list_items (list_id, problem_id, position, added_at)
         SELECT l.id, ?2, ifnull((SELECT max(position) FROM spray_list_items WHERE list_id = l.id), 0) + 1, ?4
         FROM spray_lists l WHERE l.wall_id = ?3 AND l.kind = 'benchmarks' AND l.deleted_at IS NULL AND ${TOKEN_LIVE(1)}`,
      )
      .bind(token, row.id, row.wall_id, now),
    db
      .prepare(`UPDATE spray_lists SET updated_at = ?3 WHERE wall_id = ?2 AND kind = 'benchmarks' AND deleted_at IS NULL AND ${TOKEN_LIVE(1)}`)
      .bind(token, row.wall_id, now),
  ]);
  if (results[0]!.meta.changes === 0) {
    const again = await problemForWrite(c, row.id, player.id);
    if (again instanceof Response) return again;
    if (await flag()) return answer();
    const n = await db
      .prepare(
        `SELECT (SELECT count(*) FROM spray_lists WHERE wall_id = ?1 AND kind != 'personal' AND deleted_at IS NULL) AS gym,
                EXISTS (SELECT 1 FROM spray_lists WHERE wall_id = ?1 AND kind = 'benchmarks' AND deleted_at IS NULL) AS has,
                ${CAP_COUNT(`(SELECT id FROM spray_lists WHERE wall_id = ?1 AND kind = 'benchmarks' AND deleted_at IS NULL)`)} AS items`,
      )
      .bind(row.wall_id)
      .first<{ gym: number; has: number; items: number }>();
    if (n && n.has === 0 && n.gym >= SPRAY_GYM_LISTS_MAX) return fail('lists_full', 409, { max: SPRAY_GYM_LISTS_MAX });
    if (n && n.items >= SPRAY_LIST_ITEMS_MAX) return fail('list_full', 409, { max: SPRAY_LIST_ITEMS_MAX });
    return (await atCap(c, 'list_item', player.id)) ?? (await flag() ? answer() : fail('list_changed', 409));
  }
  return answer();
});

sprayListRoutes.delete('/problems/:id/benchmark', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const row = await benchmarkTarget(c, player.id);
  if (row instanceof Response) return row;
  await refuseIfSuspended(c, player.id);
  const db = c.env.DB;
  const answer = () => c.json(SprayBenchmarkAnswerSchema.parse({ benchmark: false }));
  const flag = async () => (await db.prepare(`SELECT ${BENCHMARK_SQL('k')} AS b FROM spray_problems k WHERE k.id = ?`).bind(row.id).first<{ b: number }>())?.b === 1;
  if (!(await flag())) return answer();
  const token = crypto.randomUUID();
  const now = Date.now();
  const LIVE_BENCH = `SELECT id FROM spray_lists WHERE wall_id = ?7 AND kind = 'benchmarks' AND deleted_at IS NULL`;
  const results = await db.batch([
    db
      .prepare(actGate('list_item', `EXISTS (SELECT 1 FROM spray_list_items bi WHERE bi.problem_id = ?6 AND bi.list_id IN (${LIVE_BENCH}))`))
      .bind(...actBinds(token, player.id, 'list_item', now), row.id, row.wall_id),
    db
      .prepare(`DELETE FROM spray_list_items WHERE problem_id = ?2 AND list_id IN (SELECT id FROM spray_lists WHERE wall_id = ?3 AND kind = 'benchmarks' AND deleted_at IS NULL) AND ${TOKEN_LIVE(1)}`)
      .bind(token, row.id, row.wall_id),
    db
      .prepare(`UPDATE spray_lists SET updated_at = ?3 WHERE wall_id = ?2 AND kind = 'benchmarks' AND deleted_at IS NULL AND ${TOKEN_LIVE(1)}`)
      .bind(token, row.wall_id, now),
  ]);
  if (results[0]!.meta.changes === 0) return (await atCap(c, 'list_item', player.id)) ?? answer();
  return answer();
});

// ---------- saves ----------

const SAVE_STATE = (db: D1Database, problemId: string, userId: string) =>
  db.prepare('SELECT EXISTS (SELECT 1 FROM spray_bookmarks WHERE problem_id = ?1 AND user_id = ?2) AS saved').bind(problemId, userId);

/** Save or unsave. A call that changes nothing writes nothing and answers the state; one that changes a row is counted, so toggling can't dodge the cap. */
async function setSave(c: C, want: boolean) {
  begin(c);
  const player = await requirePlayer(c);
  // Suspended players can still save. A save is a write only to a problem they could write to; taking one back needs only that they can see it.
  const found = want ? await problemForWrite(c, c.req.param('id') ?? '', player.id) : await problemFor(c, c.req.param('id') ?? '', player.id).then((row) => (row instanceof Response ? row : { row, staff: row.staff }));
  if (found instanceof Response) return found;
  const { row, staff } = found;
  const db = c.env.DB;
  const answer = (saved: boolean) => c.json(SpraySaveAnswerSchema.parse({ saved }));
  const before = await SAVE_STATE(db, row.id, player.id).first<{ saved: number }>();
  if ((before?.saved === 1) === want) return answer(want);
  const token = crypto.randomUUID();
  const now = Date.now();
  const here = `EXISTS (SELECT 1 FROM spray_bookmarks WHERE user_id = ?2 AND problem_id = ?6)`;
  const rule = want ? writableSql('?6', '?7') : `EXISTS (SELECT 1 FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id WHERE k.id = ?6 AND ${problemVisibleSql('?2', '?7')})`;
  const results = await db.batch([
    db.prepare(actGate('save', `${rule} AND ${want ? 'NOT ' : ''}${here}`)).bind(...actBinds(token, player.id, 'save', now), row.id, staff ? 1 : 0),
    want
      ? db.prepare(`INSERT OR IGNORE INTO spray_bookmarks (user_id, problem_id, created_at) SELECT ?2, ?3, ?4 WHERE ${TOKEN_LIVE(1)}`).bind(token, player.id, row.id, now)
      : db.prepare(`DELETE FROM spray_bookmarks WHERE user_id = ?2 AND problem_id = ?3 AND ${TOKEN_LIVE(1)}`).bind(token, player.id, row.id),
  ]);
  if (results[0]!.meta.changes === 0) {
    const why = await atCap(c, 'save', player.id);
    if (why) return why;
    // A parallel call already made the change, or the problem changed under us.
    if (want) {
      const again = await problemForWrite(c, row.id, player.id);
      if (again instanceof Response) return again;
    }
    const now2 = await SAVE_STATE(db, row.id, player.id).first<{ saved: number }>();
    return (now2?.saved === 1) === want ? answer(want) : fail('problem_changed', 409);
  }
  return answer(want);
}
sprayListRoutes.put('/problems/:id/save', (c) => setSave(c, true));
sprayListRoutes.delete('/problems/:id/save', (c) => setSave(c, false));

sprayListRoutes.get('/walls/:id/saved', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const wall = await wallFor(c, c.req.param('id'));
  if (wall instanceof Response) return wall;
  const db = c.env.DB;
  const binds = [wall.id, player.id, wall.staff ? 1 : 0] as const;
  const [items, tally] = await db.batch([
    db
      .prepare(
        `SELECT ${ITEM_COLUMNS}, b.created_at AS added_at
         FROM spray_bookmarks b JOIN spray_problems k ON k.id = b.problem_id JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id
         WHERE b.user_id = ?2 AND k.wall_id = ?1 AND ${VISIBLE('?2', '?3')} ORDER BY b.created_at DESC, b.rowid DESC LIMIT ${SPRAY_LIST_ITEMS_MAX}`,
      )
      .bind(...binds),
    db.prepare(SAVED_TALLY).bind(...binds),
  ]);
  const t = tally!.results[0] as { n: number; sent: number };
  const rows = items!.results as ItemRow[];
  return c.json(
    SprayListPageSchema.parse({
      id: null,
      kind: 'saved',
      name: 'Saved',
      description: null,
      color: null,
      public: false,
      own: true,
      canEdit: false,
      owner: null,
      wall: { id: wall.id, name: wall.name, angleDeg: wall.angleDeg },
      items: rows.map(toItem),
      count: t.n,
      sent: t.sent,
      updatedAt: rows[0]?.added_at ?? 0,
    }),
  );
});

// ---------- the Add to list sheet ----------

sprayListRoutes.get('/problems/:id/lists', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const row = await problemFor(c, c.req.param('id') ?? '', player.id);
  if (row instanceof Response) return row;
  const db = c.env.DB;
  // ?1 problem, ?2 viewer, ?3 wall, ?4 staff. The viewer's own lists on this wall, and for staff the gym's (the benchmarks list has its own toggle).
  const [flags, lists] = await db.batch([
    db
      .prepare(`SELECT EXISTS (SELECT 1 FROM spray_bookmarks WHERE user_id = ?2 AND problem_id = ?1) AS saved, ${BENCHMARK_SQL('k')} AS benchmark FROM spray_problems k WHERE k.id = ?1`)
      .bind(row.id, player.id),
    db
      .prepare(
        `SELECT l.id, l.kind, l.name, ${HAS_ITEM('l.id', '?1')} AS has FROM spray_lists l
         WHERE l.wall_id = ?3 AND l.deleted_at IS NULL AND ((l.kind = 'personal' AND l.owner_id = ?2) OR (?4 = 1 AND l.kind IN ('official', 'circuit')))
         ORDER BY l.kind != 'personal', l.position, l.updated_at DESC, l.id`,
      )
      .bind(row.id, player.id, row.wall_id, row.staff ? 1 : 0),
  ]);
  const f = flags!.results[0] as { saved: number; benchmark: number };
  return c.json(
    SprayProblemListsSchema.parse({
      saved: f.saved === 1,
      benchmark: f.benchmark === 1,
      canBenchmark: row.staff,
      lists: (lists!.results as { id: string; kind: SprayListKind; name: string; has: number }[]).map((l) => ({ id: l.id, kind: l.kind, name: l.name, has: l.has === 1 })),
    }),
  );
});
