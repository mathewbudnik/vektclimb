// GET /api/me/export: everything VEKT stores about the signed-in player, as a JSON download.
// Own rows only. No other player's id or name, no email, no session tokens.
import { gymInfo, holdName, isGymSlug, pieceName, toCsv } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { pushPrefsOf } from './push';
import { sentOnTry } from '../projects';
import { localDay } from '../visits';
import { NOT_VOID, REPEAT_LIVE } from '../voids';

export const exportRoutes = new Hono<{ Bindings: Env }>();

exportRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  const db = c.env.DB;
  const now = Date.now();
  if (!(await takeExport(db, player.id, now))) return c.json({ error: 'rate_limited' }, 429); // shares the CSV's hourly ten
  const q = (sql: string) => db.prepare(sql).bind(player.id).all();
  // Walls read as climbers name them; the gym id was only selected to do that.
  const named = (rows: unknown[]) =>
    (rows as { wall: string; gymId: string }[]).map(({ gymId, ...r }) => ({ ...r, wall: isGymSlug(gymId) ? pieceName(gymId, r.wall) : r.wall }));
  // A session id `{user}:{gym}:{day}` and a milestone id `{user}:{kind}:{value}` name the poster: only the last two parts are kept.
  const withoutPoster = (rows: unknown[]) =>
    (rows as { targetType: string; targetId: string }[]).map((r) =>
      r.targetType === 'session' || r.targetType === 'milestone' ? { ...r, targetId: r.targetId.split(':').slice(-2).join(':') } : r,
    );

  const [me, ascents, xp, scouts, reactions, league, banners, visits, tags, ratings, tries, projects, follows, sessionPrivacy, comments, pushDevices, betaClips, weeklyGoals, climbComments, lists, listItems, gymPosts, gymFollows, missingClimbReports, importedSends, logbookImports, sprayProblems, sprayProblemHolds, sprayLogs, sprayLikes, sprayVotes, sprayComments, sprayLists, spraySaves, streakPauses] = await Promise.all([
    db
      .prepare('SELECT display_name, birth_year, private_account, created_at, terms_version, terms_accepted_at, height_cm, reach_cm, invited_at, checklist_hidden_at FROM players WHERE id = ?')
      .bind(player.id)
      .first<{ display_name: string; birth_year: number | null; private_account: number; created_at: number; terms_version: string | null; terms_accepted_at: number | null; height_cm: number | null; reach_cm: number | null; invited_at: number | null; checklist_hidden_at: number | null }>(),
    q(`SELECT a.id, a.climb_id AS climbId, a.logged_at AS loggedAt, a.effective_at AS effectiveAt, a.source, a.is_flash AS isFlash,
              a.is_repeat AS isRepeat, a.tier_at_send AS tierAtSend, a.geo_status AS geoStatus, a.geo_json AS geoJson,
              a.hold_until AS holdUntil, a.counts_for_territory AS countsForTerritory, a.reason, a.note,
              c.grade_label AS gradeLabel, c.hold_color AS holdColor, w.name AS wall, w.gym_id AS gymId
       FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id
       WHERE a.user_id = ? AND ${NOT_VOID} ORDER BY a.logged_at, a.id`),
    q('SELECT id, gym_id AS gymId, xp, kind, ref_id AS refId, created_at AS createdAt FROM xp_ledger WHERE user_id = ? ORDER BY created_at, id'),
    q(`SELECT s.id, s.climb_id AS climbId, s.ascent_id AS ascentId, s.grade_offset AS gradeOffset, s.styles_json AS stylesJson, s."at" AS at,
              c.grade_label AS gradeLabel, c.hold_color AS holdColor, w.name AS wall, w.gym_id AS gymId
       FROM climb_scouts s JOIN climbs c ON c.id = s.climb_id JOIN sets st ON st.id = c.set_id JOIN walls w ON w.id = st.wall_id
       WHERE s.user_id = ? ORDER BY s."at", s.id`),
    q('SELECT id, target_type AS targetType, target_id AS targetId, kind, created_at AS createdAt FROM reactions WHERE user_id = ? ORDER BY created_at, id'),
    q('SELECT gym_id AS gymId, week_start AS weekStart, floor, group_no AS groupNo, result, final_rank AS finalRank, final_veks AS finalVeks FROM league_members WHERE user_id = ? ORDER BY week_start'),
    q(`SELECT b.id, b.set_id AS setId, b.tier, b.is_champion AS isChampion, b.created_at AS createdAt, w.name AS wall, w.gym_id AS gymId
       FROM banners b JOIN sets s ON s.id = b.set_id JOIN walls w ON w.id = s.wall_id
       WHERE b.user_id = ? ORDER BY b.created_at, b.id`),
    q('SELECT gym_id AS gym, local_day AS localDay, first_seen AS firstSeen, last_seen AS lastSeen FROM visits WHERE user_id = ? ORDER BY local_day, gym_id'),
    q('SELECT climb_id AS climbId, terrain, hold, movement, "at" AS at FROM climb_tags WHERE user_id = ? ORDER BY "at", climb_id'),
    q('SELECT climb_id AS climbId, stars, grade_vote AS gradeVote, created_at AS createdAt, updated_at AS updatedAt FROM climb_ratings WHERE user_id = ? ORDER BY updated_at, climb_id'),
    q('SELECT climb_id AS climbId, gym_id AS gymId, day, tries, updated_at AS updatedAt FROM climb_tries WHERE user_id = ? ORDER BY day, climb_id'),
    q('SELECT climb_id AS climbId, created_at AS createdAt FROM projects WHERE user_id = ? ORDER BY created_at, climb_id'),
    q('SELECT created_at AS createdAt FROM follows WHERE follower_id = ? ORDER BY created_at'),
    q('SELECT gym_slug AS gymSlug, day, private, updated_at AS updatedAt FROM session_privacy WHERE user_id = ? ORDER BY day, gym_slug'),
    q('SELECT id, gym_slug AS gymSlug, day, body, created_at AS createdAt FROM session_comments WHERE author_id = ? ORDER BY created_at, id'),
    // The app's push devices: which platform and since when. Never the device token itself.
    q('SELECT platform, created_at AS createdAt FROM native_push_tokens WHERE player_id = ? ORDER BY created_at, token'),
    // Beta clips: what they are and where, never the video, its url or its id.
    // Without the bucket the table may not exist yet (main deploys before migration 0033), so it is not read.
    !c.env.BETA ? Promise.resolve({ results: [] as unknown[] }) : q(`SELECT b.climb_id AS climbId, c.grade_label AS gradeLabel, c.hold_color AS holdColor, w.name AS wall, w.gym_id AS gymId,
              b.kind, b.duration_ms AS durationMs, b.bytes, b.created_at AS createdAt
       FROM beta_clips b JOIN climbs c ON c.id = b.climb_id JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       WHERE b.user_id = ? ORDER BY b.created_at, b.id`),
    q('SELECT week_start AS weekStart, sessions, updated_at AS updatedAt FROM weekly_goals WHERE user_id = ? ORDER BY week_start'),
    q('SELECT id, climb_id AS climbId, body, created_at AS createdAt, deleted_at AS deletedAt FROM climb_comments WHERE author_id = ? ORDER BY created_at, id'),
    q('SELECT id, name, is_public AS isPublic, created_at AS createdAt, updated_at AS updatedAt FROM lists WHERE owner_id = ? AND deleted_at IS NULL ORDER BY created_at, id'),
    q(`SELECT i.list_id AS listId, i.climb_id AS climbId, i.added_at AS addedAt FROM list_items i JOIN lists l ON l.id = i.list_id
       WHERE l.owner_id = ? AND l.deleted_at IS NULL ORDER BY i.added_at, i.climb_id`),
    q('SELECT k.id, g.slug AS gymSlug, k.body, k.created_at AS createdAt FROM gym_posts k JOIN gyms g ON g.id = k.gym_id WHERE k.author_id = ? AND k.deleted_at IS NULL ORDER BY k.created_at, k.id'),
    q('SELECT gym_slug AS gymSlug, created_at AS createdAt FROM gym_follows WHERE user_id = ? ORDER BY created_at, gym_slug'),
    q(`SELECT g.slug AS gymSlug, w.name AS wall, w.gym_id AS gymId, r.note, r.created_at AS createdAt
       FROM reports r LEFT JOIN walls w ON w.id = r.target_id LEFT JOIN gyms g ON g.id = w.gym_id
       WHERE r.reporter_id = ? AND r.target_type = 'missing_climb' ORDER BY r.created_at, r.id`),
    // K24: climbs imported from a CSV. The row key and import id are bookkeeping, not the player's data.
    q('SELECT id, day, at, grade_label AS gradeLabel, grade_numeric AS gradeNumeric, flash, stars, note, created_at AS createdAt FROM imported_sends WHERE user_id = ? ORDER BY day, id'),
    q('SELECT id, created_at AS createdAt, rows_added AS rowsAdded, rows_skipped AS rowsSkipped, removed_at AS removedAt FROM logbook_imports WHERE user_id = ? ORDER BY created_at, id'),
    // S3: problems they set, deleted ones too. The holds are the gym's data, so only their ids and roles; no other player's id.
    q(`SELECT k.id, g.slug AS gymSlug, w.name AS wall, k.name, k.grade, k.foot_rule AS footRule, k.foot_rule_text AS footRuleText, k.description, k.tags,
              k.status, k.created_at AS createdAt, k.published_at AS publishedAt, k.updated_at AS updatedAt, k.deleted_at AS deletedAt, k.hidden_at AS hiddenAt
       FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id JOIN gyms g ON g.id = k.gym_id WHERE k.setter_id = ? ORDER BY k.created_at, k.id`),
    q(`SELECT ph.problem_id AS problemId, ph.hold_id AS holdId, ph.role, ph.seq AS n FROM spray_problem_holds ph JOIN spray_problems k ON k.id = ph.problem_id
       WHERE k.setter_id = ? ORDER BY ph.problem_id, CASE ph.role WHEN 'start' THEN 0 WHEN 'hand' THEN 1 WHEN 'foot' THEN 2 ELSE 3 END, ph.hold_id`),
    // S5: what they logged, liked, voted and wrote on spray problems. Their own rows only; undone logs keep `voidedAt`.
    q('SELECT id, problem_id AS problemId, result, tries, day, at, logged_at AS loggedAt, note, voided_at AS voidedAt FROM spray_logs WHERE user_id = ? ORDER BY at, id'),
    q('SELECT problem_id AS problemId, created_at AS createdAt FROM spray_likes WHERE user_id = ? ORDER BY created_at, problem_id'),
    q('SELECT problem_id AS problemId, grade, created_at AS createdAt, updated_at AS updatedAt FROM spray_votes WHERE user_id = ? ORDER BY created_at, problem_id'),
    q('SELECT id, problem_id AS problemId, body, created_at AS createdAt, edited_at AS editedAt FROM spray_comments WHERE author_id = ? AND deleted_at IS NULL ORDER BY created_at, id'),
    // S7: your own spray lists with their problem ids in order, and your saves. Gym lists aren't yours.
    q(`SELECT l.id, l.name, l.is_public AS isPublic, l.wall_id AS wallId, l.created_at AS createdAt,
         (SELECT json_group_array(o.problem_id) FROM (SELECT i.problem_id FROM spray_list_items i JOIN spray_problems k ON k.id = i.problem_id WHERE i.list_id = l.id AND k.deleted_at IS NULL ORDER BY i.position, i.problem_id) o) AS problems
       FROM spray_lists l WHERE l.owner_id = ? AND l.kind = 'personal' AND l.deleted_at IS NULL ORDER BY l.created_at, l.id`),
    q(`SELECT b.problem_id AS problemId, b.created_at AS createdAt FROM spray_bookmarks b JOIN spray_problems k ON k.id = b.problem_id
       WHERE b.user_id = ? AND k.deleted_at IS NULL ORDER BY b.created_at, b.problem_id`),
    // A crew's monthly goal is the crew's, not one player's, so it is not here.
    q('SELECT week_start AS weekStart, created_at AS createdAt FROM streak_pauses WHERE user_id = ? ORDER BY week_start'),
  ]);

  // Hold rows grouped once by problem (they arrive in draw order), not filtered per problem.
  const holdsByProblem = new Map<string, { holdId: string; role: string; n?: number }[]>();
  for (const h of sprayProblemHolds.results as { problemId: string; holdId: string; role: string; n: number | null }[]) {
    const list = holdsByProblem.get(h.problemId) ?? [];
    list.push({ holdId: h.holdId, role: h.role, ...(h.n === null ? {} : { n: h.n }) });
    holdsByProblem.set(h.problemId, list);
  }
  const day = new Date(now).toISOString().slice(0, 10);
  c.header('Content-Type', 'application/json; charset=utf-8');
  c.header('Content-Disposition', `attachment; filename="vekt-export-${day}.json"`);
  c.header('Cache-Control', 'private, no-store');
  return c.body(
    JSON.stringify(
      {
        exportedAt: now,
        player: {
          displayName: me?.display_name ?? player.displayName,
          birthYear: me?.birth_year ?? null,
          privateAccount: me?.private_account === 1,
          createdAt: me?.created_at ?? null,
          termsVersion: me?.terms_version ?? null,
          termsAcceptedAt: me?.terms_accepted_at ?? null,
          heightCm: me?.height_cm ?? null,
          reachCm: me?.reach_cm ?? null,
          invitedAt: me?.invited_at ?? null,
          checklistHiddenAt: me?.checklist_hidden_at ?? null,
        },
        ascents: named(ascents.results),
        xp: xp.results,
        scouts: named(scouts.results),
        reactions: withoutPoster(reactions.results),
        league: league.results,
        banners: named(banners.results),
        visits: visits.results,
        tags: tags.results,
        ratings: ratings.results,
        tries: tries.results,
        projects: projects.results,
        follows: follows.results,
        sessionPrivacy: sessionPrivacy.results,
        comments: comments.results,
        pushDevices: pushDevices.results,
        notifications: await pushPrefsOf(db, player.id),
        betaClips: named(betaClips.results),
        weeklyGoals: weeklyGoals.results,
        streakPauses: streakPauses.results,
        climbComments: climbComments.results,
        gymPosts: gymPosts.results,
        gymFollows: gymFollows.results,
        missingClimbReports: named(missingClimbReports.results),
        importedSends: importedSends.results,
        logbookImports: logbookImports.results,
        sprayLogs: sprayLogs.results,
        sprayLikes: sprayLikes.results,
        sprayVotes: sprayVotes.results,
        sprayComments: sprayComments.results,
        sprayLists: (sprayLists.results as { isPublic: number; problems: string }[]).map(({ isPublic, problems, ...l }) => ({ ...l, public: isPublic === 1, problems: JSON.parse(problems) as string[] })),
        spraySaves: spraySaves.results,
        sprayProblems: (sprayProblems.results as { id: string; footRule: string; footRuleText: string | null; tags: string; hiddenAt: number | null }[]).map(
          ({ footRule, footRuleText, tags, hiddenAt, ...k }) => ({
            ...k,
            footRule: { key: footRule, text: footRuleText },
            tags: JSON.parse(tags) as string[],
            hidden: hiddenAt !== null,
            holds: holdsByProblem.get(k.id) ?? [],
          }),
        ),
        lists: (lists.results as { id: string; name: string; isPublic: number; createdAt: number; updatedAt: number }[]).map(({ isPublic, ...l }) => ({
          ...l,
          public: isPublic === 1,
          climbs: (listItems.results as { listId: string; climbId: string; addedAt: number }[])
            .filter((i) => i.listId === l.id)
            .map(({ climbId, addedAt }) => ({ climbId, addedAt })),
        })),
      },
      null,
      2,
    ),
  );
});

// ---------- GET /api/me/export/ascents.csv: the climber's logbook as a spreadsheet (K13) ----------

export const ASCENTS_CSV_HEADER = ['date', 'time', 'gym', 'wall', 'climb', 'grade', 'result', 'try', 'note', 'stars', 'grade_feel'];
export const ASCENTS_CSV_MAX = 50_000;
export const ASCENTS_CSV_PAGE = 5_000;
export const CSV_EXPORTS_PER_HOUR = 10;
const HOUR_MS = 3_600_000;

type CsvCell = string | number | null;
type CsvRow = {
  id: string; effective_at: number; logged_at: number; is_flash: number; repeat: number; tries_before: number | null; note: string | null;
  grade_label: string; hold_color: string; wall: string; slug: string; timezone: string; stars: number | null; grade_vote: number | null;
};

const timeFmts = new Map<string, Intl.DateTimeFormat>();
const localTime = (ms: number, timeZone: string): string => {
  let fmt = timeFmts.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    timeFmts.set(timeZone, fmt);
  }
  return fmt.format(ms);
};

const FEEL: Record<number, string> = { [-1]: 'Softer', 0: 'As set', 1: 'Harder' };

const csvCells = (r: CsvRow): CsvCell[] => {
  const day = localDay(r.effective_at, r.timezone);
  // A back-dated or moved send has no real time of day; a blank cell is honest.
  const time = localDay(r.logged_at, r.timezone) === day ? localTime(r.effective_at, r.timezone) : '';
  const repeat = r.repeat === 1;
  return [
    day, time,
    isGymSlug(r.slug) ? gymInfo(r.slug).name : r.slug,
    isGymSlug(r.slug) ? pieceName(r.slug, r.wall) : r.wall,
    holdName(r.hold_color), r.grade_label,
    repeat ? 'Repeat' : r.is_flash === 1 ? 'Flash' : 'Send',
    sentOnTry(r.tries_before, r.is_flash === 1, repeat),
    r.note ?? '',
    r.stars,
    r.grade_vote === null ? null : (FEEL[r.grade_vote] ?? null),
  ];
};

export const PAGE_SQL = `SELECT a.id, a.effective_at, a.logged_at, a.is_flash, CASE WHEN ${REPEAT_LIVE} THEN 0 ELSE a.is_repeat END AS repeat,
    a.tries_before, a.note, c.grade_label, c.hold_color, w.name AS wall, g.slug, g.timezone, r.stars, r.grade_vote
  FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
  LEFT JOIN climb_ratings r ON r.user_id = a.user_id AND r.climb_id = a.climb_id
  WHERE a.user_id = ?1 AND ${NOT_VOID} AND a.effective_at >= ?2 AND (a.effective_at > ?2 OR (a.effective_at = ?2 AND a.id > ?3))
  ORDER BY a.effective_at, a.id LIMIT ?4`;

/** The player's live ascents, oldest first, in keyset pages. One extra row is read past `max` to tell whether the cap cut the list. */
export async function ascentCsvRows(
  db: D1Database,
  userId: string,
  opts: { page?: number; max?: number } = {},
): Promise<{ rows: CsvCell[][]; capped: boolean }> {
  const page = opts.page ?? ASCENTS_CSV_PAGE;
  const max = opts.max ?? ASCENTS_CSV_MAX;
  const rows: CsvCell[][] = [];
  let at = -1;
  let id = '';
  for (;;) {
    const want = Math.min(page, max - rows.length + 1);
    const { results } = await db.prepare(PAGE_SQL).bind(userId, at, id, want).all<CsvRow>();
    for (const r of results) {
      if (rows.length === max) return { rows, capped: true };
      rows.push(csvCells(r));
    }
    const last = results[results.length - 1];
    if (!last || results.length < want) return { rows, capped: false };
    at = last.effective_at;
    id = last.id;
  }
}

/** Drops export_requests rows past the one-hour window by a day (the cron calls this). */
export const pruneExportRequests = (db: D1Database, now: number) =>
  db.prepare('DELETE FROM export_requests WHERE at < ?').bind(now - 24 * HOUR_MS).run();

/** One download per call, counted and recorded in one statement (same shape as crew attempts). False when the hour's ten are used. */
async function takeExport(db: D1Database, userId: string, now: number): Promise<boolean> {
  await db.prepare('DELETE FROM export_requests WHERE user_id = ? AND at <= ?').bind(userId, now - HOUR_MS).run();
  const r = await db
    .prepare(
      `INSERT INTO export_requests (user_id, at)
       SELECT ?1, ?2 WHERE (SELECT count(*) FROM export_requests WHERE user_id = ?1 AND at > ?3) < ?4`,
    )
    .bind(userId, now, now - HOUR_MS, CSV_EXPORTS_PER_HOUR)
    .run();
  return r.meta.changes > 0;
}

exportRoutes.get('/ascents.csv', async (c) => {
  const player = await requirePlayer(c);
  const now = Date.now();
  if (!(await takeExport(c.env.DB, player.id, now))) return c.json({ error: 'rate_limited' }, 429);
  const { rows, capped } = await ascentCsvRows(c.env.DB, player.id);
  c.header('Content-Type', 'text/csv; charset=utf-8');
  c.header('Content-Disposition', `attachment; filename="vekt-ascents-${new Date(now).toISOString().slice(0, 10)}.csv"`);
  c.header('Cache-Control', 'private, no-store');
  if (capped) c.header('X-Vekt-Capped', String(ASCENTS_CSV_MAX));
  // The BOM tells Excel the file is UTF-8.
  return c.body('\uFEFF' + toCsv(ASCENTS_CSV_HEADER, rows));
});
