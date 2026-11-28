// The "This week" numbers at the top of Profile (Strava's You tab: progress summary first).
// The week comes from the server's own week list, never the phone's clock, so it matches the weekly line.
import type { Sessions } from '@vekt/shared';

export type WeekTotals = { sends: number; flashes: number; sessions: number };

export function thisWeek(data: Sessions): WeekTotals {
  const start = data.weeks[data.weeks.length - 1]?.weekStart;
  const mine = start ? data.sessions.filter((s) => s.day >= start) : [];
  return {
    sends: mine.reduce((n, s) => n + s.sends, 0),
    flashes: mine.reduce((n, s) => n + s.flashes, 0),
    sessions: mine.length,
  };
}
