// A head setter's target grade spread: whole-number weights per grade ("0".."17" are V0..V17), scaled to a plan's size.
import { z } from 'zod';

export const GradeTargetsSchema = z.record(z.string().regex(/^([0-9]|1[0-7])$/), z.number().int().min(0).max(99));
export type GradeTargets = z.infer<typeof GradeTargetsSchema>;

const GRADES = Array.from({ length: 18 }, (_, g) => g);

/** The climbs each targeted grade should get out of `total`, each grade rounded on its own; null when no weight is set. */
export function expected(targets: GradeTargets | null, total: number): Record<string, number> | null {
  const sum = targets ? Object.values(targets).reduce((a, w) => a + w, 0) : 0;
  if (!targets || sum === 0) return null;
  return Object.fromEntries(Object.entries(targets).filter(([, w]) => w > 0).map(([g, w]) => [g, Math.round((total * w) / sum)]));
}

/**
 * Grades where the plan is two or more climbs off the targets, by grade. `planned` is keyed "0".."17"; other keys
 * (a "none" for climbs with no grade) are left out of the comparison and of the total.
 */
export function gaps(targets: GradeTargets | null, planned: Record<string, number>): { grade: number; diff: number; text: string }[] {
  const total = GRADES.reduce((a, g) => a + (planned[g] ?? 0), 0);
  const want = total > 0 ? expected(targets, total) : null;
  if (!want) return [];
  return GRADES.flatMap((grade) => {
    const diff = (planned[grade] ?? 0) - (want[grade] ?? 0);
    if (Math.abs(diff) < 2) return [];
    return [{ grade, diff, text: `${Math.abs(diff)} ${diff < 0 ? 'short' : 'over'} at V${grade}` }];
  });
}
