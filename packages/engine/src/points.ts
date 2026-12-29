import type { GymConfig, Handicap, Tier } from './types';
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

/** Which try a send was; null when it is not known (no tries counted, and not a flash). */
export function tryOf(triesBefore: number | null | undefined, isFlash: boolean): number | null {
  return triesBefore ? triesBefore + 1 : isFlash ? 1 : null;
}

/**
 * A send's points under the handicap. A climb more than one grade above the climber counts as if they climbed one grade
 * below it, so a climber whose grade is not known yet is not paid a fortune for their first sends.
 * `onTry`: which try it was (tryOf); null adds no bonus.
 */
export function handicapPoints(climbGrade: number, level: number, onTry: number | null, h: Handicap): number {
  const l = Math.max(level, climbGrade - 1);
  return Math.max(h.floor, Math.round((h.base + h.perGrade * climbGrade - h.perLevel * l) / h.step) * h.step) + (onTry === null ? 0 : (h.onTry[onTry - 1] ?? 0));
}

/** What a climber's sends on a wall add up to: the best few under the handicap, all of them without it. */
export function bestTotal(points: number[], cfg: Pick<GymConfig, 'handicap'>): { total: number; best: number[] } {
  const best = [...points].sort((a, b) => b - a).slice(0, cfg.handicap?.best);
  return { total: best.reduce((a, b) => a + b, 0), best };
}
