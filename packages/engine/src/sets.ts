import type { Climb, GymConfig, Tier } from './types';
import { tierForGrade } from './tiers';
import { median } from './fresh';

export function pickFeatures(climbs: Climb[], cfg: GymConfig): Partial<Record<Tier, string>> {
  const byTier = new Map<Tier, Climb[]>();
  for (const c of climbs) {
    const t = tierForGrade(c.grade, cfg);
    const list = byTier.get(t);
    if (list) list.push(c);
    else byTier.set(t, [c]);
  }
  const out: Partial<Record<Tier, string>> = {};
  for (const [tier, list] of byTier) {
    if (list.length < 3) continue;
    const mid = median(list.map((c) => c.spatialIndex));
    const hardest = Math.max(...list.map((c) => c.grade));
    const best = list
      .filter((c) => c.grade === hardest)
      .sort((a, b) => Math.abs(a.spatialIndex - mid) - Math.abs(b.spatialIndex - mid) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0];
    if (best) out[tier] = best.id;
  }
  return out;
}

export function detectReset(prevClimbIds: string[], nextClimbIds: string[], cfg: GymConfig): boolean {
  if (prevClimbIds.length === 0) return false;
  const next = new Set(nextClimbIds);
  const removed = prevClimbIds.filter((id) => !next.has(id)).length;
  return removed / prevClimbIds.length >= cfg.resetRemovedPct;
}
