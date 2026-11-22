import type { GymConfig, Tier } from './types';
import { tierIndex } from './tiers';

export function sendPoints(
  climbTier: Tier,
  playerTier: Tier,
  isFlash: boolean,
  cfg: GymConfig,
): { points: number; kind: 'at' | 'flash' | 'stretch' | 'warmup' } {
  const c = tierIndex(climbTier);
  const p = tierIndex(playerTier);
  if (c > p) return { points: cfg.points.stretch, kind: 'stretch' };
  if (c < p) return { points: cfg.points.warmup, kind: 'warmup' };
  return isFlash
    ? { points: cfg.points.flash, kind: 'flash' }
    : { points: cfg.points.atTier, kind: 'at' };
}
