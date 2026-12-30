// S5: what spray sends add to a climber's history. A spray send is a `spray_logs` row, never an `ascents` row: it counts in sessions,
// the session page, the pyramid and bests, the weekly goal, the feed and the climber page, and nowhere in the game. Each reader below
// asks one decision of this module (`spray-history-audit.test.ts` checks it); the ones left out are named in the S5 plan's Rulings.
// A leaf module on purpose: problems.ts, browse.ts and feed/sessions.ts put its constants into their SQL at load time.
import type { ProgressRow } from '../progress';
import type { SendRow } from '../sessionGroups';
import type { TriedDay } from '../triedDays';

/** Every history reader that shows spray sends, as paths under `src/`. `spray-history-audit.test.ts` checks each imports this module. */
export const SPRAY_HISTORY_READERS: readonly string[] = [
  'routes/sessions.ts',
  'routes/progress.ts',
  'routes/sessionDetail.ts',
  'feed/sessions.ts',
  'routes/climber.ts',
  'routes/weeks.ts',
  'routes/sessionPrivacy.ts',
  'routes/firstRun.ts',
  'triedDays.ts',
  'climbDays.ts',
  'routes/streak.ts',
];

/** A live send or flash (not an attempt, not undone), over `spray_logs s`. */
export const SPRAY_SEND_LIVE = "s.voided_at IS NULL AND s.result != 'attempt'";

/** For firstRun's one statement: any live log counts as a first climb. ?1 is the player. */
export const SPRAY_ANY_LOG = 'EXISTS (SELECT 1 FROM spray_logs s WHERE s.user_id = ?1 AND s.voided_at IS NULL)';

/** The problem page still opens: not deleted, hidden, held or unpublished, wall not retired. Over `k` and `sw`. */
const PROBLEM_OPENS = `k.deleted_at IS NULL AND k.hidden_at IS NULL AND k.status = 'published' AND sw.status != 'retired'
    AND NOT EXISTS (SELECT 1 FROM moderation_holds mh WHERE mh.target_type = 'spray_problem' AND mh.target_id = k.id AND mh.resolved_at IS NULL)`;

/**
 * The column after `SPRAY_SEND_COLUMNS`: the problem's name, only while `viewer` (a SQL placeholder) could open it, so also not
 * when they blocked its setter or were blocked, or reported it. With no viewer, null.
 */
export const SPRAY_NAME_COLUMN = (viewer: string | null): string =>
  viewer === null
    ? 'NULL AS problemName'
    : `CASE WHEN ${PROBLEM_OPENS} AND sw.status = 'published'
    AND (k.setter_id IS NULL OR k.setter_id = ${viewer} OR k.setter_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ${viewer} UNION SELECT blocker_id FROM blocks WHERE blocked_id = ${viewer}))
    AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ${viewer} AND r.target_type = 'spray_problem' AND r.target_id = k.id)
    THEN k.name END AS problemName`;

/**
 * Columns shaping a spray send as a `SendRow` (problemId set), in the order of the feed's `SEND_COLUMNS` so the two can be UNION ALLed, over `s` spray_logs, `k` spray_problems, `sw` spray_walls, `g` gyms,
 * `p` players. The wall reads `Spray wall · <name>`; the grade is the problem's current setter grade; there is no hold colour.
 */
export const SPRAY_SEND_COLUMNS = `s.id AS id, s.user_id AS userId, s.wall_id AS wallId, s.at AS at, CASE WHEN s.result = 'flash' THEN 1 ELSE 0 END AS flash, 1 AS counts,
  NULL AS holdUntil, NULL AS reason, CASE WHEN k.grade IS NULL THEN 'V?' ELSE 'V' || k.grade END AS label, NULL AS color, k.grade AS grade,
  'Spray wall · ' || sw.name AS wall, g.slug AS slug, g.timezone AS tz, 0 AS xp, s.problem_id AS problemId,
  CASE WHEN ${PROBLEM_OPENS} THEN 1 ELSE 0 END AS problemAvailable`;
export const SPRAY_SEND_FROM = `FROM spray_logs s JOIN spray_problems k ON k.id = s.problem_id JOIN spray_walls sw ON sw.id = s.wall_id
  JOIN gyms g ON g.id = s.gym_id JOIN players p ON p.id = s.user_id`;

/** One player's spray sends in (since, until], with `climbId` = the problem id and the owner's note. */
export async function spraySendsOf(
  db: D1Database,
  userId: string,
  w: { since: number; until: number; gymId?: string; viewerId?: string },
): Promise<(SendRow & { climbId: string; note: string | null })[]> {
  const { results } = await db
    .prepare(
      `SELECT ${SPRAY_SEND_COLUMNS}, ${SPRAY_NAME_COLUMN(w.viewerId ? (w.gymId ? '?5' : '?4') : null)}, s.problem_id AS climbId, s.note AS note ${SPRAY_SEND_FROM}
       WHERE s.user_id = ?1 AND ${SPRAY_SEND_LIVE} AND s.at > ?2 AND s.at <= ?3 ${w.gymId ? 'AND s.gym_id = ?4' : ''}`,
    )
    .bind(userId, w.since, w.until, ...(w.gymId ? [w.gymId] : []), ...(w.viewerId ? [w.viewerId] : []))
    .all<SendRow & { climbId: string; note: string | null }>();
  return results;
}

/** The player's spray sends as `ProgressRow`s: `climbId` is `spray:` + the problem id, so one problem is one send in the pyramid. */
export async function sprayProgressRows(db: D1Database, userId: string, until: number): Promise<ProgressRow[]> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.at, s.problem_id, s.result, k.grade, g.slug, g.timezone AS tz
       FROM spray_logs s JOIN spray_problems k ON k.id = s.problem_id JOIN gyms g ON g.id = s.gym_id
       WHERE s.user_id = ?1 AND ${SPRAY_SEND_LIVE} AND s.at <= ?2 ORDER BY s.at, s.id`,
    )
    .bind(userId, until)
    .all<{ id: string; at: number; problem_id: string; result: string; grade: number | null; slug: string; tz: string }>();
  return results.map((r) => ({ id: r.id, at: r.at, climbId: `spray:${r.problem_id}`, flash: r.result === 'flash', repeat: false, grade: r.grade, slug: r.slug as ProgressRow['slug'], tz: r.tz }));
}

type TriedRow = { slug: string; tz: string; day: string; n: number; start: number; end: number; walls: string };

/** One player's attempt tries per (gym, day) from `since` (YYYY-MM-DD), shaped as `TriedDay` rows for `triedDays` to merge. */
export async function sprayTriedRows(db: D1Database, userId: string, since: string, only?: { gymId: string; day: string }): Promise<TriedDay[]> {
  const { results } = await db
    .prepare(
      `SELECT g.slug AS slug, g.timezone AS tz, s.day AS day, sum(ifnull(s.tries, 1)) AS n, min(s.at) AS start, max(s.at) AS end,
              json_group_array(DISTINCT 'Spray wall · ' || sw.name) AS walls
       FROM spray_logs s JOIN gyms g ON g.id = s.gym_id JOIN spray_walls sw ON sw.id = s.wall_id
       WHERE s.user_id = ?1 AND s.voided_at IS NULL AND s.result = 'attempt' AND s.day >= ?2 ${only ? 'AND s.gym_id = ?3 AND s.day = ?4' : ''}
       GROUP BY g.slug, g.timezone, s.day`,
    )
    .bind(userId, since, ...(only ? [only.gymId, only.day] : []))
    .all<TriedRow>();
  return results.map((r) => ({ gym: r.slug as TriedDay['gym'], tz: r.tz, day: r.day, tries: r.n, start: r.start, end: r.end, walls: JSON.parse(r.walls) as string[] }));
}

/** Whether the player has a live spray send on that gym-local day (a session day can be made private only with a send). */
export async function hasSpraySendOn(db: D1Database, userId: string, gymId: string, day: string): Promise<boolean> {
  const row = await db
    .prepare(`SELECT 1 AS x FROM spray_logs s WHERE s.user_id = ?1 AND s.gym_id = ?2 AND s.day = ?3 AND ${SPRAY_SEND_LIVE} LIMIT 1`)
    .bind(userId, gymId, day)
    .first();
  return row !== null;
}
