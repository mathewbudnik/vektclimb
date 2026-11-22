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
