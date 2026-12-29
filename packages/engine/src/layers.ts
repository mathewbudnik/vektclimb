import type { Ascent, Climb, GymConfig, LayerKey, LayerState, Standing, Tier, Wall } from './types';
import { bandLevel, tierForGrade } from './tiers';
import { bestTotal, handicapPoints, sendPoints, standInTier, tryOf } from './points';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function fadeMultiplier(lastActivityAt: number, now: number, cfg: GymConfig): number {
  const past = now - lastActivityAt - cfg.shieldHours * HOUR_MS;
  if (past <= 0) return 1;
  return Math.max(0, 1 - (cfg.fadePerDay * past) / DAY_MS);
}

export type ScoredSend = {
  ascent: Ascent;
  wallId: string;
  setId: string;
  tier: Tier; // the ascent's tierAtSend
  kind: 'first' | 'repeat';
  /** A comeback send: the one re-send of a climb that counts again, three weeks or more after the first. Scored as a first send, never a flash. */
  comeback?: true;
  /** first: sendPoints after the warm-up cap; repeat: 0 */
  points: number;
  /** repeat: the points this user's first send of the climb scored; first: same as points */
  firstPoints: number;
  /** effectiveAt, clamped to the turf flip */
  at: number;
};

/** One row per eligible ascent, in send order: the per-send points every territory rule reads. */
export function scoreSends(args: {
  ascents: Ascent[];
  climbs: Climb[];
  cfg: GymConfig;
  turfStartAt: Record<string, number | null>;
}): ScoredSend[] {
  const { ascents, climbs, cfg, turfStartAt } = args;
  const climbById = new Map(climbs.map((c) => [c.id, c]));

  // The stand-in tier per wall, set and player tier: climbs below a tier the wall lacks score as at-tier.
  const gradesBySet = new Map<string, number[]>();
  for (const c of climbs) {
    if (c.removed) continue;
    const k = `${c.wallId}|${c.setId}`;
    gradesBySet.set(k, [...(gradesBySet.get(k) ?? []), c.grade]);
  }
  const standInCache = new Map<string, Tier | null>();
  const standInFor = (wallId: string, setId: string, tier: Tier): Tier | null => {
    const k = `${wallId}|${setId}|${tier}`;
    if (!standInCache.has(k)) standInCache.set(k, standInTier(gradesBySet.get(`${wallId}|${setId}`) ?? [], tier, cfg));
    return standInCache.get(k)!;
  };

  const eligible = ascents
    .filter((a) => a.countsForTerritory && climbById.has(a.climbId))
    .filter((a) => turfStartAt[climbById.get(a.climbId)!.setId] !== null)
    .sort((a, b) => a.effectiveAt - b.effectiveAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const activityAt = (a: Ascent, setId: string): number => {
    const flip = turfStartAt[setId];
    return flip === undefined || flip === null ? a.effectiveAt : Math.max(a.effectiveAt, flip);
  };

  const firstPointsByClimb = new Map<string, number>(); // user|climb|set -> what the first send scored
  const firstAt = new Map<string, number>(); // user|climb|set -> when that first send was
  const cameBack = new Set<string>(); // user|climb|set whose one comeback send is spent
  const warmups = new Map<string, number>();
  const sends: ScoredSend[] = [];

  /** A counted send's points, after the warm-up cap. With the handicap there is none: scoreLayers counts only the best few. */
  const score = (a: Ascent, c: Climb, isFlash: boolean, onTry: number | null): number => {
    if (cfg.handicap) return handicapPoints(c.grade, a.levelAtSend ?? bandLevel(a.tierAtSend, cfg), onTry, cfg.handicap);
    const { points, kind } = sendPoints(tierForGrade(c.grade, cfg), a.tierAtSend, isFlash, cfg, standInFor(c.wallId, c.setId, a.tierAtSend));
    if (kind !== 'warmup') return points;
    const wk = `${a.userId}|${c.wallId}|${c.setId}`;
    const n = warmups.get(wk) ?? 0;
    warmups.set(wk, n + 1);
    return n >= cfg.points.warmupCapPerWall ? 0 : points;
  };

  for (const a of eligible) {
    const c = climbById.get(a.climbId)!;
    const dupKey = `${a.userId}|${c.id}|${c.setId}`;
    const base = { ascent: a, wallId: c.wallId, setId: c.setId, tier: a.tierAtSend, at: activityAt(a, c.setId) };
    if (a.isRepeat || firstPointsByClimb.has(dupKey)) {
      const first = firstAt.get(dupKey);
      if (first !== undefined && !cameBack.has(dupKey) && base.at - first >= cfg.comebackAfterDays * DAY_MS) {
        cameBack.add(dupKey);
        const pts = score(a, c, false, null);
        sends.push({ ...base, kind: 'first', comeback: true, points: pts, firstPoints: firstPointsByClimb.get(dupKey) ?? 0 });
        continue;
      }
      sends.push({ ...base, kind: 'repeat', points: 0, firstPoints: firstPointsByClimb.get(dupKey) ?? 0 });
      continue;
    }
    const pts = score(a, c, a.isFlash, tryOf(a.triesBefore, a.isFlash));
    firstPointsByClimb.set(dupKey, pts);
    firstAt.set(dupKey, base.at);
    sends.push({ ...base, kind: 'first', points: pts, firstPoints: pts });
  }
  return sends;
}

/** The tier of a user's latest counted send on a wall (ties on time go to the later in send order), or null if none. */
export function latestTierOn(sends: ScoredSend[], userId: string, wallId: string): Tier | null {
  let latest: ScoredSend | null = null;
  for (const s of sends) {
    if (s.ascent.userId === userId && s.wallId === wallId && (latest === null || s.at >= latest.at)) latest = s;
  }
  return latest?.tier ?? null;
}

interface Acc {
  raw: number;
  /** The sends' points that `raw` is made of. */
  best: number[];
  last: number;
  reachedAt: number;
  lastRepeatRefresh: number;
}

export function scoreLayers(args: {
  ascents: Ascent[];
  climbs: Climb[];
  walls: Wall[];
  cfg: GymConfig;
  now: number;
  turfStartAt: Record<string, number | null>;
}): Map<LayerKey, LayerState> {
  const { ascents, climbs, cfg, now, turfStartAt } = args;
  const sends = scoreSends({ ascents: ascents.filter((a) => a.effectiveAt <= now), climbs, cfg, turfStartAt });

  // layerKey -> userId -> accumulator
  const layers = new Map<LayerKey, { unit: string; users: Map<string, Acc> }>();
  for (const s of sends) {
    const key: LayerKey = s.wallId;
    const userId = s.ascent.userId;
    let l = layers.get(key);
    const acc = l?.users.get(userId);
    if (s.kind === 'first') {
      if (!l) layers.set(key, (l = { unit: s.wallId, users: new Map() }));
      if (!acc) l.users.set(userId, { raw: s.points, best: [s.points], last: s.at, reachedAt: s.at, lastRepeatRefresh: -Infinity });
      else {
        const { total, best } = bestTotal([...acc.best, s.points], cfg);
        if (s.at > acc.last) acc.last = s.at;
        if (total > acc.raw) acc.reachedAt = s.at;
        acc.raw = total;
        acc.best = best;
      }
    } else if (acc && s.at - acc.lastRepeatRefresh >= cfg.crew.repeatRefreshDays * DAY_MS) {
      // A repeat is 0 points and only refreshes fade, at most once per refresh window.
      acc.lastRepeatRefresh = s.at;
      if (s.at > acc.last) acc.last = s.at;
    }
  }

  const out = new Map<LayerKey, LayerState>();
  for (const [key, l] of layers) {
    const standings: Standing[] = [...l.users].map(([userId, acc]) => {
      const multiplier = fadeMultiplier(acc.last, now, cfg);
      return { userId, raw: acc.raw, live: acc.raw * multiplier, ...(cfg.handicap && { best: acc.best }), multiplier, lastActivityAt: acc.last, reachedAt: acc.reachedAt };
    });
    standings.sort(
      (x, y) =>
        y.live - x.live ||
        x.reachedAt - y.reachedAt ||
        (x.userId < y.userId ? -1 : x.userId > y.userId ? 1 : 0),
    );
    const top = standings[0];
    if (!top) continue;
    const sum = standings.reduce((s, x) => s + x.live, 0);
    out.set(key, {
      key,
      unit: l.unit,
      standings,
      holder: top.live > 0 ? top.userId : null,
      heldPct: sum > 0 ? top.live / sum : 0,
      contested:
        top.live > 0 &&
        standings.slice(1).some(
          (s) =>
            s.live > 0 &&
            // Only while the challenger has climbed here since the holder last did: a wall just taken, or just defended, is quiet.
            s.reachedAt > top.reachedAt &&
            top.live - s.live <= cfg.contestedWithinPoints &&
            now - s.reachedAt <= cfg.contestedWindowHours * HOUR_MS,
        ),
      fading: top.live > 0 && top.multiplier < 1,
    });
  }
  return out;
}
