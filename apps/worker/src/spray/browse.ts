// S4: browsing a spray wall's problems, and the staff foot-rule presets.
//   GET    /api/spray/photos/:id/problems    one page (24) of cards for a published photo: filters, a sort, a keyset cursor, a first-page total
//   GET    /api/spray/walls/:id/foot-rules   the gym's live presets and whether the caller may edit them
//   POST   /api/spray/walls/:id/foot-rules   staff add a preset
//   DELETE /api/spray/foot-rules/:id         staff remove one (soft)
// Who reads what: any signed-in player, through the one rule the problem page uses (`problemVisibleSql`), so the list never shows what
// the page would 404. A page is a keyset walk over a partial index; the cursor is opaque, validated and bound to its filter, but not
// signed (a forged one only skips around rows this viewer may already see). Game-free: no XP, territory or league.
import {
  FootPresetCreateSchema,
  SPRAY_BROWSE_PAGE,
  SPRAY_FOOT_PRESETS_MAX,
  SPRAY_FOOT_PRESET_ROWS_MAX,
  SprayBrowseQuerySchema,
  SprayFootPresetsSchema,
  SprayProblemPageSchema,
  asciiLower,
  browseKey,
  decodeCursor,
  encodeCursor,
  filterHash,
  hasLink,
  textProblem,
  type BrowseCursor,
  type SprayBrowseQuery,
  type SprayProblemPage,
} from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { isClean } from '../moderation';
import { HIDDEN_NAME, playersSeenBy } from '../names';
import { staffAt } from '../routes/gymPage';
import { readImageBody } from './body';
import { SPRAY_SEND_LIVE } from './history';
import { BENCHMARK_SQL, COMMENTS_VISIBLE_SQL } from './photoSql';
import { openSprayList } from './lists';
import { problemVisibleSql } from './problems';
import { ID_SHAPE, NO_STORE, fail } from './routes';

type C = Context<{ Bindings: Env }>;

const PRESET_BODY_MAX = 1024;

const begin = (c: C) => {
  // Headers first: the 401 and 403 that requirePlayer throws are built from them.
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
};
const invalid = (reason: string) => fail('invalid', 400, { reason });
/** 403 `suspended` for a suspension read in an earlier query: the answer `refuseIfSuspended` gives, without another statement. */
function refuseSuspended(c: C, until: number | null): void {
  if (until !== null && until > Date.now()) throw new HTTPException(403, { res: c.json({ error: 'suspended' }, 403) });
}
const isUnique = (e: unknown) => /UNIQUE/i.test(e instanceof Error ? `${e.message} ${String((e as { cause?: unknown }).cause ?? '')}` : String(e));

export const sprayBrowseRoutes = new Hono<{ Bindings: Env }>();

// ---------- the list ----------

/** A published, not discarded photo on a wall that is not retired, with whether the caller is that gym's staff; or the one 404. */
async function photoFor(c: C, photoId: string): Promise<{ photoId: string; wallId: string; gymId: string; staff: boolean } | Response> {
  if (!ID_SHAPE.test(photoId)) return fail('not_found', 404);
  const row = await c.env.DB
    .prepare(
      `SELECT p.id, p.wall_id, p.gym_id, w.status AS wall_status FROM spray_wall_photos p JOIN spray_walls w ON w.id = p.wall_id
       WHERE p.id = ? AND p.version IS NOT NULL AND p.discarded_at IS NULL AND w.status != 'retired'`,
    )
    .bind(photoId)
    .first<{ id: string; wall_id: string; gym_id: string; wall_status: string }>();
  if (!row) return fail('not_found', 404);
  const staff = (await staffAt(c, row.gym_id)) !== null;
  // A wall back in draft is for that gym's staff only.
  if (row.wall_status === 'draft' && !staff) return fail('not_found', 404);
  return { photoId: row.id, wallId: row.wall_id, gymId: row.gym_id, staff };
}

export type ListRow = {
  id: string;
  name: string;
  grade: number | null;
  foot_rule: string;
  foot_rule_text: string | null;
  tags: string;
  status: 'draft' | 'published';
  hidden: number;
  setter_id: string | null;
  published_at: number | null;
  updated_at: number;
  setter_gone: number;
  holds: string | null;
  /** `{holdId: n}` for the numbered live holds, `{}` when none. */
  numbers?: string;
  gone: number;
  sends: number;
  likes: number;
  sent: number;
  liked: number;
  benchmark: number;
  comments?: number;
  /** The `activity` sort's key: the last log or comment, else the publish time. */
  activity_key: number | null;
};

/** The grade a keyset compares on: `V?` sorts after every grade in both directions. */
const gradeKey = (grade: number | null, sort: 'easy' | 'hard') => grade ?? (sort === 'easy' ? 18 : -1);

/**
 * The page the phone gets, from up to 25 rows: the first 24 as cards, and a cursor from the 24th when a 25th came back. `names` is
 * what `playersSeenBy` shows this viewer for the page's other setters (`A climber` for a hidden one).
 */
export function buildPage(
  rows: ListRow[],
  viewer: { id: string; name: string },
  names: Map<string, string>,
  at: { s: BrowseCursor['s']; f: string },
  total: number | null,
): SprayProblemPage {
  const items = rows.slice(0, SPRAY_BROWSE_PAGE);
  const last = items.at(-1);
  const more = rows.length > SPRAY_BROWSE_PAGE && last !== undefined;
  const keys = (r: ListRow): number[] =>
    at.s === 'mine' ? [r.updated_at] : at.s === 'new' ? [r.published_at ?? 0] : at.s === 'activity' ? [r.activity_key ?? 0] : [gradeKey(r.grade, at.s), r.published_at ?? 0];
  return SprayProblemPageSchema.parse({
    items: items.map((r) => {
      const own = r.setter_id === viewer.id;
      const seen = r.setter_id ? (own ? viewer.name : names.get(r.setter_id)) : undefined;
      const numbers = JSON.parse(r.numbers ?? '{}') as Record<string, number>;
      return {
        ...(Object.keys(numbers).length > 0 ? { numbers } : {}),
        id: r.id,
        name: r.name,
        grade: r.grade,
        footRule: { key: r.foot_rule, text: r.foot_rule_text },
        tags: JSON.parse(r.tags) as string[],
        status: r.status,
        hidden: r.hidden === 1,
        own,
        setter: !r.setter_id || r.setter_gone === 1 || seen === undefined ? null : seen === HIDDEN_NAME && !own ? { userId: null, name: seen } : { userId: r.setter_id, name: seen },
        publishedAt: r.published_at,
        updatedAt: r.updated_at,
        holds: r.holds ?? '',
        gone: r.gone,
        sends: r.sends,
        likes: r.likes,
        sent: r.sent === 1,
        liked: r.liked === 1,
        benchmark: r.benchmark === 1,
        comments: r.comments ?? 0,
      };
    }),
    nextCursor: more ? encodeCursor({ v: 1, s: at.s, f: at.f, k: keys(last), id: last.id }) : null,
    total,
  });
}

const EMPTY_PAGE = (): SprayProblemPage => ({ items: [], nextCursor: null, total: 0 });

/** The sort's index order (spray_problems_browse_new, _easy, _hard), which the keyset below follows column for column. */
const ORDER: Record<BrowseCursor['s'], string> = {
  new: 'k.published_at DESC, k.id DESC',
  easy: 'ifnull(k.grade, 18) ASC, k.published_at DESC, k.id DESC',
  hard: 'ifnull(k.grade, -1) DESC, k.published_at DESC, k.id DESC',
  mine: 'k.updated_at DESC, k.id DESC',
  activity: 'ifnull(k.activity_at, k.published_at) DESC, k.id DESC',
};

const FROM = `FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id`;

/**
 * The WHERE of one list (shared by the page and the count) and the keyset clause, with every value bound. ?1 photo, ?2 viewer, ?3 staff.
 * The view's own text repeats the partial index's WHERE exactly, so the planner can use it.
 */
function whereOf(q: Omit<SprayBrowseQuery, 'cursor'>, o: { photoId: string; gymId: string; viewer: string; staff: boolean }) {
  const binds: (string | number)[] = [o.photoId, o.viewer, o.staff ? 1 : 0];
  const bind = (v: string | number) => (binds.push(v), `?${binds.length}`);
  const and: string[] = ['k.photo_id = ?1', q.view === 'mine' ? `k.setter_id = ?2 AND k.deleted_at IS NULL` : `k.status = 'published' AND k.deleted_at IS NULL`, problemVisibleSql('?2', '?3')];
  const ranged = q.gmin !== null || q.gmax !== null;
  if (!q.vq) and.push('k.grade IS NOT NULL');
  const range = [q.gmin !== null ? `k.grade >= ${bind(q.gmin)}` : '', q.gmax !== null ? `k.grade <= ${bind(q.gmax)}` : ''].filter(Boolean).join(' AND ');
  if (ranged) and.push(q.vq ? `(${range} OR k.grade IS NULL)` : range);
  if (q.foot?.startsWith('p:')) {
    and.push(`k.foot_rule = 'custom' AND k.foot_rule_text = (SELECT label FROM spray_foot_presets WHERE id = ${bind(q.foot.slice(2))} AND gym_id = ${bind(o.gymId)} AND removed_at IS NULL) COLLATE NOCASE`);
  } else if (q.foot) and.push(`k.foot_rule = ${bind(q.foot)}`);
  if (q.tags.length > 0) and.push(`EXISTS (SELECT 1 FROM json_each(k.tags) WHERE value IN (${q.tags.map(bind).join(', ')}))`);
  if (q.setter) and.push(`k.setter_id = ${bind(q.setter)}`);
  if (q.q) and.push(`instr(lower(k.name), ${bind(asciiLower(q.q))}) > 0`);
  if (q.sent) and.push(`${q.sent === 'sent' ? '' : 'NOT '}${SENT_BY_VIEWER}`);
  if (q.liked) and.push('EXISTS (SELECT 1 FROM spray_likes l WHERE l.problem_id = k.id AND l.user_id = ?2)');
  if (q.hold) and.push(`EXISTS (SELECT 1 FROM spray_problem_holds ph WHERE ph.problem_id = k.id AND ph.hold_id = ${bind(q.hold)})`);
  if (q.bench) and.push(BENCHMARK_SQL('k'));
  if (q.saved) and.push('EXISTS (SELECT 1 FROM spray_bookmarks b WHERE b.user_id = ?2 AND b.problem_id = k.id)');
  if (q.inList) and.push(`EXISTS (SELECT 1 FROM spray_list_items i WHERE i.list_id = ${bind(q.inList)} AND i.problem_id = k.id)`);
  return { and, binds, bind };
}

/** The viewer (?2) has a live send or flash of the problem. */
const SENT_BY_VIEWER = `EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = k.id AND s.user_id = ?2 AND ${SPRAY_SEND_LIVE})`;

/** Rows strictly after the cursor's, in the sort's order: expanded ORs, never row values with mixed directions. */
function keysetOf(cur: BrowseCursor, bind: (v: string | number) => string): string {
  const [a = 0, b = 0] = cur.k;
  if (cur.s === 'mine') {
    const u = bind(a);
    return `(k.updated_at < ${u} OR (k.updated_at = ${u} AND k.id < ${bind(cur.id)}))`;
  }
  if (cur.s === 'activity') {
    const t = bind(a);
    return `(ifnull(k.activity_at, k.published_at) < ${t} OR (ifnull(k.activity_at, k.published_at) = ${t} AND k.id < ${bind(cur.id)}))`;
  }
  if (cur.s === 'new') {
    const t = bind(a);
    return `(k.published_at < ${t} OR (k.published_at = ${t} AND k.id < ${bind(cur.id)}))`;
  }
  const g = bind(a);
  const t = bind(b);
  const expr = cur.s === 'easy' ? 'ifnull(k.grade, 18)' : 'ifnull(k.grade, -1)';
  return `(${expr} ${cur.s === 'easy' ? '>' : '<'} ${g} OR (${expr} = ${g} AND (k.published_at < ${t} OR (k.published_at = ${t} AND k.id < ${bind(cur.id)}))))`;
}

const LIST_COLUMNS = `k.id, k.name, k.grade, k.foot_rule, k.foot_rule_text, k.tags, k.status, k.hidden_at IS NOT NULL AS hidden, k.setter_id, k.published_at, k.updated_at,
  (k.setter_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM players s WHERE s.id = k.setter_id AND s.deleted_at IS NULL AND s.is_character = 0)) AS setter_gone,
  (SELECT group_concat(CASE ph.role WHEN 'start' THEN 's' WHEN 'hand' THEN 'h' WHEN 'foot' THEN 'f' ELSE 't' END || ph.hold_id, ',')
     FROM spray_problem_holds ph JOIN spray_holds h ON h.id = ph.hold_id WHERE ph.problem_id = k.id AND h.removed_at IS NULL) AS holds,
  (SELECT json_group_object(ph.hold_id, ph.seq) FROM spray_problem_holds ph JOIN spray_holds h ON h.id = ph.hold_id
     WHERE ph.problem_id = k.id AND h.removed_at IS NULL AND ph.seq IS NOT NULL) AS numbers,
  (SELECT count(*) FROM spray_problem_holds ph JOIN spray_holds h ON h.id = ph.hold_id WHERE ph.problem_id = k.id AND h.removed_at IS NOT NULL) AS gone,
  (SELECT count(DISTINCT s.user_id) FROM spray_logs s WHERE s.problem_id = k.id AND ${SPRAY_SEND_LIVE}) AS sends,
  (SELECT count(*) FROM spray_likes l WHERE l.problem_id = k.id) AS likes,
  ${SENT_BY_VIEWER} AS sent,
  EXISTS (SELECT 1 FROM spray_likes l WHERE l.problem_id = k.id AND l.user_id = ?2) AS liked,
  ${BENCHMARK_SQL('k')} AS benchmark,
  (SELECT count(*) ${COMMENTS_VISIBLE_SQL('k.id', '?2')}) AS comments,
  ifnull(k.activity_at, k.published_at) AS activity_key`;

sprayBrowseRoutes.get('/photos/:id/problems', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const photo = await photoFor(c, c.req.param('id'));
  if (photo instanceof Response) return photo;

  const raw: Record<string, string | string[]> = Object.fromEntries(new URL(c.req.url).searchParams);
  const tags = c.req.queries('tag');
  if (tags) raw.tag = tags;
  // `hold` or `in` given twice is a mistake, not a choice between two: refuse it rather than keep the last.
  if (['hold', 'in'].some((key) => (c.req.queries(key)?.length ?? 0) > 1)) return invalid('shape');
  const parsed = SprayBrowseQuerySchema.safeParse(raw);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return invalid(field === 'gmin' || field === 'gmax' ? 'grade' : field === 'q' ? 'search' : 'shape');
  }
  const { cursor: cursorText, ...query } = parsed.data;
  const s = query.view === 'mine' ? 'mine' : query.sort;
  const f = filterHash(browseKey(photo.photoId, query));
  const cursor = cursorText === null ? null : decodeCursor(cursorText);
  if (cursorText !== null && (cursor === null || cursor.s !== s || cursor.f !== f)) return invalid('cursor');

  const db = c.env.DB;
  const viewer = { id: player.id, name: player.displayName };
  // A setter this viewer can't see by name (hidden, deleted or unknown) gets the same page as one with no problems.
  if (query.setter && (await playersSeenBy(db, player.id, [query.setter])).get(query.setter)?.name === HIDDEN_NAME) return c.json(EMPTY_PAGE());
  // S7: a list this viewer can't open, or one on another wall, is the same page as a list with nothing on this photo.
  if (query.inList && (await openSprayList(c, player.id, query.inList, Date.now()))?.wallId !== photo.wallId) return c.json(EMPTY_PAGE());

  const w = whereOf(query, { photoId: photo.photoId, gymId: photo.gymId, viewer: player.id, staff: photo.staff });
  const filterWhere = w.and.join(' AND ');
  const filterBinds = [...w.binds];
  const pageWhere = cursor ? `${filterWhere} AND ${keysetOf(cursor, w.bind)}` : filterWhere;
  const list = db
    .prepare(`SELECT ${LIST_COLUMNS} ${FROM} WHERE ${pageWhere} ORDER BY ${ORDER[s]} LIMIT ${SPRAY_BROWSE_PAGE + 1}`)
    .bind(...w.binds);
  let rows: ListRow[];
  let total: number | null = null;
  if (cursor) {
    rows = (await list.all<ListRow>()).results;
  } else {
    const count = db.prepare(`SELECT count(*) AS n ${FROM} WHERE ${filterWhere}`).bind(...filterBinds);
    const [l, n] = await db.batch([list, count]);
    rows = (l!.results ?? []) as ListRow[];
    total = ((n!.results?.[0] ?? { n: 0 }) as { n: number }).n;
  }

  const others = [...new Set(rows.slice(0, SPRAY_BROWSE_PAGE).flatMap((r) => (r.setter_id && r.setter_id !== player.id && r.setter_gone === 0 ? [r.setter_id] : [])))];
  const seen = others.length > 0 ? await playersSeenBy(db, player.id, others) : new Map();
  const names = new Map(others.map((id) => [id, seen.get(id)?.name ?? HIDDEN_NAME]));
  return c.json(buildPage(rows, viewer, names, { s, f }, total));
});

// ---------- foot-rule presets ----------

type PresetWall = { gym_id: string; status: string; suspended_until: number | null };
/** A non-retired wall's gym (with the caller's suspension, read in the same statement), or the 404 to send. */
async function presetWall(c: C, playerId: string): Promise<PresetWall | Response> {
  const id = c.req.param('id') ?? '';
  if (!ID_SHAPE.test(id)) return fail('not_found', 404);
  const wall = await c.env.DB
    .prepare('SELECT gym_id, status, (SELECT suspended_until FROM players WHERE id = ?2) AS suspended_until FROM spray_walls WHERE id = ?1')
    .bind(id, playerId)
    .first<PresetWall>();
  return !wall || wall.status === 'retired' ? fail('not_found', 404) : wall;
}

sprayBrowseRoutes.get('/walls/:id/foot-rules', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const wall = await presetWall(c, player.id);
  if (wall instanceof Response) return wall;
  const canEdit = (await staffAt(c, wall.gym_id)) !== null;
  if (wall.status === 'draft' && !canEdit) return fail('not_found', 404);
  const { results } = await c.env.DB
    .prepare('SELECT id, label FROM spray_foot_presets WHERE gym_id = ? AND removed_at IS NULL ORDER BY created_at, rowid')
    .bind(wall.gym_id)
    .all<{ id: string; label: string }>();
  return c.json(SprayFootPresetsSchema.parse({ canEdit, presets: results }));
});

sprayBrowseRoutes.post('/walls/:id/foot-rules', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const wall = await presetWall(c, player.id);
  if (wall instanceof Response) return wall;
  const staff = await staffAt(c, wall.gym_id);
  if (!staff) return fail('not_staff', 403);
  refuseSuspended(c, wall.suspended_until);

  // Nothing has been read from the body until here.
  const bytes = await readImageBody(c, PRESET_BODY_MAX);
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes));
  } catch {
    return invalid('shape');
  }
  const body = FootPresetCreateSchema.safeParse(json);
  if (!body.success) {
    const label = typeof json === 'object' && json !== null ? (json as { label?: unknown }).label : undefined;
    return invalid(typeof label === 'string' && hasLink(label) && textProblem('footRule', label) === 'link' ? 'link' : 'shape');
  }
  const { label } = body.data;
  if (!isClean(label, 'comment')) return fail('text_not_allowed', 400);

  const id = crypto.randomUUID();
  const db = c.env.DB;
  let changes: number;
  try {
    const res = await db
      .prepare(
        `INSERT INTO spray_foot_presets (id, gym_id, label, created_by_staff, created_at)
         SELECT ?1, ?2, ?3, ?4, ?5
         WHERE (SELECT count(*) FROM spray_foot_presets WHERE gym_id = ?2 AND removed_at IS NULL) < ?6
           AND (SELECT count(*) FROM spray_foot_presets WHERE gym_id = ?2) < ?7`,
      )
      .bind(id, wall.gym_id, label, staff.staffId, Date.now(), SPRAY_FOOT_PRESETS_MAX, SPRAY_FOOT_PRESET_ROWS_MAX)
      .run();
    changes = res.meta.changes;
  } catch (e) {
    if (isUnique(e)) return fail('name_taken', 409);
    throw e;
  }
  if (changes === 0) {
    const live = await db.prepare('SELECT count(*) AS n FROM spray_foot_presets WHERE gym_id = ? AND removed_at IS NULL').bind(wall.gym_id).first<{ n: number }>();
    return (live?.n ?? 0) >= SPRAY_FOOT_PRESETS_MAX ? fail('preset_limit', 409) : fail('rate_limited', 429, { limit: 'presets' });
  }
  return c.json({ id, label }, 201);
});

sprayBrowseRoutes.delete('/foot-rules/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const id = c.req.param('id');
  if (!ID_SHAPE.test(id)) return fail('not_found', 404);
  const db = c.env.DB;
  const row = await db
    .prepare('SELECT gym_id, (SELECT suspended_until FROM players WHERE id = ?2) AS suspended_until FROM spray_foot_presets WHERE id = ?1 AND removed_at IS NULL')
    .bind(id, player.id)
    .first<{ gym_id: string; suspended_until: number | null }>();
  if (!row) return fail('not_found', 404);
  if (!(await staffAt(c, row.gym_id))) return fail('not_staff', 403);
  refuseSuspended(c, row.suspended_until);
  await db.prepare('UPDATE spray_foot_presets SET removed_at = ? WHERE id = ? AND removed_at IS NULL').bind(Date.now(), id).run();
  return c.body(null, 204);
});
