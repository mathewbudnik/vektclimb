// Milestone cards: a new hardest grade, a level reached, a Division promotion. Worked out on read (spec call 20).
import { divisionMeta, holdName, isGymSlug, levelOf, milestoneId, pieceName, sessionId, type MilestoneCard } from '@vekt/shared';
import { inChunks, marks } from '../names';
import { localDay } from '../sessionGroups';
import { privateSessions } from './audience';
import { feedPeople } from './person';
import { sendRows, type FeedWindow } from './sessions';
import { feedContext, visibleTo, type FeedCtx } from './visible';
import { weekEndsAt } from './week';
import { NOT_VOID } from '../voids';

const DAY_MS = 86_400_000;
// A league week is 7 days, the bridge week 10: a week closing in the window started at most this long before it.
const WEEK_LOOKBACK_MS = 11 * DAY_MS;

type Event = {
  userId: string;
  kind: MilestoneCard['kind'];
  value: string;
  idValue: string | number;
  at: number;
  slug: string;
  detail: string;
  /** The session this event happened in, when it came from climbing (a send or its XP); its privacy decides who sees it. */
  session: string | null;
  /** That session's gym-local day (YYYY-MM-DD), or null with no session. */
  day: string | null;
};

/** One card per climber per gym-local day: the last (highest) event of the day replaces the earlier ones. */
const perDay = (events: Map<string, Event>, e: Event, day: string) => events.set(`${e.userId}|${day}`, e);

const scored = (counts: number, reason: string | null, holdUntil: number | null, now: number) => (counts === 1 || reason === 'game_off') && (holdUntil === null || holdUntil <= now);

/**
 * A scored send in the window harder than every earlier scored send of that climber (all time, all gyms, the window's
 * earlier sends included). A climber's first scored send ever is never one: it beats nothing. Several new highs on one
 * day give one event, for the hardest.
 */
async function gradeEvents(db: D1Database, ids: string[], w: FeedWindow): Promise<Event[]> {
  const [before, rows] = await Promise.all([
    inChunks(ids, async (chunk) => {
      const { results } = await db
        .prepare(
          `SELECT a.user_id, MAX(c.grade_numeric) AS best FROM ascents a JOIN climbs c ON c.id = a.climb_id
           WHERE a.user_id IN (${marks(chunk.length)}) AND (a.counts_for_territory = 1 OR a.reason = 'game_off') AND (a.hold_until IS NULL OR a.hold_until <= ?) AND ${NOT_VOID}
             AND a.logged_at <= ? AND c.grade_numeric IS NOT NULL GROUP BY a.user_id`,
        )
        .bind(...chunk, w.now, w.since)
        .all<{ user_id: string; best: number }>();
      return results;
    }),
    sendRows(db, ids, w, 'logged_at', { spray: false }),
  ]);
  const best = new Map(before.map((r) => [r.user_id, r.best]));
  const out = new Map<string, Event>();
  const inOrder = rows
    .filter((r) => r.grade !== null && r.label && scored(r.counts, r.reason, r.holdUntil, w.now))
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  for (const r of inOrder) {
    if (!isGymSlug(r.slug)) continue;
    const prior = best.get(r.userId);
    if (prior !== undefined && r.grade! <= prior) continue;
    best.set(r.userId, r.grade!);
    if (prior === undefined) continue;
    const day = localDay(r.tz)(r.at);
    const sessionDay = localDay(r.tz)(r.effectiveAt ?? r.at); // a back-dated send sits in the session of the day it happened
    const wall = pieceName(r.slug, r.wall);
    const hold = r.color ? holdName(r.color).toLowerCase() : '';
    const e: Event = {
      userId: r.userId,
      kind: 'grade',
      value: r.label!,
      idValue: r.grade!,
      at: r.at,
      slug: r.slug,
      detail: hold ? `The ${hold} one on ${wall}.` : `On ${wall}.`,
      session: sessionId(r.userId, r.slug, sessionDay),
      day: sessionDay,
    };
    perDay(out, e, day);
  }
  return [...out.values()];
}

/** The XP before the window, then the window's ledger rows in order: each new level reached is an event, one per day (the highest). */
async function levelEvents(db: D1Database, ids: string[], w: FeedWindow): Promise<Event[]> {
  const [before, rows] = await Promise.all([
    inChunks(ids, async (chunk) => {
      const { results } = await db
        .prepare(`SELECT user_id, SUM(xp) AS xp FROM xp_ledger WHERE user_id IN (${marks(chunk.length)}) AND created_at <= ? GROUP BY user_id`)
        .bind(...chunk, w.since)
        .all<{ user_id: string; xp: number }>();
      return results;
    }),
    inChunks(ids, async (chunk) => {
      const { results } = await db
        .prepare(
          `SELECT l.id, l.user_id, l.xp, l.kind, l.created_at AS at, a.effective_at AS sentAt, g.slug, g.timezone AS tz
           FROM xp_ledger l JOIN gyms g ON g.id = l.gym_id LEFT JOIN ascents a ON a.id = l.ref_id AND a.user_id = l.user_id
           WHERE l.user_id IN (${marks(chunk.length)}) AND l.created_at > ? AND l.created_at <= ?`,
        )
        .bind(...chunk, w.since, w.now)
        .all<{ id: string; user_id: string; xp: number; kind: string; at: number; sentAt: number | null; slug: string; tz: string }>();
      return results;
    }),
  ]);
  const total = new Map(before.map((r) => [r.user_id, r.xp]));
  const high = new Map<string, number>();
  const out = new Map<string, Event>();
  for (const r of rows.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))) {
    const was = total.get(r.user_id) ?? 0;
    const xp = was + r.xp;
    total.set(r.user_id, xp);
    const top = high.get(r.user_id) ?? levelOf(was).level;
    const level = levelOf(xp).level;
    high.set(r.user_id, Math.max(top, level));
    if (level <= top || !isGymSlug(r.slug)) continue; // only a level never reached before
    // Send and capture XP is paid when the send syncs, which can be a later day: its day is the send's day.
    // Hold XP is paid at the weekly close, not in a session; any other row is taken as that day's climbing.
    const day = localDay(r.tz)(r.sentAt ?? r.at);
    perDay(out, {
      userId: r.user_id,
      kind: 'level',
      value: String(level),
      idValue: level,
      at: r.at,
      slug: r.slug,
      detail: `${xp} XP all time.`,
      session: r.kind === 'hold' ? null : sessionId(r.user_id, r.slug, day),
      day: r.kind === 'hold' ? null : day,
    }, day);
  }
  return [...out.values()];
}

/** league_members rows with result 'up' for weeks closing in the window, at the close (weekEndsAt, as Your week). */
async function promotionEvents(db: D1Database, ids: string[], w: FeedWindow): Promise<Event[]> {
  const rows = await inChunks(ids, async (chunk) => {
    const { results } = await db
      .prepare(
        `SELECT m.user_id, m.week_start, m.floor, g.slug, g.timezone AS tz FROM league_members m JOIN gyms g ON g.id = m.gym_id
         WHERE m.user_id IN (${marks(chunk.length)}) AND m.result = 'up' AND m.week_start > ? AND m.week_start <= ?`,
      )
      .bind(...chunk, w.since - WEEK_LOOKBACK_MS, w.now)
      .all<{ user_id: string; week_start: number; floor: number; slug: string; tz: string }>();
    return results;
  });
  return rows.flatMap((r): Event[] => {
    const at = weekEndsAt(r.week_start, r.tz);
    if (at <= w.since || at > w.now || !isGymSlug(r.slug)) return [];
    return [
      {
        userId: r.user_id,
        kind: 'promotion',
        value: divisionMeta(r.floor + 1).name,
        // The week, not the floor: a climber can be promoted into the same floor twice in four weeks.
        idValue: `${r.slug}.${localDay(r.tz)(r.week_start)}`,
        at,
        slug: r.slug,
        detail: `Up from ${divisionMeta(r.floor).name}.`,
        session: null,
        day: null,
      },
    ];
  });
}

/** Everyone with a milestone source at this gym in the window: sends, ledger rows, or a league week closing in it. */
async function authorsAt(db: D1Database, gymId: string, w: FeedWindow): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT user_id FROM ascents WHERE gym_id = ? AND logged_at > ? AND logged_at <= ?
       UNION SELECT user_id FROM xp_ledger WHERE gym_id = ? AND created_at > ? AND created_at <= ?
       UNION SELECT user_id FROM league_members WHERE gym_id = ? AND result = 'up' AND week_start > ? AND week_start <= ?`,
    )
    .bind(gymId, w.since, w.now, gymId, w.since, w.now, gymId, w.since - WEEK_LOOKBACK_MS, w.now)
    .all<{ user_id: string }>();
  return results.map((r) => r.user_id);
}

/**
 * The events the viewer may see, each with its card: authors' names and private days are read (and added to `ctx`), then the
 * same privacy and visibility rules apply to every milestone kind: a private day's event shows to its climber only, never in
 * This gym, and a card shows to whoever its author's posts reach.
 */
async function visibleEvents(db: D1Database, viewerId: string, c: FeedCtx, events: Event[], window: FeedWindow): Promise<{ event: Event; card: MilestoneCard }[]> {
  const eventAuthors = [...new Set(events.map((e) => e.userId))];
  // A late-synced send's level can sit on a day before the window: read privacy from the earliest day any event sits on.
  const sinceDay = events.reduce((min, e) => (e.day !== null && e.day < min ? e.day : min), new Date(window.since - DAY_MS).toISOString().slice(0, 10));
  const [{ people, hidden, closed, gone }, priv] = await Promise.all([feedPeople(db, c, eventAuthors), privateSessions(db, eventAuthors, sinceDay)]);
  for (const id of hidden) c.hidden.add(id);
  for (const id of closed) c.closed.add(id);
  for (const id of gone) c.gone.add(id);
  for (const id of priv) c.private.add(id);

  return events
    .filter((e) => !e.session || !c.private.has(e.session) || (e.userId === viewerId && c.view !== 'gym'))
    .map((e) => ({
      event: e,
      card: {
        id: milestoneId(e.userId, e.kind, e.idValue),
        type: 'milestone',
        at: e.at,
        person: people.get(e.userId)!,
        kind: e.kind,
        value: e.value,
        detail: e.detail,
        congrats: 0,
        mine: false,
      } satisfies MilestoneCard,
    }))
    .filter(({ card }) => visibleTo(viewerId, card, c));
}

/**
 * Milestones of these authors, or of anyone at one gym (This gym: only events at that gym), that the viewer may see.
 * They follow the author's session posts: the same people, and an event from a private day shows to its climber only,
 * never in This gym. What is learned about the authors is added to `ctx`. Congratulations come back empty: the route
 * counts them for the page it returns.
 */
export async function milestoneCards(
  db: D1Database,
  viewerId: string,
  authors: string[] | { gymId: string; slug: string },
  window: FeedWindow,
  ctx?: FeedCtx,
): Promise<MilestoneCard[]> {
  const c = ctx ?? (await feedContext(db, viewerId, Array.isArray(authors) ? 'following' : 'gym'));
  const listed = Array.isArray(authors) ? authors : await authorsAt(db, authors.gymId, window);
  const ids = [...new Set(listed)].filter((id) => !c.blocked.has(id));
  if (ids.length === 0) return [];

  const atGym = Array.isArray(authors) ? null : authors.slug;
  const events = (await Promise.all([gradeEvents(db, ids, window), levelEvents(db, ids, window), promotionEvents(db, ids, window)]))
    .flat()
    .filter((e) => atGym === null || e.slug === atGym);
  if (events.length === 0) return [];
  return (await visibleEvents(db, viewerId, c, events, window)).map((v) => v.card);
}

/**
 * Only the new-grade milestones of these authors that the viewer may see (K9's "a friend sent a new grade"): the same
 * events and the same privacy, block and name rules as the feed's cards, without levels and promotions (game milestones).
 */
export async function visibleGradeEvents(
  db: D1Database,
  viewerId: string,
  authors: string[],
  window: FeedWindow,
): Promise<{ id: string; userId: string; value: string; detail: string; at: number; slug: string; session: string | null }[]> {
  const c = await feedContext(db, viewerId, 'following');
  const ids = [...new Set(authors)].filter((id) => !c.blocked.has(id));
  if (ids.length === 0) return [];
  const events = await gradeEvents(db, ids, window);
  if (events.length === 0) return [];
  return (await visibleEvents(db, viewerId, c, events, window)).map(({ event: e, card }) => ({
    id: card.id, userId: e.userId, value: e.value, detail: e.detail, at: e.at, slug: e.slug, session: e.session,
  }));
}
