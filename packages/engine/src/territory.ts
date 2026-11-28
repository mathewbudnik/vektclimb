// Areas and the gym: who holds each cluster of walls, and the whole gym, in one tier.
// A wall counts for the side of its layer's holder (a pooled wall for its region layer's holder).
// The most walls holds. A tie for first stays with whoever held it (`prev`), otherwise it goes to the side
// whose earliest-held wall was reached first: ties never take territory (owner decision, 2026-11-22).
import type { ScoredSend } from './layers';
import type { LayerKey, LayerState, Tier, Wall } from './types';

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

/** Weekly XP for the first three climbers of a section. */
const SECTION_PODIUM_XP = [30, 20, 10] as const;

/**
 * The weekly podium of each section at one tier: climbers ranked by the points of their first sends in
 * [weekStart, endsAt) on the section's walls, each scaled by their fade multiplier on that wall's layer at
 * `endsAt`. Points above zero are needed to place, so a repeat or an idle climber never does. Ties go to the
 * earlier last scoring send, then the lower userId.
 */
export function sectionPodium(args: {
  sends: ScoredSend[];
  layers: Map<LayerKey, LayerState>;
  regions: Array<{ id: string; wallIds: string[] }>;
  tier: Tier;
  weekStart: number;
  endsAt: number;
}): Array<{ regionId: string; userId: string; place: 1 | 2 | 3; xp: 30 | 20 | 10; points: number }> {
  const { sends, layers, regions, tier, weekStart, endsAt } = args;
  const out: Array<{ regionId: string; userId: string; place: 1 | 2 | 3; xp: 30 | 20 | 10; points: number }> = [];
  for (const region of regions) {
    const walls = new Set(region.wallIds);
    const scored = new Map<string, { points: number; lastAt: number }>();
    for (const s of sends) {
      const sentAt = s.ascent.effectiveAt;
      if (s.kind !== 'first' || s.points <= 0 || s.tier !== tier || !walls.has(s.wallId) || sentAt < weekStart || sentAt >= endsAt) continue;
      const userId = s.ascent.userId;
      const multiplier = layers.get(`${s.wallId}:${tier}`)?.standings.find((st) => st.userId === userId)?.multiplier ?? 1;
      const acc = scored.get(userId) ?? { points: 0, lastAt: -Infinity };
      acc.points += s.points * multiplier;
      acc.lastAt = Math.max(acc.lastAt, s.at);
      scored.set(userId, acc);
    }
    [...scored]
      .filter(([, v]) => v.points > 0)
      .sort(([ua, a], [ub, b]) => b.points - a.points || a.lastAt - b.lastAt || (ua < ub ? -1 : ua > ub ? 1 : 0))
      .slice(0, 3)
      .forEach(([userId, v], i) => out.push({ regionId: region.id, userId, place: (i + 1) as 1 | 2 | 3, xp: SECTION_PODIUM_XP[i]!, points: v.points }));
  }
  return out;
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

  const heldBy = (wallId: string): Held | null => {
    const l = layerOf.get(wallId);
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
const formatters = new Map<string, Intl.DateTimeFormat>();
export function partsIn(ms: number, timeZone: string) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    formatters.set(timeZone, f);
  }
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
