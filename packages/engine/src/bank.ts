import type { Ascent, Climb, GymConfig, LayerKey, Tier, Wall } from './types';
import { tierForGrade } from './tiers';
import { scoreLayers } from './layers';

const HOUR_MS = 3_600_000;
const TIERS: Tier[] = ['BASE', 'CORE', 'PRIME', 'APEX'];

export function controlIntegral(
  args: Parameters<typeof scoreLayers>[0] & { from: number; to: number; stepMs?: number },
): Map<LayerKey, Map<string, number>> {
  const { from, to, stepMs = HOUR_MS, ...rest } = args;
  const out = new Map<LayerKey, Map<string, number>>();
  for (let t = from; t < to; t += stepMs) {
    const dt = Math.min(stepMs, to - t);
    for (const [key, layer] of scoreLayers({ ...rest, now: t })) {
      if (layer.holder === null) continue;
      let users = out.get(key);
      if (!users) out.set(key, (users = new Map()));
      users.set(layer.holder, (users.get(layer.holder) ?? 0) + layer.heldPct * dt);
    }
  }
  return out;
}

export interface BankEvent {
  setId: string;
  tier: Tier;
  userId: string;
  xp: number;
  share: 'pool70' | 'champ30';
}

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function bankWall(args: {
  wallId: string;
  setId: string;
  endedAt: number;
  ascents: Ascent[];
  climbs: Climb[];
  walls: Wall[];
  cfg: GymConfig;
  turfStartAt: Record<string, number | null>;
  setStartedAt: number;
  /** Time-integrated control for the whole set, computed once per wall. Computed here when omitted. */
  integral?: Map<LayerKey, Map<string, number>>;
}): BankEvent[] {
  const { wallId, setId, endedAt, cfg, walls, turfStartAt, setStartedAt } = args;
  const climbs = args.climbs.filter((c) => c.setId === setId);
  const climbById = new Map(climbs.map((c) => [c.id, c]));
  const setAscents = args.ascents.filter((a) => climbById.has(a.climbId) && a.effectiveAt <= endedAt);
  const wallClimbs = climbs.filter((c) => c.wallId === wallId);
  const turfStart = turfStartAt[setId] ?? setStartedAt;
  const events: BankEvent[] = [];
  let integral = args.integral;

  for (const tier of TIERS) {
    const tierClimbs = wallClimbs.filter((c) => tierForGrade(c.grade, cfg) === tier);
    if (tierClimbs.length === 0) continue;
    const tierClimbIds = new Set(tierClimbs.map((c) => c.id));
    const pool = cfg.bank.poolPerClimb * tierClimbs.length;

    // eligibility: unique sends at this tier on this wall's climbs graded in it
    const sent = new Map<string, Set<string>>();
    for (const a of setAscents) {
      if (a.tierAtSend !== tier || !a.countsForTerritory || a.isRepeat || !tierClimbIds.has(a.climbId)) continue;
      let s = sent.get(a.userId);
      if (!s) sent.set(a.userId, (s = new Set()));
      s.add(a.climbId);
    }
    const eligible = [...sent]
      .filter(([, s]) => s.size >= cfg.bank.eligibilityPct * tierClimbs.length)
      .map(([u]) => u)
      .sort(byId);

    // champion
    const key = `${wallId}:${tier}` as LayerKey;
    let champion: string | null = null;
    integral ??= controlIntegral({
      ascents: setAscents, climbs, walls, cfg, now: endedAt, turfStartAt, from: turfStart, to: endedAt,
    });
    const users = integral.get(key);
    let best = 0;
    for (const [u, ms] of [...(users ?? [])].sort(([a], [b]) => byId(a, b))) {
      if (ms > best) {
        best = ms;
        champion = u;
      }
    }

    if (eligible.length > 0) {
      const each = Math.floor((pool * cfg.bank.sharedPct) / eligible.length);
      for (const userId of eligible) events.push({ setId, tier, userId, xp: each, share: 'pool70' });
    }
    if (champion !== null) {
      events.push({ setId, tier, userId: champion, xp: Math.floor(pool * cfg.bank.champPct), share: 'champ30' });
    }
  }
  return events;
}
