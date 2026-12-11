// Plan a day: a zone's card when the gym has a curve. The zone's climbs come filled from the curve (autoPlan); the
// colour × grade grid (children) opens on "Change counts", and an edit there makes the card "Edited" until refilled.
import type { ReactNode } from 'react';
import { gaps, gradeLabelOf, type GradeTargets, type SetterColor } from '@vekt/shared';
import { pill } from '../../design/pill';
import type { DayWall } from '../board/board';
import { nClimbs } from '../grades';
import { prefillOf, type Counts } from '../plan';
import { GradeDot } from '../Swatch';
import { joinNames } from '../wallList';

export const MIN_CLIMBS = 1;
export const MAX_CLIMBS = 40;

/** "Refills V4 (3 short), V5 and V7.": the grades this zone got that the gym was short of, by grade. */
export function reasonLine(counts: Counts, need: Record<string, number>): string {
  const got = new Set(Object.values(counts).flatMap((row) => Object.entries(row).filter(([, n]) => n > 0).map(([g]) => g)));
  const short = Object.keys(need)
    .filter((g) => need[g]! > 0 && got.has(g))
    .sort((a, b) => Number(a) - Number(b))
    .map((g) => `${gradeLabelOf(Number(g), 'boulder')}${need[g]! >= 2 ? ` (${need[g]} short)` : ''}`);
  return short.length ? `Refills ${joinNames(short)}.` : 'The gym is on its curve. These follow its shape.';
}

/** "Gym after this day: on target." or the gaps the day leaves ("2 short at V9"). */
export function afterLine(targets: GradeTargets | null, after: Record<string, number>): string {
  const off = gaps(targets, after).map((x) => x.text);
  return `Gym after this day: ${off.length ? joinNames(off) : 'on target'}.`;
}

const cells = (c: Counts) =>
  Object.entries(c)
    .flatMap(([colorId, row]) => Object.entries(row).filter(([, n]) => n > 0).map(([g, n]) => `${colorId}|${g}|${n}`))
    .sort()
    .join(',');

/** A hand-entered card's mark: "Already planned" while it still holds its saved plan, "Edited" once its counts changed. */
export function markOf(wall: DayWall, counts: Counts): 'Already planned' | 'Edited' {
  const saved = wall.set?.status === 'pending' || Boolean(wall.otherPending);
  return saved && cells(counts) === cells(prefillOf(wall)) ? 'Already planned' : 'Edited';
}

/** One entry per climb, by grade then colour sort; an ungraded climb last. */
function chipsOf(counts: Counts, colors: SetterColor[]): { color: SetterColor | undefined; grade: number | null }[] {
  const byId = new Map(colors.map((c) => [c.id, c]));
  return Object.entries(counts)
    .flatMap(([colorId, row]) =>
      Object.entries(row).flatMap(([g, n]) => Array.from({ length: n }, () => ({ color: byId.get(colorId), grade: g === 'none' ? null : Number(g) }))),
    )
    .sort((a, b) => (a.grade ?? Infinity) - (b.grade ?? Infinity) || (a.color?.sort ?? Infinity) - (b.color?.sort ?? Infinity));
}

export function AutoCard({
  wall,
  size,
  onSize,
  counts,
  colors,
  need,
  after,
  targets,
  edited,
  onEdit,
  onRefill,
  mark = 'Edited',
  showGrid = false,
  children,
}: {
  wall: DayWall;
  size: number;
  onSize(n: number): void;
  counts: Counts;
  colors: SetterColor[];
  need: Record<string, number>;
  after: Record<string, number>;
  targets: GradeTargets | null;
  edited: boolean;
  onEdit(): void;
  onRefill(): void;
  /** What an `edited` card says it is ("Edited", or "Already planned" for a saved plan left as it was). */
  mark?: string;
  showGrid?: boolean;
  children: ReactNode;
}) {
  const chips = chipsOf(counts, colors);
  const step = 'grid size-11 place-items-center rounded-full border border-hair text-[20px] disabled:opacity-40';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 text-[17px] font-semibold">
          {wall.name} · {nClimbs(size)}
        </h3>
        {edited ? (
          <span className="text-[13px] font-semibold text-fg-muted">{mark}</span>
        ) : (
          <>
            <button type="button" className={step} aria-label="Fewer climbs" disabled={size <= MIN_CLIMBS} onClick={() => onSize(Math.max(MIN_CLIMBS, size - 1))}>
              −
            </button>
            <button type="button" className={step} aria-label="More climbs" disabled={size >= MAX_CLIMBS} onClick={() => onSize(Math.min(MAX_CLIMBS, size + 1))}>
              +
            </button>
          </>
        )}
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Climbs to set">
        {chips.map((c, i) => (
          <li key={i}>
            <GradeDot color={c.color} grade={c.grade} />
          </li>
        ))}
      </ul>
      {!edited && <p className="text-[15px]">{reasonLine(counts, need)}</p>}
      <p className="text-[13px] text-fg-muted">{afterLine(targets, after)}</p>
      <div className="flex flex-wrap gap-2">
        {!showGrid && (
          <button type="button" className={pill} onClick={onEdit}>
            Change counts
          </button>
        )}
        {edited && (
          <button type="button" className={pill} onClick={onRefill}>
            Refill from curve
          </button>
        )}
      </div>
      {showGrid && children}
    </div>
  );
}
