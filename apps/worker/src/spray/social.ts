// S5: logs, votes, likes and comments on spray problems. Game-free: no XP, territory, league or push, and nothing here touches `ascents`.
//   POST   /api/spray/problems/:id/logs       log a send, a flash or an attempt for today or an earlier day (the phone makes the client id)
//   PATCH  /api/spray/logs/:id                edit your own log     DELETE /api/spray/logs/:id   undo it (soft)
// The write gate: every S5 write is one `db.batch` whose first statement inserts a `spray_acts` row only when the player is under the
// hourly cap and the problem is still published, not hidden, not under a moderation hold and visible to them. Each later statement is
// guarded on that row, so a hide, block or hold that lands between the route's reads and its batch writes nothing, and parallel posts
// can't pass the cap. A failed gate gets one explanation read (429 for the cap, else the problem's own 404 or 409).
// Who reads what: every route needs a signed-in, profile-complete player and goes through S3's `problemFor`, so a hidden, draft, held,
// blocked or reported problem is the same 404 here as on its page. A log, its tries and its note belong to the climber; others see only
// sends and flashes in the activity list, by the rules `routes/climb.ts` uses for a climb's senders.
import {
  SPRAY_ACTIVITY_PAGE,
  SPRAY_CROWD_MIN,
  SPRAY_HISTORY_SHOWN,
  SPRAY_LIMITS,
  SPRAY_YOUR_LOGS_SHOWN,
  SprayActivityPageSchema,
  hasLink,
  SprayCommentCreateSchema,
  SprayCommentPatchSchema,
  SprayCommentSchema,
  SprayCommentsPageSchema,
  SPRAY_COMMENTS_PAGE,
  type SprayComment,
  SprayLikeAnswerSchema,
  SprayLogCreateSchema,
  SprayLogPatchSchema,
  SprayVoteAnswerSchema,
  SprayVoteSchema,
  SpraySocialSchema,
  crowdGrade,
  type SprayActKind,
  type SprayCrowd,
  type SprayLog,
} from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { refuseIfSuspended, requirePlayer } from '../auth';
import { blockedWith } from '../blocks';
import { guardCommentPost } from '../comments';
import { crewOf } from '../feed/audience';
import type { Env } from '../index';
import { HIDDEN_NAME, heldIds, inChunks, marks, playersSeenBy } from '../names';
import { backdatedAt, localDay } from '../visits';
import { readImageBody } from './body';
import { SPRAY_SEND_LIVE } from './history';
import { HOUR_MS, problemFor, problemVisibleSql } from './problems';
import { ID_SHAPE, NO_STORE, fail } from './routes';

type C = Context<{ Bindings: Env }>;
const LOG_BODY_MAX = 2048;

const begin = (c: C) => {
  // Headers first: the 401 and 403 that requirePlayer throws are built from them.
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
};
const invalid = (reason: string) => fail('invalid', 400, { reason });
const isUnique = (e: unknown) => /UNIQUE/i.test(e instanceof Error ? `${e.message} ${String((e as { cause?: unknown }).cause ?? '')}` : String(e));

/** The body as JSON, or the 400 to send. The cap and the stream are the caller's: nothing is read before who is sending is settled. */
async function readJson(c: C, max: number): Promise<unknown | Response> {
  const bytes = await readImageBody(c, max);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)) as unknown;
  } catch {
    return invalid('shape');
  }
}

type Found = Exclude<Awaited<ReturnType<typeof problemFor>>, Response>;

/**
 * The problem for a write: `problemFor` (404 for whoever can't see it), then 409 for the setter and the gym's staff who can see it but
 * can't write to it: a draft, a hidden problem, one under a moderation hold. Also reads the gym's timezone (every write needs its day).
 */
export async function problemForWrite(c: C, id: string, playerId: string): Promise<{ row: Found; staff: boolean; tz: string } | Response> {
  const row = await problemFor(c, id, playerId);
  if (row instanceof Response) return row;
  if (row.status !== 'published') return fail('not_published', 409);
  if (row.hidden_at !== null) return fail('problem_hidden', 409);
  const gym = await c.env.DB
    .prepare(`SELECT timezone, EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'spray_problem' AND h.target_id = ?1 AND h.resolved_at IS NULL) AS held FROM gyms WHERE id = ?2`)
    .bind(id, row.gym_id)
    .first<{ timezone: string; held: number }>();
  if (gym?.held === 1) return fail('problem_held', 409);
  return { row, staff: row.staff, tz: gym?.timezone ?? 'America/Chicago' };
}

/**
 * The gate: inserts one `spray_acts` row (?1 token, ?2 player, ?3 now, ?4 hour start, ?5 cap) only while the player is under the hourly
 * cap for `kind` and `extraWhere` holds (it may use ?6 and up). Later statements are guarded on `EXISTS (SELECT 1 FROM spray_acts WHERE id = ?token)`.
 */
export const actGate = (kind: SprayActKind, extraWhere: string): string =>
  `INSERT INTO spray_acts (id, user_id, kind, created_at)
   SELECT ?1, ?2, '${kind}', ?3
   WHERE (SELECT count(*) FROM spray_acts WHERE user_id = ?2 AND kind = '${kind}' AND created_at > ?4) < ?5 AND (${extraWhere})`;
export const actBinds = (token: string, userId: string, kind: SprayActKind, now: number) => [token, userId, now, now - HOUR_MS, SPRAY_LIMITS[kind]];

/** The problem as a write may see it (?2 is the player): published, not hidden, no open moderation hold, and visible to the player. */
export const writableSql = (problem: string, staff: string): string =>
  `EXISTS (SELECT 1 FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id
     WHERE k.id = ${problem} AND k.status = 'published' AND k.hidden_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM moderation_holds hold WHERE hold.target_type = 'spray_problem' AND hold.target_id = k.id AND hold.resolved_at IS NULL)
       AND ${problemVisibleSql('?2', staff)})`;

const TOKEN_LIVE = (n: number) => `EXISTS (SELECT 1 FROM spray_acts WHERE id = ?${n})`;

/** Why a gate wrote nothing: the cap (429) or the problem's own answer; null when neither holds (the caller says what else it was). */
async function explain(c: C, kind: SprayActKind, playerId: string, problemId: string | null): Promise<Response | null> {
  const n = await c.env.DB
    .prepare('SELECT count(*) AS n FROM spray_acts WHERE user_id = ?1 AND kind = ?2 AND created_at > ?3')
    .bind(playerId, kind, Date.now() - HOUR_MS)
    .first<{ n: number }>();
  if ((n?.n ?? 0) >= SPRAY_LIMITS[kind]) return fail('rate_limited', 429, { limit: kind });
  if (problemId !== null) {
    const again = await problemForWrite(c, problemId, playerId);
    if (again instanceof Response) return again;
  }
  return null;
}
const changed = () => fail('problem_changed', 409);

// ---------- logs ----------

type LogRow = { id: string; client_id: string; user_id: string; problem_id: string; result: SprayLog['result']; tries: number | null; day: string; at: number; note: string | null; voided_at: number | null; sends: number };
const LOG_FIELDS = `l.id, l.client_id, l.user_id, l.problem_id, l.result, l.tries, l.day, l.at, l.note, l.voided_at,
  (SELECT count(DISTINCT s.user_id) FROM spray_logs s WHERE s.problem_id = l.problem_id AND ${SPRAY_SEND_LIVE}) AS sends`;
const toLog = (r: Pick<LogRow, 'id' | 'client_id' | 'result' | 'tries' | 'day' | 'at' | 'note'>): SprayLog => ({ id: r.id, clientId: r.client_id, result: r.result, tries: r.tries, day: r.day, at: r.at, note: r.note });
const answer = (r: LogRow) => ({ log: toLog(r), sends: r.sends });

/** The log by its client id, with the problem's send count. */
const byClientId = (db: D1Database, clientId: string) => db.prepare(`SELECT ${LOG_FIELDS} FROM spray_logs l WHERE l.client_id = ?1`).bind(clientId);
const byId = (db: D1Database, id: string) => db.prepare(`SELECT ${LOG_FIELDS} FROM spray_logs l WHERE l.id = ?1`).bind(id);

/** The instant a log is filed at for a gym-local day: now for today, else the problem's noon for that day, or null when the day is refused. */
function atFor(day: string, tz: string, publishedAt: number | null, now: number): number | null {
  const today = localDay(now, tz);
  if (day === today) return now;
  return backdatedAt(day, tz, { set_started_at: publishedAt ?? 0, ended_at: null, removed_at: null }, today);
}

const INSERT_LOG = `WITH r AS (
    SELECT CASE WHEN ?8 = 'flash' AND EXISTS (SELECT 1 FROM spray_logs e WHERE e.user_id = ?4 AND e.problem_id = ?5 AND e.voided_at IS NULL AND (e.at <= ?11 OR e.result = 'flash'))
                THEN 'send' ELSE ?8 END AS result)
  INSERT INTO spray_logs (id, client_id, user_id, problem_id, wall_id, gym_id, result, tries, day, at, logged_at, note, updated_at)
  SELECT ?2, ?3, ?4, ?5, ?6, ?7, r.result, CASE r.result WHEN 'flash' THEN 1 WHEN 'attempt' THEN ifnull(?9, 1) ELSE ?9 END, ?10, ?11, ?12, ?13, ?12
  FROM r WHERE ${TOKEN_LIVE(1)}`;
const TOUCH_PROBLEM = `UPDATE spray_problems SET activity_at = max(ifnull(activity_at, 0), ?2) WHERE id = ?3 AND ${TOKEN_LIVE(1)}`;

export const spraySocialRoutes = new Hono<{ Bindings: Env }>();

spraySocialRoutes.post('/problems/:id/logs', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  const raw = await readJson(c, LOG_BODY_MAX);
  if (raw instanceof Response) return raw;
  const parsed = SprayLogCreateSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const body = parsed.data;
  const db = c.env.DB;
  const id = c.req.param('id');

  // A replay by the same player answers with what was stored, whatever the problem is now.
  const replayed = await byClientId(db, body.clientId).first<LogRow>();
  if (replayed) {
    if (replayed.user_id !== player.id || replayed.problem_id !== id) return fail('duplicate_client_id', 409);
    return replayed.voided_at !== null ? c.json({ voided: true }) : c.json(answer(replayed));
  }

  const found = await problemForWrite(c, id, player.id);
  if (found instanceof Response) return found;
  const { row, staff, tz } = found;
  const now = Date.now();
  const day = body.day ?? localDay(now, tz);
  const at = atFor(day, tz, row.published_at, now);
  if (at === null) return invalid('bad_day');

  const token = crypto.randomUUID();
  const logId = crypto.randomUUID();
  let results: D1Result[];
  try {
    results = await db.batch([
      db.prepare(actGate('log', writableSql('?6', '?7'))).bind(...actBinds(token, player.id, 'log', now), id, staff ? 1 : 0),
      db.prepare(INSERT_LOG).bind(token, logId, body.clientId, player.id, id, row.wall_id, row.gym_id, body.result, body.tries ?? null, day, at, now, body.note ?? null),
      db.prepare(TOUCH_PROBLEM).bind(token, now, id),
      byId(db, logId),
    ]);
  } catch (e) {
    if (!isUnique(e)) throw e;
    // A parallel post with the same client id got there first (the batch rolled back, act row and all).
    const won = await byClientId(db, body.clientId).first<LogRow>();
    if (!won || won.user_id !== player.id || won.problem_id !== id) return fail('duplicate_client_id', 409);
    return won.voided_at !== null ? c.json({ voided: true }) : c.json(answer(won));
  }
  if (results[0]!.meta.changes === 0) return (await explain(c, 'log', player.id, id)) ?? changed();
  const made = results[3]!.results?.[0] as LogRow | undefined;
  return made ? c.json(answer(made), 201) : changed();
});

// ---------- edit and undo ----------

type OwnLog = { id: string; problem_id: string; result: SprayLog['result']; tries: number | null; day: string; at: number; note: string | null; published_at: number | null; tz: string };
const ownLog = (db: D1Database, id: string, userId: string) =>
  db
    .prepare(
      `SELECT l.id, l.problem_id, l.result, l.tries, l.day, l.at, l.note, k.published_at, g.timezone AS tz
       FROM spray_logs l JOIN spray_problems k ON k.id = l.problem_id JOIN gyms g ON g.id = l.gym_id
       WHERE l.id = ?1 AND l.user_id = ?2 AND l.voided_at IS NULL`,
    )
    .bind(id, userId)
    .first<OwnLog>();
/** The gate's target for an edit or an undo (?6 the log): it is the player's own and still live. */
const OWN_LIVE = 'EXISTS (SELECT 1 FROM spray_logs WHERE id = ?6 AND user_id = ?2 AND voided_at IS NULL)';
const noLog = () => fail('no_log', 404);

const UPDATE_LOG = `WITH r AS (
    SELECT CASE WHEN ?3 = 'flash' AND EXISTS (SELECT 1 FROM spray_logs e WHERE e.user_id = ?4 AND e.problem_id = ?5 AND e.id != ?2 AND e.voided_at IS NULL AND (e.at <= ?7 OR e.result = 'flash'))
                THEN 'send' ELSE ?3 END AS result)
  UPDATE spray_logs SET result = (SELECT result FROM r),
    tries = CASE (SELECT result FROM r) WHEN 'flash' THEN 1 WHEN 'attempt' THEN ifnull(?6, 1) ELSE ?6 END,
    day = ?8, at = ?7, note = ?9, updated_at = ?10
  WHERE id = ?2 AND user_id = ?4 AND voided_at IS NULL AND ${TOKEN_LIVE(1)}`;

spraySocialRoutes.patch('/logs/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  const id = c.req.param('id');
  if (!ID_SHAPE.test(id)) return noLog();
  const raw = await readJson(c, LOG_BODY_MAX);
  if (raw instanceof Response) return raw;
  const parsed = SprayLogPatchSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const b = parsed.data;
  const db = c.env.DB;
  const own = await ownLog(db, id, player.id);
  if (!own) return noLog();
  // An edit can turn an attempt into a send, so the problem must still be open to writes (undo, below, is always allowed).
  const found = await problemForWrite(c, own.problem_id, player.id);
  if (found instanceof Response) return found;

  const now = Date.now();
  const day = b.day ?? own.day;
  const at = day === own.day ? own.at : atFor(day, own.tz, own.published_at, now);
  if (at === null) return invalid('bad_day');
  const note = b.note === undefined ? own.note : b.note === '' ? null : b.note;
  const tries = b.tries === undefined ? own.tries : b.tries;
  const token = crypto.randomUUID();
  const results = await db.batch([
    db.prepare(actGate('log_edit', `${OWN_LIVE} AND ${writableSql('?7', '?8')}`)).bind(...actBinds(token, player.id, 'log_edit', now), id, own.problem_id, found.staff ? 1 : 0),
    db.prepare(UPDATE_LOG).bind(token, id, b.result ?? own.result, player.id, own.problem_id, tries, at, day, note, now),
    byId(db, id),
  ]);
  if (results[0]!.meta.changes === 0) return (await ownLog(db, id, player.id)) ? ((await explain(c, 'log_edit', player.id, own.problem_id)) ?? changed()) : noLog();
  const made = results[2]!.results?.[0] as LogRow | undefined;
  return made ? c.json(answer(made)) : noLog();
});

spraySocialRoutes.delete('/logs/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  // No suspension check: a suspended player may still take back their own log.
  const id = c.req.param('id');
  if (!ID_SHAPE.test(id)) return noLog();
  const db = c.env.DB;
  const row = await db.prepare('SELECT user_id, voided_at FROM spray_logs WHERE id = ?').bind(id).first<{ user_id: string; voided_at: number | null }>();
  if (!row || row.user_id !== player.id) return noLog();
  if (row.voided_at !== null) return c.body(null, 204);
  const token = crypto.randomUUID();
  const now = Date.now();
  const [gate] = await db.batch([
    db.prepare(actGate('log_edit', OWN_LIVE)).bind(...actBinds(token, player.id, 'log_edit', now), id),
    db.prepare(`UPDATE spray_logs SET voided_at = ?2, note = NULL, updated_at = ?2 WHERE id = ?3 AND user_id = ?4 AND voided_at IS NULL AND ${TOKEN_LIVE(1)}`).bind(token, now, id, player.id),
  ]);
  if (gate!.meta.changes === 0) {
    const live = await db.prepare('SELECT 1 AS x FROM spray_logs WHERE id = ? AND voided_at IS NULL').bind(id).first();
    return live ? ((await explain(c, 'log_edit', player.id, null)) ?? changed()) : c.body(null, 204);
  }
  return c.body(null, 204);
});

// ---------- one problem's social block ----------

/** The comments a viewer may see on a problem (?1 problem, ?2 viewer): blocks both ways, gone authors, holds and the viewer's own reports are out here, so pages stay full. */
export const COMMENTS_VISIBLE = `FROM spray_comments sc JOIN players cp ON cp.id = sc.author_id
  WHERE sc.problem_id = ?1 AND sc.deleted_at IS NULL AND cp.deleted_at IS NULL AND cp.is_character = 0
    AND sc.author_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?2 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?2)
    AND (sc.author_id = ?2 OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'spray_comment' AND h.target_id = sc.id AND h.resolved_at IS NULL))
    AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ?2 AND r.target_type = 'spray_comment' AND r.target_id = sc.id)`;

const LIVE_SEND_BY = (user: string) => `EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = ?1 AND s.user_id = ${user} AND ${SPRAY_SEND_LIVE})`;
/** The live votes on a problem (?1 problem, ?2 viewer): a vote counts while its player has a live send and an account. */
const LIVE_VOTES = (db: D1Database, problemId: string, viewerId: string) =>
  db
    .prepare(
      `SELECT v.grade, v.user_id = ?2 AS mine FROM spray_votes v
       WHERE v.problem_id = ?1 AND ${LIVE_SEND_BY('v.user_id')} AND EXISTS (SELECT 1 FROM players pl WHERE pl.id = v.user_id AND pl.deleted_at IS NULL)`,
    )
    .bind(problemId, viewerId);

type VoteRow = { grade: number; mine: number };
/**
 * The crowd as one viewer sees it. The grade needs `SPRAY_CROWD_MIN` votes other than the viewer's own and is their lower median, so
 * a voter can't change their vote to read the others' back out of the answer (K7's rule). The spread shows only to a voter, with the
 * same count of other voters; `votes` is every live vote.
 */
function crowdOf(rows: VoteRow[]): { crowd: SprayCrowd; mine: number | null } {
  const mine = rows.find((r) => r.mine === 1)?.grade ?? null;
  const others = rows.filter((r) => r.mine !== 1).map((r) => r.grade);
  const tally = new Map<number, number>();
  for (const r of rows) tally.set(r.grade, (tally.get(r.grade) ?? 0) + 1);
  const spread = mine !== null && others.length >= SPRAY_CROWD_MIN ? [...tally].sort((a, b) => a[0] - b[0]).map(([grade, n]) => ({ grade, n })) : null;
  return { crowd: { grade: crowdGrade(others), votes: rows.length, spread }, mine };
}

spraySocialRoutes.get('/problems/:id/social', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const row = await problemFor(c, c.req.param('id'), player.id);
  if (row instanceof Response) return row;
  const db = c.env.DB;
  const id = row.id;
  const [counts, mine, votes, history] = await db.batch([
    db
      .prepare(
        `SELECT (SELECT count(DISTINCT s.user_id) FROM spray_logs s WHERE s.problem_id = ?1 AND ${SPRAY_SEND_LIVE}) AS sends,
                (SELECT count(*) FROM spray_likes WHERE problem_id = ?1) AS likes,
                EXISTS (SELECT 1 FROM spray_likes WHERE problem_id = ?1 AND user_id = ?2) AS liked,
                ${LIVE_SEND_BY('?2')} AS sent,
                EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = ?1 AND s.user_id = ?2 AND s.result = 'flash' AND ${SPRAY_SEND_LIVE}) AS flashed,
                (SELECT count(*) ${COMMENTS_VISIBLE}) AS comments`,
      )
      .bind(id, player.id),
    db
      .prepare(
        `SELECT id, client_id, result, tries, day, at, note FROM spray_logs WHERE problem_id = ?1 AND user_id = ?2 AND voided_at IS NULL
         ORDER BY at DESC, id DESC LIMIT ${SPRAY_YOUR_LOGS_SHOWN}`,
      )
      .bind(id, player.id),
    LIVE_VOTES(db, id, player.id),
    db.prepare(`SELECT grade, at FROM spray_grade_history WHERE problem_id = ?1 ORDER BY at DESC LIMIT ${SPRAY_HISTORY_SHOWN}`).bind(id),
  ]);
  const n = counts!.results[0] as { sends: number; likes: number; liked: number; sent: number; flashed: number; comments: number };
  const { crowd, mine: vote } = crowdOf(votes!.results as VoteRow[]);
  return c.json(
    SpraySocialSchema.parse({
      you: {
        logs: (mine!.results as Pick<LogRow, 'id' | 'client_id' | 'result' | 'tries' | 'day' | 'at' | 'note'>[]).map(toLog),
        sent: n.sent === 1,
        flashed: n.flashed === 1,
        liked: n.liked === 1,
        vote,
        canVote: n.sent === 1 && row.setter_id !== player.id,
      },
      sends: n.sends,
      likes: n.likes,
      comments: n.comments,
      crowd,
      history: history!.results,
    }),
  );
});

// ---------- likes ----------

const LIKE_STATE = (db: D1Database, problemId: string, userId: string) =>
  db
    .prepare(`SELECT EXISTS (SELECT 1 FROM spray_likes WHERE problem_id = ?1 AND user_id = ?2) AS liked, (SELECT count(*) FROM spray_likes WHERE problem_id = ?1) AS likes`)
    .bind(problemId, userId);
const likeAnswer = (r: { liked: number; likes: number }) => SprayLikeAnswerSchema.parse({ liked: r.liked === 1, likes: r.likes });

/** Like or unlike. A call that changes nothing writes nothing and answers the state; a call that changes a row is counted, so toggling can't dodge the cap. */
async function setLike(c: C, want: boolean) {
  begin(c);
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  const found = await problemForWrite(c, c.req.param('id') ?? '', player.id);
  if (found instanceof Response) return found;
  const { row, staff } = found;
  const db = c.env.DB;
  const before = await LIKE_STATE(db, row.id, player.id).first<{ liked: number; likes: number }>();
  if (before && (before.liked === 1) === want) return c.json(likeAnswer(before));
  const token = crypto.randomUUID();
  const now = Date.now();
  const target = `EXISTS (SELECT 1 FROM spray_likes WHERE user_id = ?2 AND problem_id = ?6)`;
  const results = await db.batch([
    db.prepare(actGate('like', `${writableSql('?6', '?7')} AND ${want ? 'NOT ' : ''}${target}`)).bind(...actBinds(token, player.id, 'like', now), row.id, staff ? 1 : 0),
    want
      ? db.prepare(`INSERT OR IGNORE INTO spray_likes (user_id, problem_id, created_at) SELECT ?2, ?3, ?4 WHERE ${TOKEN_LIVE(1)}`).bind(token, player.id, row.id, now)
      : db.prepare(`DELETE FROM spray_likes WHERE user_id = ?2 AND problem_id = ?3 AND ${TOKEN_LIVE(1)}`).bind(token, player.id, row.id),
    LIKE_STATE(db, row.id, player.id),
  ]);
  if (results[0]!.meta.changes === 0) {
    const why = await explain(c, 'like', player.id, row.id);
    if (why) return why;
    // A parallel call already made the change: the state is what was asked for.
    const now2 = await LIKE_STATE(db, row.id, player.id).first<{ liked: number; likes: number }>();
    return now2 ? c.json(likeAnswer(now2)) : changed();
  }
  return c.json(likeAnswer(results[2]!.results[0] as { liked: number; likes: number }));
}
spraySocialRoutes.put('/problems/:id/like', (c) => setLike(c, true));
spraySocialRoutes.delete('/problems/:id/like', (c) => setLike(c, false));

// ---------- votes ----------

const VOTE_STATE = (db: D1Database, problemId: string, userId: string) =>
  db
    .prepare(`SELECT (SELECT grade FROM spray_votes WHERE problem_id = ?1 AND user_id = ?2) AS vote, ${LIVE_SEND_BY('?2')} AS sent`)
    .bind(problemId, userId);

spraySocialRoutes.put('/problems/:id/vote', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  const raw = await readJson(c, LOG_BODY_MAX);
  if (raw instanceof Response) return raw;
  const parsed = SprayVoteSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const { grade } = parsed.data;
  const found = await problemForWrite(c, c.req.param('id') ?? '', player.id);
  if (found instanceof Response) return found;
  const { row, staff } = found;
  // The setter's grade is theirs to give: only the others who sent it say how it felt.
  if (row.setter_id === player.id) return fail('own_problem', 403);
  const db = c.env.DB;
  const before = await VOTE_STATE(db, row.id, player.id).first<{ vote: number | null; sent: number }>();
  if (grade !== null && before?.sent !== 1) return fail('no_send', 403);
  const respond = async () => {
    const { crowd, mine } = crowdOf((await LIVE_VOTES(db, row.id, player.id).all<VoteRow>()).results);
    return c.json(SprayVoteAnswerSchema.parse({ vote: mine, crowd }));
  };
  // Nothing to change, nothing to count.
  if ((before?.vote ?? null) === grade) return respond();

  const token = crypto.randomUUID();
  const now = Date.now();
  const target = `${writableSql('?6', '?7')} AND NOT EXISTS (SELECT 1 FROM spray_problems WHERE id = ?6 AND setter_id = ?2)
    AND (?8 IS NULL OR EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = ?6 AND s.user_id = ?2 AND ${SPRAY_SEND_LIVE}))`;
  const [gate] = await db.batch([
    db.prepare(actGate('vote', target)).bind(...actBinds(token, player.id, 'vote', now), row.id, staff ? 1 : 0, grade),
    grade === null
      ? db.prepare(`DELETE FROM spray_votes WHERE user_id = ?2 AND problem_id = ?3 AND ${TOKEN_LIVE(1)}`).bind(token, player.id, row.id)
      : db
          .prepare(
            `INSERT INTO spray_votes (user_id, problem_id, grade, created_at, updated_at) SELECT ?2, ?3, ?4, ?5, ?5 WHERE ${TOKEN_LIVE(1)}
             ON CONFLICT (user_id, problem_id) DO UPDATE SET grade = excluded.grade, updated_at = excluded.updated_at`,
          )
          .bind(token, player.id, row.id, grade, now),
  ]);
  if (gate!.meta.changes === 0) {
    const why = await explain(c, 'vote', player.id, row.id);
    if (why) return why;
    const again = await VOTE_STATE(db, row.id, player.id).first<{ sent: number }>();
    return grade !== null && again?.sent !== 1 ? fail('no_send', 403) : changed();
  }
  return respond();
});

// ---------- activity ----------

const CursorSchema = z.strictObject({ v: z.literal(1), at: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER), id: z.string().regex(ID_SHAPE) });
const encodeCursor = (at: number, id: string) => btoa(JSON.stringify({ v: 1, at, id })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function decodeCursor(text: string): { at: number; id: string } | null {
  if (text.length > 400) return null;
  try {
    const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
    const r = CursorSchema.safeParse(JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))));
    return r.success ? { at: r.data.at, id: r.data.id } : null;
  } catch {
    return null;
  }
}

type ActRow = { id: string; user_id: string; result: 'flash' | 'send'; tries: number | null; day: string; at: number; show_name: number };
/** Rows read per round, and rounds: filtering happens before the page is cut, so a page of 20 can take up to 3 reads. */
const ACTIVITY_READS = 3;

spraySocialRoutes.get('/problems/:id/activity', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const row = await problemFor(c, c.req.param('id'), player.id);
  if (row instanceof Response) return row;
  const text = c.req.query('cursor');
  const cursor = text === undefined ? null : decodeCursor(text);
  if (text !== undefined && cursor === null) return invalid('cursor');

  const db = c.env.DB;
  const [blocked, crew, first] = await Promise.all([
    blockedWith(db, player.id),
    crewOf(db, player.id),
    db.prepare(`SELECT s.id FROM spray_logs s WHERE s.problem_id = ?1 AND ${SPRAY_SEND_LIVE} ORDER BY s.at ASC, s.id ASC LIMIT 1`).bind(row.id).first<{ id: string }>(),
  ]);
  const held = new Set<string>();
  const privateDays = new Set<string>();
  const seenIds = new Set<string>();
  const kept: ActRow[] = [];
  let after = cursor;
  let exhausted = false;
  for (let reads = 0; reads < ACTIVITY_READS && kept.length <= SPRAY_ACTIVITY_PAGE && !exhausted; reads++) {
    const { results } = await db
      .prepare(
        `SELECT s.id, s.user_id, s.result, s.tries, s.day, s.at, p.show_name FROM spray_logs s JOIN players p ON p.id = s.user_id
         WHERE s.problem_id = ?1 AND ${SPRAY_SEND_LIVE} AND p.deleted_at IS NULL AND p.is_character = 0
           ${after ? 'AND (s.at < ?2 OR (s.at = ?2 AND s.id < ?3))' : ''}
         ORDER BY s.at DESC, s.id DESC LIMIT ${SPRAY_ACTIVITY_PAGE + 1}`,
      )
      .bind(row.id, ...(after ? [after.at, after.id] : []))
      .all<ActRow>();
    exhausted = results.length <= SPRAY_ACTIVITY_PAGE;
    const fresh = [...new Set(results.map((r) => r.user_id))].filter((u) => !seenIds.has(u) && u !== player.id && !blocked.has(u));
    fresh.forEach((u) => seenIds.add(u));
    if (fresh.length > 0) {
      const [h, priv] = await Promise.all([
        heldIds(db, 'player', fresh),
        inChunks(fresh, async (chunk) => {
          const r = await db
            .prepare(`SELECT user_id, day FROM session_privacy WHERE private = 1 AND gym_slug = ? AND user_id IN (${marks(chunk.length)})`)
            .bind(row.gym_slug, ...chunk)
            .all<{ user_id: string; day: string }>();
          return r.results;
        }),
      ]);
      h.forEach((u) => held.add(u));
      priv.forEach((p) => privateDays.add(`${p.user_id}|${p.day}`));
    }
    for (const r of results) {
      const self = r.user_id === player.id;
      if (!self && (blocked.has(r.user_id) || privateDays.has(`${r.user_id}|${r.day}`))) continue;
      if (!self && (r.show_name === 0 || held.has(r.user_id)) && !crew.has(r.user_id)) continue;
      kept.push(r);
    }
    const last = results.at(-1);
    after = last ? { at: last.at, id: last.id } : after;
  }
  const page = kept.slice(0, SPRAY_ACTIVITY_PAGE);
  // More to read: rows kept past the page, or a read cap hit before the end.
  const more = kept.length > SPRAY_ACTIVITY_PAGE || !exhausted;
  const cut = kept.length > SPRAY_ACTIVITY_PAGE ? page.at(-1) : after;
  const names = page.length > 0 ? await playersSeenBy(db, player.id, [...new Set(page.map((r) => r.user_id))]) : new Map();
  return c.json(
    SprayActivityPageSchema.parse({
      items: page.map((r) => {
        const own = r.user_id === player.id;
        const name = own ? player.displayName : (names.get(r.user_id)?.name ?? HIDDEN_NAME);
        return {
          id: r.id,
          person: name === HIDDEN_NAME && !own ? { userId: null, name } : { userId: r.user_id, name },
          result: r.result,
          tries: r.tries,
          day: r.day,
          first: r.id === first?.id,
        };
      }),
      nextCursor: more && cut ? encodeCursor(cut.at, cut.id) : null,
    }),
  );
});

// ---------- comments ----------

type CommentRow = { id: string; problem_id: string; author_id: string; body: string; created_at: number; edited_at: number | null; deleted_at: number | null };
const COMMENT_FIELDS = 'sc.id, sc.problem_id, sc.author_id, sc.body, sc.created_at, sc.edited_at, sc.deleted_at';
const commentById = (db: D1Database, id: string) => db.prepare(`SELECT ${COMMENT_FIELDS} FROM spray_comments sc WHERE sc.id = ?1`).bind(id);
const toComment = (r: CommentRow, viewerId: string, name: string): SprayComment => ({
  id: r.id,
  author: name === HIDDEN_NAME && r.author_id !== viewerId ? { userId: null, name } : { userId: r.author_id, name },
  body: r.body,
  at: r.created_at,
  editedAt: r.edited_at,
  own: r.author_id === viewerId,
});
const COMMENT_BODY_MAX = 4096;

/** "<created_at>:<id>", or null when it is not that. */
function commentCursor(raw: string): { at: number; id: string } | null {
  const m = /^(\d{1,16}):([0-9a-f-]{36})$/.exec(raw);
  return m ? { at: Number(m[1]), id: m[2]! } : null;
}

/** The text rules both writes share: suspension, the word filter, then no links. Null when the text may be written. */
async function refuseText(c: C, playerId: string, text: string): Promise<Response | null> {
  const refused = await guardCommentPost(c, playerId, text);
  if (refused) return refused;
  return hasLink(text) ? invalid('link') : null;
}

spraySocialRoutes.get('/problems/:id/comments', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const row = await problemFor(c, c.req.param('id'), player.id);
  if (row instanceof Response) return row;
  const raw = c.req.query('cursor');
  const cursor = raw === undefined ? null : commentCursor(raw);
  if (raw !== undefined && !cursor) return invalid('cursor');
  const db = c.env.DB;
  const [list, total] = await db.batch([
    db
      .prepare(
        `SELECT ${COMMENT_FIELDS} ${COMMENTS_VISIBLE} ${cursor ? 'AND (sc.created_at < ?3 OR (sc.created_at = ?3 AND sc.id < ?4))' : ''}
         ORDER BY sc.created_at DESC, sc.id DESC LIMIT ${SPRAY_COMMENTS_PAGE + 1}`,
      )
      .bind(row.id, player.id, ...(cursor ? [cursor.at, cursor.id] : [])),
    db.prepare(`SELECT count(*) AS n ${COMMENTS_VISIBLE}`).bind(row.id, player.id),
  ]);
  const all = list!.results as CommentRow[];
  const more = all.length > SPRAY_COMMENTS_PAGE;
  const rows = more ? all.slice(0, SPRAY_COMMENTS_PAGE) : all;
  const names = rows.length > 0 ? await playersSeenBy(db, player.id, [...new Set(rows.map((r) => r.author_id))]) : new Map();
  const last = rows.at(-1);
  return c.json(
    SprayCommentsPageSchema.parse({
      items: rows.map((r) => toComment(r, player.id, r.author_id === player.id ? player.displayName : (names.get(r.author_id)?.name ?? HIDDEN_NAME))),
      total: (total!.results[0] as { n: number }).n,
      nextCursor: more && last ? `${last.created_at}:${last.id}` : null,
    }),
  );
});

spraySocialRoutes.post('/problems/:id/comments', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const raw = await readJson(c, COMMENT_BODY_MAX);
  if (raw instanceof Response) return raw;
  const parsed = SprayCommentCreateSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const { id: cid, body } = parsed.data;
  const refused = await refuseText(c, player.id, body);
  if (refused) return refused;
  const db = c.env.DB;
  const problemId = c.req.param('id');

  const replayOf = (r: CommentRow) =>
    r.author_id === player.id && r.problem_id === problemId && r.body === body && r.deleted_at === null ? c.json(toComment(r, player.id, player.displayName)) : fail('duplicate_id', 409);
  const existing = await commentById(db, cid).first<CommentRow>();
  if (existing) return replayOf(existing);

  const found = await problemForWrite(c, problemId, player.id);
  if (found instanceof Response) return found;
  const { row, staff } = found;
  const token = crypto.randomUUID();
  const now = Date.now();
  let results: D1Result[];
  try {
    results = await db.batch([
      db.prepare(actGate('comment', writableSql('?6', '?7'))).bind(...actBinds(token, player.id, 'comment', now), row.id, staff ? 1 : 0),
      db.prepare(`INSERT INTO spray_comments (id, problem_id, author_id, body, created_at) SELECT ?2, ?3, ?4, ?5, ?6 WHERE ${TOKEN_LIVE(1)}`).bind(token, cid, row.id, player.id, body, now),
      db.prepare(TOUCH_PROBLEM).bind(token, now, row.id),
      commentById(db, cid),
    ]);
  } catch (e) {
    if (!isUnique(e)) throw e;
    const won = await commentById(db, cid).first<CommentRow>();
    return won ? replayOf(won) : changed();
  }
  if (results[0]!.meta.changes === 0) return (await explain(c, 'comment', player.id, row.id)) ?? changed();
  const made = results[3]!.results?.[0] as CommentRow | undefined;
  return made ? c.json(toComment(made, player.id, player.displayName), 201) : changed();
});

/** The player's own live comment, or null. */
const ownComment = (db: D1Database, id: string, userId: string) =>
  db.prepare(`SELECT ${COMMENT_FIELDS} FROM spray_comments sc WHERE sc.id = ?1 AND sc.author_id = ?2 AND sc.deleted_at IS NULL`).bind(id, userId).first<CommentRow>();
const OWN_COMMENT_LIVE = 'EXISTS (SELECT 1 FROM spray_comments WHERE id = ?8 AND author_id = ?2 AND deleted_at IS NULL)';
const noComment = () => fail('not_found', 404);

spraySocialRoutes.patch('/comments/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const id = c.req.param('id');
  const raw = await readJson(c, COMMENT_BODY_MAX);
  if (raw instanceof Response) return raw;
  const parsed = SprayCommentPatchSchema.safeParse(raw);
  if (!parsed.success) return invalid('shape');
  const refused = await refuseText(c, player.id, parsed.data.body);
  if (refused) return refused;
  if (!ID_SHAPE.test(id)) return noComment();
  const db = c.env.DB;
  const own = await ownComment(db, id, player.id);
  if (!own) return noComment();
  const found = await problemForWrite(c, own.problem_id, player.id);
  if (found instanceof Response) return found;
  const { row, staff } = found;
  const token = crypto.randomUUID();
  const now = Date.now();
  const results = await db.batch([
    db.prepare(actGate('comment_edit', `${writableSql('?6', '?7')} AND ${OWN_COMMENT_LIVE}`)).bind(...actBinds(token, player.id, 'comment_edit', now), row.id, staff ? 1 : 0, id),
    db.prepare(`UPDATE spray_comments SET body = ?2, edited_at = ?3 WHERE id = ?4 AND author_id = ?5 AND deleted_at IS NULL AND ${TOKEN_LIVE(1)}`).bind(token, parsed.data.body, now, id, player.id),
    commentById(db, id),
  ]);
  if (results[0]!.meta.changes === 0) return (await ownComment(db, id, player.id)) ? ((await explain(c, 'comment_edit', player.id, row.id)) ?? changed()) : noComment();
  const made = results[2]!.results?.[0] as CommentRow | undefined;
  return made ? c.json(toComment(made, player.id, player.displayName)) : noComment();
});

spraySocialRoutes.delete('/comments/:id', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  // No suspension check: a suspended player may still take their own comment down.
  const id = c.req.param('id');
  if (!ID_SHAPE.test(id)) return noComment();
  const db = c.env.DB;
  const row = await commentById(db, id).first<CommentRow>();
  if (!row || row.author_id !== player.id) return noComment();
  if (row.deleted_at !== null) return c.body(null, 204);
  const token = crypto.randomUUID();
  const now = Date.now();
  const [gate] = await db.batch([
    db.prepare(actGate('comment_edit', OWN_COMMENT_LIVE.replace('?8', '?6'))).bind(...actBinds(token, player.id, 'comment_edit', now), id),
    db.prepare(`UPDATE spray_comments SET deleted_at = ?2, body = '' WHERE id = ?3 AND author_id = ?4 AND deleted_at IS NULL AND ${TOKEN_LIVE(1)}`).bind(token, now, id, player.id),
  ]);
  if (gate!.meta.changes === 0) {
    const live = await ownComment(db, id, player.id);
    return live ? ((await explain(c, 'comment_edit', player.id, null)) ?? changed()) : c.body(null, 204);
  }
  return c.body(null, 204);
});
