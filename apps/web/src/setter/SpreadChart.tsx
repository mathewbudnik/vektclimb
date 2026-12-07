// The climbs-per-grade chart: one bar per grade V0 to V10 (more when a higher grade is planned), then no grade, with the
// count on top of each bar and its grade underneath. `expected` draws a tick where a target says the bar should reach.

import { gaps, type GradeTargets } from '@vekt/shared';
import { labelLift } from './targets';

type Props = {
  planned: Record<string, number>;
  expected?: Record<string, number> | null;
  /** A shorter chart, for a header. */
  compact?: boolean;
};

export function SpreadChart({ planned, expected = null, compact = false }: Props) {
  const top = Math.max(10, ...Object.keys(planned).filter((k) => k !== 'none').map(Number));
  const keys = [...Array.from({ length: top + 1 }, (_, g) => String(g)), ...(planned.none ? ['none'] : [])];
  const max = Math.max(1, ...Object.values(planned), ...Object.values(expected ?? {}));
  const room = compact ? 44 : 72;
  const px = (n: number) => Math.round((n / max) * room);
  return (
    <div className={`flex items-end gap-1 ${compact ? 'h-[88px]' : 'h-32'}`} role="img" aria-label={`Climbs per grade: ${keys.filter((k) => planned[k]).map((k) => `${k === 'none' ? 'no grade' : `V${k}`} ${planned[k]}`).join(', ') || 'none yet'}`}>
      {keys.map((k) => {
        const bar = planned[k] ? Math.max(6, px(planned[k] ?? 0)) : 2;
        const tick = expected?.[k] ? px(expected[k] ?? 0) : null;
        return (
          <div key={k} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[12px] font-semibold tabular-nums" style={{ marginBottom: labelLift(bar, tick) }}>{planned[k] ?? ''}</span>
            <div className={`w-full rounded-t ${planned[k] ? 'bg-fg' : 'bg-hair'}`} style={{ height: `${bar}px` }} />
            {tick !== null && <div className="absolute inset-x-0 h-0.5 bg-ink-vermilion-text" style={{ bottom: `${tick + 18}px` }} aria-hidden="true" />}
            <span className="text-[11px] text-fg-muted">{k === 'none' ? 'V?' : `V${k}`}</span>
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
