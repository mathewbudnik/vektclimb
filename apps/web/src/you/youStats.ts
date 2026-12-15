// The numbers and bars on the map-first You view (build step 10 of docs/plan/map-first-build-order.md).
// Pure functions over what GET /api/me/sessions and /api/me/progress return.
import { GYM_WALLS, type GymSlug } from '@vekt/shared';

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
 * How many named walls (structures in the shared wall table, such as Comp Wall or Hummingbird) at this gym the player has
 * ever sent on, from GET /api/me/progress's `wallsSent` (all-time). A wall outside the table counts for nothing.
 * Null for a gym with no structures in the table (Memorial, Katy): the view shows a dash, not a false 0.
 */
export function wallsClimbed(wallsSent: readonly { gym: GymSlug; wall: string }[], slug: GymSlug): number | null {
  const lookup = structureLookup(slug);
  if (lookup.size === 0) return null;
  const seen = new Set<string>();
  for (const w of wallsSent) {
    if (w.gym !== slug) continue;
    const name = lookup.get(w.wall.trim());
    if (name) seen.add(name);
  }
  return seen.size;
}
