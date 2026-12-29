import type { GymConfig, Tier } from './types';

const ORDER: Tier[] = ['BASE', 'CORE', 'PRIME', 'APEX'];
const DAY_MS = 86_400_000;

export function tierIndex(t: Tier): 0 | 1 | 2 | 3 {
  return ORDER.indexOf(t) as 0 | 1 | 2 | 3;
}

export function tierForGrade(grade: number, cfg: GymConfig): Tier {
  for (const b of cfg.tierBands) {
    if (grade >= b.min && (b.max === null || grade <= b.max)) return b.tier;
  }
  return grade < 0 ? 'BASE' : 'APEX';
}

/** "V5"/"v5"->5, "VIntro"->0, "V4-6"/"V4–6"->4 (lower bound), "v5 (solid)"->5, else null. */
export function parseGrade(label: string): number | null {
  const s = label.trim();
  if (/^vintro\b/i.test(s)) return 0;
  const m = /^v(\d+)/i.exec(s);
  return m ? Number(m[1]) : null;
}

export function placeTier(
  sends: { grade: number; at: number }[],
  now: number,
  cfg: GymConfig,
): { tier: Tier; provisional: boolean } {
  const { nth, windowDays } = cfg.placement;
  const since = now - windowDays * DAY_MS;
  const grades = sends
    .filter((s) => s.at >= since)
    .map((s) => s.grade)
    .sort((a, b) => b - a);
  const g = grades[nth - 1];
  if (g === undefined) return { tier: 'BASE', provisional: true };
  return { tier: tierForGrade(g, cfg), provisional: false };
}

/**
 * A climber's V grade for the handicap: their nth-hardest send in the placement window (the easiest, with fewer than n), and never
 * under the band they are placed in, so its demotion lock holds here too.
 */
export function climberLevel(sends: { grade: number; at: number }[], tier: Tier, now: number, cfg: GymConfig): number {
  const { nth, windowDays } = cfg.placement;
  const grades = sends.filter((s) => s.at >= now - windowDays * DAY_MS).map((s) => s.grade).sort((a, b) => b - a);
  const floor = cfg.tierBands.find((b) => b.tier === tier)?.min ?? 0;
  return Math.max(floor, grades[Math.min(nth, grades.length) - 1] ?? 0);
}

/** The V grade a band stands for, for a send saved before the climber's own was kept: its middle, or its start when it has no top. */
export function bandLevel(tier: Tier, cfg: GymConfig): number {
  const b = cfg.tierBands.find((x) => x.tier === tier);
  return b ? Math.floor((b.min + (b.max ?? b.min)) / 2) : 0;
}

export function applyDemotionLock(
  prev: { tier: Tier; promotedAt: number } | null,
  next: Tier,
  now: number,
  cfg: GymConfig,
): { tier: Tier; promotedAt: number } {
  if (!prev) return { tier: next, promotedAt: now };
  const p = tierIndex(prev.tier);
  const n = tierIndex(next);
  if (n > p) return { tier: next, promotedAt: now };
  if (n === p) return prev;
  if (now - prev.promotedAt < cfg.placement.demotionLockDays * DAY_MS) return prev;
  return { tier: next, promotedAt: prev.promotedAt };
}
