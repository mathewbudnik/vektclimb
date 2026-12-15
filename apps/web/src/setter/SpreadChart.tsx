// The climbs-per-grade chart: one bar per grade V0 to V10 (more when a higher grade is planned), then no grade, with the
// count on top of each bar and its grade underneath. `expected` draws a tick where a target says the bar should reach.

import { gaps, gradeLabelOf, type GradeTargets, type WallKind } from '@vekt/shared';
import { labelLift } from './targets';

type Props = {
  planned: Record<string, number>;
  expected?: Record<string, number> | null;
  /** A shorter chart, for a header. */
  compact?: boolean;
  /** Route grades (round 3): bars from the easiest to the hardest planned, labelled without the "5." ("10a"). */
  kind?: WallKind;
};

/** A route grade short enough for a bar: "5.10a" is "10a", "5.Intro" is "In". */
const shortRope = (k: string) => (k === 'none' ? '?' : gradeLabelOf(Number(k), 'rope').replace(/^5\./, '').replace('Intro', 'In'));

export function SpreadChart({ planned, expected = null, compact = false, kind = 'boulder' }: Props) {
  const graded = Object.keys(planned).filter((k) => k !== 'none').map(Number);
  const top = kind === 'rope' ? Math.max(0, ...graded) : Math.max(10, ...graded);
  const bottom = kind === 'rope' && graded.length ? Math.min(...graded) : 0;
  const keys = [...Array.from({ length: top - bottom + 1 }, (_, g) => String(g + bottom)), ...(planned.none ? ['none'] : [])];
  const long = (k: string) => (k === 'none' ? 'no grade' : gradeLabelOf(Number(k), kind));
  const max = Math.max(1, ...Object.values(planned), ...Object.values(expected ?? {}));
  const room = compact ? 44 : 72;
  const px = (n: number) => Math.round((n / max) * room);
  return (
    <div className={`flex items-end gap-1 ${compact ? 'h-[88px]' : 'h-32'}`} role="img" aria-label={`Climbs per grade: ${keys.filter((k) => planned[k]).map((k) => `${long(k)} ${planned[k]}`).join(', ') || 'none yet'}`}>
      {keys.map((k) => {
        const bar = planned[k] ? Math.max(6, px(planned[k] ?? 0)) : 2;
        const tick = expected?.[k] ? px(expected[k] ?? 0) : null;
        return (
          <div key={k} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[12px] font-semibold tabular-nums" style={{ marginBottom: labelLift(bar, tick) }}>{planned[k] ?? ''}</span>
            <div className={`w-full rounded-t ${planned[k] ? 'bg-fg' : 'bg-white/[0.1]'}`} style={{ height: `${bar}px` }} />
            {tick !== null && <div className="absolute inset-x-0 h-0.5 bg-ink-vermilion-text" style={{ bottom: `${tick + 18}px` }} aria-hidden="true" />}
            <span className="text-[11px] text-fg-muted">{kind === 'rope' ? shortRope(k) : k === 'none' ? 'V?' : `V${k}`}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Where a plan is two or more climbs off the targets, one line each ("2 short at V4"). Nothing when there are no targets or no gaps. */
export function GapLines({ targets, planned }: { targets: GradeTargets | null; planned: Record<string, number> }) {
  const found = gaps(targets, planned);
  if (found.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]" aria-label="Against the targets">
      {found.map((g) => (
        <li key={g.grade} className={g.diff < 0 ? 'font-semibold text-ink-vermilion-text' : 'text-fg-muted'}>{g.text}</li>
      ))}
    </ul>
  );
}
