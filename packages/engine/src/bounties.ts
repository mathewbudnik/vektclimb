import type { GymConfig, Tier } from './types';

const DAY_MS = 86_400_000;
const MIN_SET_AGE_DAYS = 3;

export type BountyPick = {
  id: string;
  tier: Tier;
  kind: 'hold' | 'climb';
  slot: 'h1' | 'h2' | 'c1' | 'c2';
  wallId: string;
  climbId: string | null;
  sealed: boolean;
  rewardXp: number;
  shareXp: number;
};

type BountyCfg = GymConfig['bounties'];

type PickArgs = {
  gymId: string;
  weekStart: number;
  now: number;
  cfg: GymConfig;
  walls: Array<{ id: string; fresh: boolean }>;
  climbs: Array<{ id: string; wallId: string; tier: Tier; setStartedAt: number; sends: number; styles: string[] }>;
  layers: Array<{ wallId: string; holder: string | null; top: number; second: number }>;
  lastWeekSends: Array<{ wallId: string; tier: Tier; sends: number }>;
};

const HOLD_SLOTS = ['h1', 'h2'] as const;
const CLIMB_SLOTS = ['c1', 'c2'] as const;

/** Deterministic 0-1 generator: FNV-1a string hash feeding mulberry32. */
export function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function drawMystery(rand: () => number, draw: BountyCfg['mysteryDraw']): number {
  const total = draw.reduce((sum, d) => sum + d.weight, 0);
  const roll = rand() * total;
  let acc = 0;
  for (const d of draw) {
    acc += d.weight;
    if (roll < acc) return d.xp;
  }
  return draw[draw.length - 1]!.xp;
}

export function fullOrShare(fullsWonThisWeek: number, fullAlreadyTaken: boolean, cfg: GymConfig): 'full' | 'share' {
  return fullAlreadyTaken || fullsWonThisWeek >= cfg.bounties.claimCapPerWeek ? 'share' : 'full';
}

/** Stable order: `rank` first, then a seeded shuffle key so equal candidates don't always tie the same way. */
function sortWithTieBreak<T extends { id: string }>(items: T[], seed: string, rank: (item: T) => number[]): T[] {
  const keyed = items.map((item) => ({ item, rank: rank(item), tie: seededRandom(`${seed}:${item.id}`)() }));
  keyed.sort((a, b) => {
    for (let i = 0; i < a.rank.length; i++) {
      if (a.rank[i] !== b.rank[i]) return a.rank[i]! - b.rank[i]!;
    }
    return a.tie - b.tie;
  });
  return keyed.map((k) => k.item);
}

/** `taken`: walls an earlier band already picked this week; one wall is one hold bounty, since it has one holder. */
function pickHoldWalls(args: PickArgs, tier: Tier, seed: string, taken: Set<string>): string[] {
  const { walls, layers, lastWeekSends, cfg } = args;
  const freshIds = new Set(walls.filter((w) => w.fresh).map((w) => w.id));
  const sendsByWall = new Map(lastWeekSends.filter((s) => s.tier === tier).map((s) => [s.wallId, s.sends]));
  // A wall is a candidate for every band it has a climb in; whoever holds the wall is its holder.
  const wallsInBand = new Set(args.climbs.filter((c) => c.tier === tier).map((c) => c.wallId));
  const candidates = layers
    .filter((l) => wallsInBand.has(l.wallId) && !freshIds.has(l.wallId) && !taken.has(l.wallId))
    .map((l) => ({
      id: l.wallId,
      contested: l.holder !== null && l.top > 0 && l.second >= l.top / 2,
      sends: sendsByWall.get(l.wallId) ?? 0,
    }));
  const ranked = sortWithTieBreak(candidates, seed, (c) => [c.contested ? 0 : 1, -c.sends]);
  return ranked.slice(0, Math.min(cfg.bounties.holdPerTier, HOLD_SLOTS.length)).map((c) => c.id);
}

function pickClimbs(args: PickArgs, tier: Tier, seed: string) {
  const { climbs, now, cfg } = args;
  const cutoff = now - MIN_SET_AGE_DAYS * DAY_MS;
  const candidates = climbs.filter((c) => c.tier === tier && c.setStartedAt <= cutoff);
  const ranked = sortWithTieBreak(candidates, seed, (c) => [c.sends]);
  const limit = Math.min(cfg.bounties.climbPerTier, CLIMB_SLOTS.length);
  const picked: typeof ranked = [];
  for (const climb of ranked) {
    if (picked.length >= limit) break;
    if (picked.some((p) => p.wallId === climb.wallId)) continue;
    picked.push(climb);
  }
  // Too few walls: fill the remaining slots with the next-ranked climbs on walls already used.
  for (const climb of ranked) {
    if (picked.length >= limit) break;
    if (!picked.includes(climb)) picked.push(climb);
  }
  // Different walls come first; among them, prefer a second climb whose locked styles differ from the first.
  const first = ranked[0];
  if (limit > 1 && first && first.styles.length > 0) {
    const others = ranked.filter((c) => c.wallId !== first.wallId);
    const differing = others.find((c) => c.styles.length === 0 || !c.styles.some((s) => first.styles.includes(s)));
    if (differing) return [first, differing];
  }
  return picked;
}

export function pickBounties(args: PickArgs): BountyPick[] {
  const { gymId, weekStart, cfg } = args;
  const seed = `${gymId}:${weekStart}`;
  const out: BountyPick[] = [];
  const holdWalls = new Set<string>();

  for (const { tier } of cfg.tierBands) {
    const tierSeed = `${seed}:${tier}`;
    const idOf = (slot: BountyPick['slot']) => `${gymId}:${weekStart}:${tier}:${slot}`;

    pickHoldWalls(args, tier, `${tierSeed}:hold`, holdWalls).forEach((wallId, i) => {
      holdWalls.add(wallId);
      const slot = HOLD_SLOTS[i]!;
      out.push({
        id: idOf(slot), tier, kind: 'hold', slot, wallId, climbId: null,
        sealed: false, rewardXp: cfg.bounties.holdXp, shareXp: 0,
      });
    });

    const climbs = pickClimbs(args, tier, `${tierSeed}:climb`);
    const rand = seededRandom(`${tierSeed}:sealed`);
    const sealedIndex = Math.floor(rand() * climbs.length);
    climbs.forEach((climb, i) => {
      const slot = CLIMB_SLOTS[i]!;
      const sealed = i === sealedIndex;
      out.push({
        id: idOf(slot), tier, kind: 'climb', slot, wallId: climb.wallId, climbId: climb.id,
        sealed, rewardXp: sealed ? drawMystery(rand, cfg.bounties.mysteryDraw) : cfg.bounties.climbXp,
        shareXp: cfg.bounties.shareXp,
      });
    });
  }
  return out;
}
