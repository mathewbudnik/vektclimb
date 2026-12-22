// Session posts: one climber's scored sends at one gym on one gym-local day, worked out on read.
import { isGymSlug, pieceName, sessionId, type SessionCard } from '@vekt/shared';
import { allUnitNames } from '../inbox/items';
import { inChunks, marks } from '../names';
import { groupSessions, localDay, type GroupedSession, type SendRow } from '../sessionGroups';
import { SPRAY_NAME_COLUMN, SPRAY_SEND_COLUMNS, SPRAY_SEND_FROM, SPRAY_SEND_LIVE } from '../spray/history';
import { privateSessions } from './audience';
import { feedPeople } from './person';
import { emptyTally } from './reactions';
import { feedContext, visibleTo, type FeedCtx } from './visible';
import { NOT_VOID } from '../voids';

const DAY_MS = 86_400_000;
const MAX_GRADES = 8;

export type FeedWindow = { since: number; now: number };

export const SEND_COLUMNS = `a.id, a.user_id AS userId, a.wall_id AS wallId, a.effective_at AS at, a.is_flash AS flash, a.counts_for_territory AS counts,
  a.hold_until AS holdUntil, a.reason, c.grade_label AS label, c.hold_color AS color, c.grade_numeric AS grade, w.name AS wall, g.slug AS slug, g.timezone AS tz, 0 AS xp`;
export const SEND_FROM = `FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
  JOIN players p ON p.id = a.user_id AND ${NOT_VOID}`;
// Characters and deleted accounts never post; unscored sends never show. Held sends are dropped by groupSessions until the hold ends.
// `since` and `until` are numbered placeholders: both arms of the statement read the same bound values.
const SEND_WHERE = (since: string, until: string) =>
  `(a.counts_for_territory = 1 OR a.reason = 'game_off') AND p.is_character = 0 AND p.deleted_at IS NULL AND a.logged_at > ${since} AND a.logged_at <= ${until}`;
const SPRAY_WHERE = (since: string, until: string) =>
  `${SPRAY_SEND_LIVE} AND p.is_character = 0 AND p.deleted_at IS NULL AND s.logged_at > ${since} AND s.logged_at <= ${until}`;

// `at` is when the send happened (effective_at); milestones pass 'logged_at' to keep meaning when it arrived. The window is always on logged_at.
// S5: spray sends come in the same statement (UNION ALL, so no extra statement per chunk) unless `opts.spray` is false: milestones leave
// them out, because a grade milestone feeds a push and a spray send sends none.
export async function sendRows(
  db: D1Database,
  authors: string[] | { gymId: string },
  w: FeedWindow,
  atColumn: 'effective_at' | 'logged_at' = 'effective_at',
  /** `viewerId`: name each spray problem that this viewer could open. */
  opts: { spray?: boolean; viewerId?: string } = {},
): Promise<(SendRow & { effectiveAt?: number })[]> {
  // With 'logged_at' the send's own time still comes along as effectiveAt: the session a send belongs to is its day.
  const late = atColumn === 'logged_at';
  const withSpray = opts.spray !== false;
  const ascentColumns = SEND_COLUMNS.replace('a.effective_at AS at', `a.${atColumn} AS at`) + (withSpray ? ', NULL AS problemId, NULL AS problemAvailable, NULL AS problemName' : '') + (late ? ', a.effective_at AS effectiveAt' : '');
  const sprayColumns = (viewer: string | null) =>
    SPRAY_SEND_COLUMNS.replace('s.at AS at', `s.${atColumn === 'logged_at' ? 'logged_at' : 'at'} AS at`) + `, ${SPRAY_NAME_COLUMN(viewer)}` + (late ? ', s.at AS effectiveAt' : '');
  const viewerBind = withSpray && opts.viewerId ? [opts.viewerId] : [];
  const ascents = (who: string, since: string, until: string) => `SELECT ${ascentColumns} ${SEND_FROM} WHERE ${who} AND ${SEND_WHERE(since, until)}`;
  const spray = (who: string, since: string, until: string, viewer: string | null) => `SELECT ${sprayColumns(viewer)} ${SPRAY_SEND_FROM} WHERE ${who} AND ${SPRAY_WHERE(since, until)}`;
  const run = async (who: (side: 'a' | 's') => string, binds: (string | number)[], since: string, until: string) => {
    const viewer = viewerBind.length > 0 ? `?${binds.length + 1}` : null;
    const sql = !withSpray ? ascents(who('a'), since, until) : `${ascents(who('a'), since, until)} UNION ALL ${spray(who('s'), since, until, viewer)}`;
    return (await db.prepare(sql).bind(...binds, ...viewerBind).all<SendRow>()).results;
  };
  if (!Array.isArray(authors)) return run((side) => `${side}.gym_id = ?1`, [authors.gymId, w.since, w.now], '?2', '?3');
  return inChunks(authors, (chunk) =>
    run((side) => `${side}.user_id IN (${chunk.map((_, i) => `?${i + 1}`).join(', ')})`, [...chunk, w.since, w.now], `?${chunk.length + 1}`, `?${chunk.length + 2}`),
  );
}

const key = (userId: string, slug: string, day: string) => `${userId}|${slug}|${day}`;

/** Walls each climber became the holder of, per session key, oldest first. A session's day can start before the window, so look a day further back. */
async function piecesBySession(db: D1Database, authors: string[], w: FeedWindow): Promise<Map<string, string[]>> {
  const rows = await inChunks(authors, async (chunk) => {
    const { results } = await db
      .prepare(
        `SELECT e.user_id, e.unit, e.at, g.slug, g.timezone AS tz FROM layer_events e JOIN gyms g ON g.id = e.gym_id
         WHERE e.user_id IN (${marks(chunk.length)}) AND e.type = 'held' AND e.unit_kind = 'wall' AND e.at > ? AND e.at <= ?`,
      )
      .bind(...chunk, w.since - DAY_MS, w.now)
      .all<{ user_id: string; unit: string; at: number; slug: string; tz: string }>();
    return results;
  });
  const out = new Map<string, string[]>();
  for (const r of rows.sort((a, b) => a.at - b.at)) {
    const k = key(r.user_id, r.slug, localDay(r.tz)(r.at));
    const units = out.get(k) ?? [];
    if (!units.includes(r.unit)) units.push(r.unit);
    out.set(k, units);
  }
  return out;
}

/** The wall ids (and their names) one climber became the holder of on one gym-local day, oldest first. */
export async function piecesOnDay(db: D1Database, userId: string, gym: string, day: string, now: number): Promise<{ ids: string[]; names: string[] }> {
  const since = Date.parse(`${day}T00:00:00Z`);
  const pieces = (await piecesBySession(db, [userId], { since, now })).get(key(userId, gym, day)) ?? [];
  const units = pieces.length > 0 ? await allUnitNames(db) : new Map<string, string>();
  const ids = pieces.filter((u) => units.has(u));
  return { ids, names: ids.map((u) => units.get(u)!) };
}

/** FA names each climber gave, per session key. A name under an unresolved hold shows to its namer only (as routes/crew.ts). */
async function faBySession(db: D1Database, viewerId: string, authors: string[], w: FeedWindow): Promise<Map<string, SessionCard['faNames']>> {
  const rows = await inChunks(authors, async (chunk) => {
    const { results } = await db
      .prepare(
        `SELECT c.fa_user_id AS user_id, c.fa_name AS name, c.fa_at AS at, w.name AS wall, g.slug, g.timezone AS tz
         FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
         WHERE c.fa_user_id IN (${marks(chunk.length)}) AND c.fa_name IS NOT NULL AND c.fa_at > ? AND c.fa_at <= ?
           AND (c.fa_user_id = ? OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'fa' AND h.target_id = c.id AND h.resolved_at IS NULL))`,
      )
      .bind(...chunk, w.since - DAY_MS, w.now, viewerId)
      .all<{ user_id: string; name: string; at: number; wall: string; slug: string; tz: string }>();
    return results;
  });
  const out = new Map<string, SessionCard['faNames']>();
  for (const r of rows.sort((a, b) => a.at - b.at)) {
    if (!isGymSlug(r.slug)) continue;
    const k = key(r.user_id, r.slug, localDay(r.tz)(r.at));
    out.set(k, [...(out.get(k) ?? []), { wall: pieceName(r.slug, r.wall), name: r.name }]);
  }
  return out;
}

const byGrade = (s: GroupedSession) =>
  [...s.climbs].sort((a, b) => (b.gradeNum ?? -Infinity) - (a.gradeNum ?? -Infinity) || b.at - a.at);

/**
 * The session posts by these authors (or by anyone at one gym) in the window that the viewer may see (the route orders them).
 * Facts learned about the authors (private sessions, hidden names, gone accounts) are added to `ctx` for later card types.
 * Reactions come back empty: the route tallies them for the page it returns (reactionTallies).
 */
export async function sessionCards(
  db: D1Database,
  viewerId: string,
  authors: string[] | { gymId: string },
  window: FeedWindow,
  ctx?: FeedCtx,
): Promise<SessionCard[]> {
  const c = ctx ?? (await feedContext(db, viewerId, Array.isArray(authors) ? 'following' : 'gym'));
  const ids = Array.isArray(authors) ? authors.filter((id) => !c.blocked.has(id)) : authors;
  if (Array.isArray(ids) && ids.length === 0) return [];
  const groups = groupSessions(await sendRows(db, ids, window, 'effective_at', { viewerId }), { now: window.now, scoredOnly: true });
  if (groups.length === 0) return [];

  const authorIds = [...new Set(groups.map((g) => g.userId))];
  // A back-dated send's session can be older than the window: privacy, pieces and FA names must reach back to it.
  const earliest = Math.min(window.since, ...groups.map((g) => g.start));
  const sinceDay = new Date(earliest - DAY_MS).toISOString().slice(0, 10);
  const [{ people, hidden, closed, gone }, priv] = await Promise.all([feedPeople(db, c, authorIds), privateSessions(db, authorIds, sinceDay)]);
  for (const id of hidden) c.hidden.add(id);
  for (const id of closed) c.closed.add(id);
  for (const id of gone) c.gone.add(id);
  for (const id of priv) c.private.add(id);

  const cards = groups
    .map((g): SessionCard => {
      const sorted = byGrade(g);
      const spray = sorted.filter((k) => k.spray);
      const id = sessionId(g.userId, g.gym, g.day);
      return {
        id,
        type: 'session',
        at: g.end,
        person: people.get(g.userId)!,
        gym: g.gym,
        day: g.day,
        start: g.start,
        end: g.end,
        private: c.private.has(id),
        own: g.userId === viewerId,
        piecesTaken: [],
        pieceNames: [],
        sends: g.sends,
        spray: spray.length > 0 ? { sends: spray.length, hardestName: spray.find((k) => k.problemName)?.problemName ?? null } : null,
        hardest: sorted[0]?.gradeNum != null ? sorted[0].grade : null,
        flashes: g.flashes,
        grades: sorted.slice(0, MAX_GRADES).map((k) => ({ grade: k.grade, hold: k.hold || null })),
        moreGrades: Math.max(0, sorted.length - MAX_GRADES),
        faNames: [],
        reactions: emptyTally(),
        comments: 0,
      };
    })
    .filter((card) => visibleTo(viewerId, card, c));
  if (cards.length === 0) return [];

  const reach = { since: earliest, now: window.now };
  const shownAuthors = [...new Set(cards.map((card) => card.person.userId))];
  const [pieces, fa] = await Promise.all([piecesBySession(db, shownAuthors, reach), faBySession(db, viewerId, shownAuthors, reach)]);
  const units = pieces.size > 0 ? await allUnitNames(db) : new Map<string, string>();
  for (const card of cards) {
    const k = key(card.person.userId, card.gym, card.day);
    card.piecesTaken = (pieces.get(k) ?? []).filter((u) => units.has(u));
    card.pieceNames = card.piecesTaken.map((u) => units.get(u)!);
    card.faNames = fa.get(k) ?? [];
  }
  return cards;
}
