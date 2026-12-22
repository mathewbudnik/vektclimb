// The gym's night: one card for each past home-gym day with at least 5 climbers, worked out on read.
import { localMidnight } from '@vekt/engine';
import { isCharacterId, isGymSlug, sessionId, type NightCard } from '@vekt/shared';
import { allUnitNames } from '../inbox/items';
import { groupSessions, localDay } from '../sessionGroups';
import { privateSessions } from './audience';
import { crewOrFollower, feedPeople } from './person';
import { sendRows, type FeedWindow } from './sessions';
import type { HomeGym } from './sets';
import type { FeedCtx } from './visible';

const DAY_MS = 86_400_000;
const MIN_CLIMBERS = 5;

type Take = { user_id: string; unit: string; at: number };

/** The instant the gym-local day after `day` (YYYY-MM-DD) begins: the night's card time, "the morning after". */
const nextMidnight = (day: string, tz: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return localMidnight(y!, m!, d! + 1, tz);
};

/** The wall with the most takes that day; a tie goes to the wall taken first. */
function busiest(takes: Take[]): string | null {
  const count = new Map<string, number>();
  for (const t of takes) count.set(t.unit, (count.get(t.unit) ?? 0) + 1);
  let top: string | null = null;
  for (const unit of count.keys()) if (top === null || count.get(unit)! > count.get(top)!) top = unit; // keys keep first-take order
  return top;
}

/**
 * Totals count every real climber, private sessions and hidden names too; game characters and deleted accounts are left out
 * entirely. `sentence` names the busiest wall and its takers in order, as the viewer sees them ("you" for the viewer), leaving
 * out hidden or held names, private accounts (but to their crew and followers), blocked climbers, gone accounts and anyone whose
 * session that day is private. It is "" when nobody nameable is left. What is learned about the takers is added to `ctx`.
 */
export async function nightCards(db: D1Database, viewerId: string, gym: HomeGym, window: FeedWindow, ctx: FeedCtx): Promise<NightCard[]> {
  const slug = gym.slug;
  if (!isGymSlug(slug)) return [];
  const day = localDay(gym.timezone);
  const today = day(window.now);
  // The oldest night in the window began before it: read a day further back so its totals are whole.
  const span = { since: window.since - DAY_MS, now: window.now };

  const nights = new Map<string, { at: number; climbers: number; sends: number }>();
  for (const s of groupSessions(await sendRows(db, { gymId: gym.id }, span), { now: window.now, scoredOnly: true })) {
    if (s.day >= today) continue;
    const n = nights.get(s.day) ?? { at: nextMidnight(s.day, gym.timezone), climbers: 0, sends: 0 };
    n.climbers += 1;
    n.sends += s.sends;
    nights.set(s.day, n);
  }
  const shown = [...nights.entries()].filter(([, n]) => n.climbers >= MIN_CLIMBERS && n.at > window.since && n.at <= window.now);
  if (shown.length === 0) return [];

  const { results } = await db
    .prepare(
      `SELECT e.user_id, e.unit, e.at FROM layer_events e JOIN players p ON p.id = e.user_id
       WHERE e.gym_id = ? AND e.type = 'held' AND e.unit_kind = 'wall' AND e.at > ? AND e.at <= ? AND p.is_character = 0 AND p.deleted_at IS NULL
       ORDER BY e.at, e.id`,
    )
    .bind(gym.id, span.since, span.now)
    .all<Take>();
  const takesByDay = new Map<string, Take[]>();
  for (const t of results) {
    if (isCharacterId(t.user_id)) continue;
    const d = day(t.at);
    takesByDay.set(d, [...(takesByDay.get(d) ?? []), t]);
  }

  const takers = [...new Set(shown.flatMap(([d]) => (takesByDay.get(d) ?? []).map((t) => t.user_id)))];
  const [{ people, hidden, closed, gone }, priv, units] = await Promise.all([
    feedPeople(db, ctx, takers),
    privateSessions(db, takers, shown.map(([d]) => d).sort()[0]!),
    allUnitNames(db),
  ]);
  for (const id of hidden) ctx.hidden.add(id);
  for (const id of closed) ctx.closed.add(id);
  for (const id of gone) ctx.gone.add(id);
  for (const id of priv) ctx.private.add(id);

  const sentence = (d: string, takes: Take[]): string => {
    const wall = busiest(takes);
    const piece = wall === null ? undefined : units.get(wall);
    if (!piece) return '';
    const names: string[] = [];
    let last: string | null = null;
    for (const t of takes) {
      if (t.unit !== wall) continue;
      const id = t.user_id;
      const shut = closed.has(id) && !crewOrFollower(ctx, id); // a private account is named to its crew and followers only
      const nameable = id === viewerId || !(ctx.blocked.has(id) || hidden.has(id) || shut || gone.has(id) || priv.has(sessionId(id, slug, d)));
      if (!nameable) continue;
      const name = id === viewerId ? 'you' : people.get(id)!.name;
      if (last !== id) names.push(name); // by id: two climbers can share a display name
      last = id;
    }
    return names.length === 0 ? '' : `${piece} went ${names.join(', then ')}.`;
  };

  return shown.map(([d, n]): NightCard => {
    const takes = takesByDay.get(d) ?? [];
    return {
      id: `night:${slug}:${d}`,
      type: 'night',
      at: n.at,
      gym: slug,
      day: d,
      climbers: n.climbers,
      sends: n.sends,
      piecesTaken: takes.length,
      changedWallIds: [...new Set(takes.map((t) => t.unit))],
      sentence: sentence(d, takes),
    };
  });
}
