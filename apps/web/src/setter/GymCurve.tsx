// The gym curve: the boulders up now per grade, with a tick where the gym's targets say each grade should be, and the
// grades two or more off underneath.
import { gaps, type GradeTargets } from '@vekt/shared';
import { GapLines, SpreadChart } from './SpreadChart';
import { expectedOf } from './targets';

export function GymCurve({ standing, targets }: { standing: Record<string, number>; targets: GradeTargets | null }) {
  if (!Object.values(standing).some((n) => n > 0)) return <p className="text-[15px] text-fg-muted">No boulders are up right now.</p>;
  const want = expectedOf(targets, standing);
  // A targeted grade with nothing up still gets a column (and its tick): the chart only draws grades it is given past V10.
  const shown = { ...Object.fromEntries(Object.keys(want ?? {}).map((g) => [g, 0])), ...standing };
  return (
    <div className="flex flex-col gap-2">
      <SpreadChart planned={shown} expected={want} />
      {want && (gaps(targets, standing).length ? <GapLines targets={targets} planned={standing} /> : <p className="text-[14px] text-fg-muted">On target.</p>)}
    </div>
  );
}
