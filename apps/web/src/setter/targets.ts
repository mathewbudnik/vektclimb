// The numbers behind the targets: a stepper form's weights to a stored spread, which spread applies to a wall, and
// what it expects of a plan.
import { expected, type GradeTargets, type SetterDay, type SetterRopes, type WallKind } from '@vekt/shared';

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

/** The climbs up now per grade ("0".."17"): every boulder wall's live climbs at their VEKT grade. No-grade climbs and rope walls are left out. */
export function standingOf(day: Pick<SetterDay, 'walls'>, kindOf: (wallId: string) => WallKind): Record<string, number> {
  const out: Record<string, number> = {};
  for (const w of day.walls) {
    if (kindOf(w.id) === 'rope') continue;
    for (const c of w.live) if (c.grade != null) out[c.grade] = (out[c.grade] ?? 0) + 1;
  }
  return out;
}

/** A form's weights from the climbs up now ("Use today’s spread"): each grade's count, capped at 99. */
export const spreadOf = (standing: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(standing).map(([g, n]) => [g, Math.min(99, n)]));

/** The boulders up now per grade; null while loading, 'failed' when a read failed, 'plastic' when the gym's climbs still come from Plastic. */
export type Standing = Record<string, number> | null | 'failed' | 'plastic';

/**
 * Standing for the Targets screen. It waits for the ropes read as well as the day read: without it every wall would
 * count as a boulder wall, so a ropes error fails the same as a day error.
 */
export function standingNow({ runByVekt, failed, day, ropes }: {
  runByVekt: boolean;
  failed: boolean;
  day: Pick<SetterDay, 'walls'> | undefined;
  ropes: { isPending: boolean; isError: boolean; data: SetterRopes | undefined };
}): Standing {
  if (!runByVekt) return 'plastic';
  if (failed || ropes.isError) return 'failed';
  if (!day || ropes.isPending) return null;
  return standingOf(day, (id) => ropes.data?.walls.find((w) => w.id === id)?.kind ?? 'boulder');
}
