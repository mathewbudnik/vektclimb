import type { Ascent, Climb, GymConfig, LayerKey, LayerState, Standing, Tier, Wall } from './types';
import { tierForGrade } from './tiers';
import { sendPoints, standInTier } from './points';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function layerUnitFor(
  wallId: string,
  tier: Tier,
  setId: string,
  climbs: Climb[],
  walls: Wall[],
  cfg: GymConfig,
): string {
  const n = climbs.filter((c) => c.wallId === wallId && c.setId === setId && tierForGrade(c.grade, cfg) === tier).length;
  if (n >= cfg.thinLayerMin) return wallId;
  return walls.find((w) => w.id === wallId)?.regionId ?? wallId;
}

export function fadeMultiplier(lastActivityAt: number, now: number, cfg: GymConfig): number {
  const past = now - lastActivityAt - cfg.shieldHours * HOUR_MS;
  if (past <= 0) return 1;
  return Math.max(0, 1 - (cfg.fadePerDay * past) / DAY_MS);
}

interface Acc {
  raw: number;
  last: number;
  reachedAt: number;
}

export function scoreLayers(args: {
  ascents: Ascent[];
  climbs: Climb[];
  walls: Wall[];
  cfg: GymConfig;
  now: number;
  turfStartAt: Record<string, number | null>;
}): Map<LayerKey, LayerState> {
  const { ascents, climbs, walls, cfg, now, turfStartAt } = args;
  const climbById = new Map(climbs.map((c) => [c.id, c]));
  const unitCache = new Map<string, string>();
  const unitFor = (wallId: string, tier: Tier, setId: string): string => {
    const k = `${wallId}|${tier}|${setId}`;
    let u = unitCache.get(k);
    if (u === undefined) {
      u = layerUnitFor(wallId, tier, setId, climbs, walls, cfg);
      unitCache.set(k, u);
    }
    return u;
  };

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
    .filter((a) => a.countsForTerritory && a.effectiveAt <= now && climbById.has(a.climbId))
    .filter((a) => turfStartAt[climbById.get(a.climbId)!.setId] !== null)
    .sort((a, b) => a.effectiveAt - b.effectiveAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const activityAt = (a: Ascent, setId: string): number => {
    const flip = turfStartAt[setId];
    return flip === undefined || flip === null ? a.effectiveAt : Math.max(a.effectiveAt, flip);
  };

  // layerKey -> userId -> accumulator
  const layers = new Map<LayerKey, { unit: string; tier: Tier; users: Map<string, Acc> }>();
  const touch = (key: LayerKey, unit: string, tier: Tier, userId: string, pts: number, at: number) => {
    let l = layers.get(key);
    if (!l) layers.set(key, (l = { unit, tier, users: new Map() }));
    const acc = l.users.get(userId);
    if (!acc) l.users.set(userId, { raw: pts, last: at, reachedAt: at });
    else {
      acc.raw += pts;
      if (at > acc.last) acc.last = at;
      if (pts > 0) acc.reachedAt = at;
    }
  };

  const scored = new Set<string>();
  const warmups = new Map<string, number>();
  const repeats: { a: Ascent; wallId: string; setId: string }[] = [];

  for (const a of eligible) {
    const c = climbById.get(a.climbId)!;
    const dupKey = `${a.userId}|${c.id}|${c.setId}`;
    if (a.isRepeat || scored.has(dupKey)) {
      repeats.push({ a, wallId: c.wallId, setId: c.setId });
      continue;
    }
    scored.add(dupKey);
    const unit = unitFor(c.wallId, a.tierAtSend, c.setId);
    const key = `${unit}:${a.tierAtSend}` as LayerKey;
    const { points, kind } = sendPoints(tierForGrade(c.grade, cfg), a.tierAtSend, a.isFlash, cfg, standInFor(c.wallId, c.setId, a.tierAtSend));
    let pts = points;
    if (kind === 'warmup') {
      const wk = `${a.userId}|${c.wallId}|${c.setId}`;
      const n = warmups.get(wk) ?? 0;
      warmups.set(wk, n + 1);
      if (n >= cfg.points.warmupCapPerWall) pts = 0;
    }
    touch(key, unit, a.tierAtSend, a.userId, pts, activityAt(a, c.setId));
  }

  // Repeats: 0 points, activity only where the user already has a standing.
  for (const { a, wallId, setId } of repeats) {
    const unit = unitFor(wallId, a.tierAtSend, setId);
    const key = `${unit}:${a.tierAtSend}` as LayerKey;
    if (layers.get(key)?.users.has(a.userId)) {
      touch(key, unit, a.tierAtSend, a.userId, 0, activityAt(a, setId));
    }
  }

  const out = new Map<LayerKey, LayerState>();
  for (const [key, l] of layers) {
    const standings: Standing[] = [...l.users].map(([userId, acc]) => {
      const multiplier = fadeMultiplier(acc.last, now, cfg);
      return { userId, raw: acc.raw, live: acc.raw * multiplier, multiplier, lastActivityAt: acc.last, reachedAt: acc.reachedAt };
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
    const second = standings[1];
    out.set(key, {
      key,
      unit: l.unit,
      tier: l.tier,
      standings,
      holder: top.live > 0 ? top.userId : null,
      heldPct: sum > 0 ? top.live / sum : 0,
      contested: top.live > 0 && !!second && second.live >= (1 - cfg.contestedWithin) * top.live,
      fading: top.live > 0 && top.multiplier < 1,
    });
  }
  return out;
}
