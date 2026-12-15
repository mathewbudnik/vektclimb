// The numbers and bars on the map-first You view (build step 10 of docs/plan/map-first-build-order.md).
// Pure functions over what GET /api/me/sessions and /api/me/progress already return.
import { GYM_WALLS, type GymSlug, type PlayerSession } from '@vekt/shared';

export const CHART_WEEKS = 8;

export type Bar = { weekStart: string; sends: number; current: boolean; height: number };

/**
 * The last 8 weeks as bars, oldest first, the last one the current week. The worker already buckets sends by the
 * gym-local Monday week (apps/worker/src/routes/sessions.ts), so this only keeps the last 8 and scales them.
 * `height` is 0 to 1 against the busiest week; an empty week is 0 and the chart still draws a stub for it.
 */
export function weekBars(weeks: readonly { weekStart: string; sends: number }[]): Bar[] {
  const last = weeks.slice(-CHART_WEEKS);
  const top = Math.max(1, ...last.map((w) => w.sends));
  return last.map((w, i) => ({ weekStart: w.weekStart, sends: w.sends, current: i === last.length - 1, height: w.sends / top }));
}

/** Sends in the current (last) week of the series; 0 when there is no series. */
export const sendsThisWeek = (weeks: readonly { sends: number }[]): number => weeks.at(-1)?.sends ?? 0;

/** Piece names (Plastic's "Zone 15" and the shown "Comp Wall 15") and the structure's own name, to the structure. */
function structureLookup(slug: GymSlug): Map<string, string> {
  const map = new Map<string, string>();
  for (const s of GYM_WALLS[slug]?.structures ?? []) {
    map.set(s.name, s.name);
    for (const [raw, shown] of Object.entries(s.pieces)) {
      map.set(raw, s.name);
      map.set(shown, s.name);
    }
  }
  return map;
}

/**
 * How many named walls (structures in the shared wall table, such as Comp Wall or Hummingbird) have at least one send.
 * A send on a wall outside the table (a spray wall, another gym's unlisted wall) counts for nothing.
 * Climbs without a send (days of tries only) have no climbs listed, so they never count.
 */
export function wallsClimbed(sessions: readonly Pick<PlayerSession, 'gym' | 'climbs'>[]): number {
  const seen = new Set<string>();
  const lookups = new Map<GymSlug, Map<string, string>>();
  for (const s of sessions) {
    let lookup = lookups.get(s.gym);
    if (!lookup) lookups.set(s.gym, (lookup = structureLookup(s.gym)));
    for (const c of s.climbs) {
      const name = lookup.get(c.wall.trim());
      if (name) seen.add(`${s.gym}:${name}`);
    }
  }
  return seen.size;
}
