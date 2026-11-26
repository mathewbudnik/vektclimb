// Areas and the gym: who holds each cluster of walls, and the whole gym, in one tier.
// A wall counts for the side of its layer's holder (a pooled wall for its region layer's holder).
// The most walls holds. A tie for first stays with whoever held it (`prev`), otherwise it goes to the side
// whose earliest-held wall was reached first: ties never take territory (owner decision, 2026-11-22).
import type { LayerState, Tier, Wall } from './types';

export type Territory = {
  tier: Tier;
  areas: Array<{ regionId: string; name: string; holder: string | null; ranked: string[]; counts: Record<string, number>; open: number }>;
  gym: { holder: string | null; counts: Record<string, number>; endsAt: number };
};

type Held = { side: string; at: number };

/**
 * Every side holding a wall, best first: most walls; among the sides tied for the top count the previous
 * holder first; then the earliest-held wall's reachedAt; then the lower id. `ranked[0]` is the holder.
 */
function rank(counts: Record<string, number>, earliest: Map<string, number>, prevHolder: string | undefined, sideOf: (userId: string) => string): string[] {
  const sides = Object.keys(counts).filter((s) => counts[s]! > 0);
  const top = Math.max(0, ...sides.map((s) => counts[s]!));
  // The previous holder may be stored as a user id that has since joined a crew: its crew keeps the tie.
  const prevSide = prevHolder === undefined ? undefined : sides.includes(prevHolder) ? prevHolder : sideOf(prevHolder);
  const keeps = (s: string) => s === prevSide && counts[s] === top;
  return sides.sort(
    (a, b) =>
      counts[b]! - counts[a]! ||
      Number(keeps(b)) - Number(keeps(a)) ||
      (earliest.get(a) ?? Infinity) - (earliest.get(b) ?? Infinity) ||
      (a < b ? -1 : a > b ? 1 : 0),
  );
}

/** Weekly XP for the first three sides of an area's ranking. */
const ZONE_PODIUM_XP = [30, 20, 10] as const;

export function zonePodium(area: { ranked: string[] }): Array<{ side: string; place: 1 | 2 | 3; xp: 30 | 20 | 10 }> {
  return area.ranked.slice(0, 3).map((side, i) => ({ side, place: (i + 1) as 1 | 2 | 3, xp: ZONE_PODIUM_XP[i]! }));
}

export function territorySummary(args: {
  layers: LayerState[];
  walls: Wall[];
  regions: Array<{ id: string; name: string; wallIds: string[] }>;
  sideOf: (userId: string) => string;
  prev: Map<string, string>;
  tier: Tier;
  /** `yyyy-mm` in the gym's zone, for the gym's prev key. */
  month: string;
  monthEndsAt: number;
}): Territory {
  const { layers, walls, regions, sideOf, prev, tier, month, monthEndsAt } = args;
  const layerOf = new Map(layers.filter((l) => l.tier === tier).map((l) => [l.unit, l]));
  const regionOf = new Map(walls.map((w) => [w.id, w.regionId]));

  const heldBy = (wallId: string): Held | null => {
    const l = layerOf.get(wallId) ?? (regionOf.get(wallId) ? layerOf.get(regionOf.get(wallId)!) : undefined);
    if (!l?.holder) return null;
    const at = l.standings.find((s) => s.userId === l.holder)?.reachedAt ?? Infinity;
    return { side: sideOf(l.holder), at };
  };

  const tally = (wallIds: string[]) => {
    const counts: Record<string, number> = {};
    const earliest = new Map<string, number>();
    let open = 0;
    for (const id of wallIds) {
      const h = heldBy(id);
      if (!h) {
        open++;
        continue;
      }
      counts[h.side] = (counts[h.side] ?? 0) + 1;
      earliest.set(h.side, Math.min(earliest.get(h.side) ?? Infinity, h.at));
    }
    return { counts, earliest, open };
  };

  const areas = regions.map((r) => {
    const t = tally(r.wallIds);
    const ranked = rank(t.counts, t.earliest, prev.get(`area:${r.id}:${tier}`), sideOf);
    return { regionId: r.id, name: r.name, holder: ranked[0] ?? null, ranked, counts: t.counts, open: t.open };
  });
  const g = tally(walls.map((w) => w.id));
  return { tier, areas, gym: { holder: rank(g.counts, g.earliest, prev.get(`gym:${tier}:${month}`), sideOf)[0] ?? null, counts: g.counts, endsAt: monthEndsAt } };
}

/** Wall-clock parts of an instant in a zone. */
export function partsIn(ms: number, timeZone: string) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
  return { y: p.year!, m: p.month!, d: p.day!, h: p.hour!, mi: p.minute!, s: p.second! };
}

/** The instant at which a zone's wall clock reads midnight on y-m-d (m is 1-based; d may overflow the month). */
export function localMidnight(y: number, m: number, d: number, timeZone: string): number {
  const wall = Date.UTC(y, m - 1, d);
  let guess = wall;
  for (let i = 0; i < 3; i++) {
    const p = partsIn(guess, timeZone);
    guess += wall - Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  }
  return guess;
}

/** The instant at which a zone's wall clock reads midnight on y-m-1 (m is 1-based). */
function midnightOfFirst(y: number, m: number, timeZone: string): number {
  return localMidnight(y, m, 1, timeZone);
}

/**
 * The calendar month containing `now` in the gym's zone (`gyms.timezone`): its `yyyy-mm` key, the
 * instant it ends and the zone used. A zone name the runtime doesn't know falls back to UTC, logged.
 */
export function monthOf(now: number, timeZone: string): { key: string; endsAt: number; zone: string } {
  let zone = timeZone;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
  } catch {
    console.warn(`monthOf: unknown time zone "${timeZone}", using UTC`);
    zone = 'UTC';
  }
  const { y, m } = partsIn(now, zone);
  return { zone, key: `${y}-${String(m).padStart(2, '0')}`, endsAt: midnightOfFirst(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, zone) };
}
