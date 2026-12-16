// The gym curve: the boulders up now per grade, with the line the gym's targets draw across the grades, and one quiet
// line underneath naming the grades two or more off (owner, 2026-12-16: the red list under the chart was clutter).
// `segments` splits each bar into the colours set at that grade (Reports).
import { gaps, type GradeTargets } from '@vekt/shared';
import { SpreadChart, type Segment } from './SpreadChart';
import { expectedOf } from './targets';

/** "Short at V0, V4 · over at V3", or "On target." when no grade is two or more off. */
export function offLine(targets: GradeTargets | null, standing: Record<string, number>): string {
  const off = gaps(targets, standing);
  const short = off.filter((g) => g.diff < 0).map((g) => `V${g.grade}`);
  const over = off.filter((g) => g.diff > 0).map((g) => `V${g.grade}`);
  if (!short.length && !over.length) return 'On target.';
  return [short.length ? `Short at ${short.join(', ')}` : null, over.length ? `${short.length ? 'over' : 'Over'} at ${over.join(', ')}` : null].filter(Boolean).join(' · ');
}

export function GymCurve({ standing, targets, segments = null }: { standing: Record<string, number>; targets: GradeTargets | null; segments?: Record<string, Segment[]> | null }) {
  if (!Object.values(standing).some((n) => n > 0)) return <p className="text-[15px] text-fg-muted">No boulders are up right now.</p>;
  const want = expectedOf(targets, standing);
  // A targeted grade with nothing up still gets a column (and its point on the line): the chart only draws grades it is given past V10.
  const shown = { ...Object.fromEntries(Object.keys(want ?? {}).map((g) => [g, 0])), ...standing };
  return (
    <div className="flex flex-col gap-2">
      <SpreadChart planned={shown} expected={want} segments={segments} curve />
      {want && <p className="text-[14px] text-fg-muted">{offLine(targets, standing)}</p>}
    </div>
  );
}
