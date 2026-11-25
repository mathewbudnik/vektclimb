import type { GymConfig, Tier } from './types';
import { tierForGrade, tierIndex } from './tiers';

/**
 * A wall's stand-in tier for a player (spec 2026-11-25-tier-brackets): when the wall's set has no climb
 * at the player's tier, the hardest tier below it that the wall does have. Its climbs then score as the
 * player's grade. Null when the wall has a climb at the tier, or nothing below it.
 * `grades`: the graded climbs on that wall's set.
 */
export function standInTier(grades: number[], tier: Tier, cfg: GymConfig): Tier | null {
  const p = tierIndex(tier);
  let best: Tier | null = null;
  for (const g of grades) {
    const t = tierForGrade(g, cfg);
    const i = tierIndex(t);
    if (i === p) return null;
    if (i < p && (best === null || i > tierIndex(best))) best = t;
  }
  return best;
}

export function sendPoints(
  climbTier: Tier,
  playerTier: Tier,
  isFlash: boolean,
  cfg: GymConfig,
  /** The wall's stand-in tier for this player: its climbs score as at-tier. */
  standIn: Tier | null = null,
): { points: number; kind: 'at' | 'flash' | 'stretch' | 'warmup' } {
  const c = tierIndex(climbTier);
  const p = tierIndex(playerTier);
  if (c > p) return { points: cfg.points.stretch, kind: 'stretch' };
  if (c < p && climbTier !== standIn) return { points: cfg.points.warmup, kind: 'warmup' };
  return isFlash
    ? { points: cfg.points.flash, kind: 'flash' }
    : { points: cfg.points.atTier, kind: 'at' };
}
