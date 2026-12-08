// The numbers behind the targets: a stepper form's weights to a stored spread, which spread applies to a wall, and
// what it expects of a plan.
import { expected, type GradeTargets } from '@vekt/shared';

const hasWeight = (t: GradeTargets | null | undefined): t is GradeTargets => !!t && Object.values(t).some((w) => w > 0);

/** The stored spread for a form's weights: whole numbers 1 to 99 only; null when nothing is above zero. */
export function targetsOf(weights: Record<string, number>): GradeTargets | null {
  const kept = Object.entries(weights).flatMap(([g, w]) => (Math.round(w) > 0 ? [[g, Math.min(99, Math.round(w))] as const] : []));
  return kept.length ? Object.fromEntries(kept) : null;
}

/** A wall's own spread when it has one, else the gym's; null when neither has any weight. */
export const targetsFor = (own: GradeTargets | null, gym: GradeTargets | null): GradeTargets | null => (hasWeight(own) ? own : hasWeight(gym) ? gym : null);

/** What `targets` expects of `planned` (climbs per grade, "none" for no grade): scaled to the graded climbs. */
export function expectedOf(targets: GradeTargets | null, planned: Record<string, number>): Record<string, number> | null {
  const total = Object.entries(planned).reduce((sum, [k, n]) => (k === 'none' ? sum : sum + n), 0);
  return total > 0 ? expected(targets, total) : null;
}

/** How far (px) a bar's count label must rise so a target tick standing above the bar never runs through it: to 2 px over the tick. */
export const labelLift = (barPx: number, tickPx: number | null): number => (tickPx !== null && tickPx > barPx ? tickPx - barPx + 2 : 0);

/** The gym's default rotation from its text field: whole weeks, 1 to 520; null when the text is anything else. */
export function defaultWeeks(text: string): number | null {
  const n = Number(text.trim());
  return text.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= 520 ? n : null;
}
