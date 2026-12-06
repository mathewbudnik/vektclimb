// "Your week" cards: one per weekly close in the window, for the viewer alone.
import { weekOf } from '@vekt/engine';
import { divisionMeta, type WeekCard } from '@vekt/shared';
import { groupSessions, localDay } from '../sessionGroups';
import { sendRows, type FeedWindow } from './sessions';
import type { HomeGym } from './sets';

const DAY_MS = 86_400_000;

/** When a league week that started at `start` closes, in the gym's timezone. */
export const weekEndsAt = (start: number, tz: string): number => weekOf(start, tz).endsAt;

type Week = { start: number; endsAt: number; pieces: number; xp: number; division: WeekCard['division'] };

/**
 * A week closes at `weekOf(start, tz).endsAt`; closing pays `hold` XP (ref `hold:{gym}:{weekStart}:{wall}:{tier}`, league.ts) and
 * settles the viewer's league_members row. Weeks come from either, so a week is found even before its league row is closed.
 * Pieces and XP sum across gyms; the division is the home gym's.
 */
export async function weekCards(db: D1Database, viewerId: string, home: HomeGym, window: FeedWindow): Promise<WeekCard[]> {
  const [{ results: paid }, { results: members }] = await Promise.all([
    db
      .prepare(`SELECT ref_id, xp FROM xp_ledger WHERE user_id = ? AND kind = 'hold' AND created_at + 1 > ? AND created_at + 1 <= ?`)
      .bind(viewerId, window.since, window.now)
      .all<{ ref_id: string; xp: number }>(),
    db
      .prepare('SELECT week_start, floor, result FROM league_members WHERE gym_id = ? AND user_id = ? AND week_start > ? AND week_start <= ?')
      .bind(home.id, viewerId, window.since - 8 * DAY_MS, window.now)
      .all<{ week_start: number; floor: number; result: 'up' | 'stay' | 'down' | null }>(),
  ]);
  const weeks = new Map<number, Week>();
  const week = (start: number): Week => {
    const known = weeks.get(start);
    if (known) return known;
    const created = { start, endsAt: weekEndsAt(start, home.timezone), pieces: 0, xp: 0, division: null };
    weeks.set(start, created);
    return created;
  };
  for (const r of paid) {
    const start = Number(r.ref_id.split(':')[2]);
    if (!Number.isFinite(start)) continue;
    const w = week(start);
    w.pieces += 1;
    w.xp += r.xp;
  }
  for (const m of members) week(m.week_start).division = { floor: divisionMeta(m.floor).name, result: m.result };

  const closed = [...weeks.values()].filter((w) => w.endsAt > window.since && w.endsAt <= window.now);
  if (closed.length === 0) return [];

  const sessions = groupSessions(await sendRows(db, [viewerId], { since: window.since - 7 * DAY_MS, now: window.now }), { now: window.now, scoredOnly: true });
  const day = localDay(home.timezone);
  return closed.map((w) => ({
    id: `week:${day(w.start)}`,
    type: 'week',
    at: w.endsAt,
    weekStart: day(w.start),
    sessions: sessions.filter((s) => s.start >= w.start && s.start < w.endsAt).length,
    piecesHeld: w.pieces,
    holdXp: w.xp,
    division: w.division,
  }));
}
