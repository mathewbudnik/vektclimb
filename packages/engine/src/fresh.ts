import type { GymConfig } from './types';

const HOUR_MS = 3_600_000;

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

export function freshTarget(recentFirst72hCounts: number[], cfg: GymConfig): number {
  if (recentFirst72hCounts.length === 0) return cfg.fresh.minTarget;
  return Math.max(cfg.fresh.minTarget, Math.round(cfg.fresh.medianFactor * median(recentFirst72hCounts)));
}

export function isFreshComplete(
  progress: number,
  target: number,
  setStartedAt: number,
  now: number,
  cfg: GymConfig,
): boolean {
  return progress >= target || now - setStartedAt >= cfg.fresh.autoCompleteHours * HOUR_MS;
}
