// The staff hold use heatmap: how each hold is styled by use, the legend, what a tap on a hold says, the numbers shown once zoomed in and
// the screen-reader summary. Colour is never the only cue. Game-free. The styles feed HoldLayer's `styleOf`.
import { centroid, heatBin, holdAt, type PhotoSize, type Pt, type SprayHold, type SprayHoldUse } from '@vekt/shared';
import type { KeyboardEvent } from 'react';
import { TEXT_BUTTON } from '../lists/styles';
import type { Target } from './gesture';
import { HEAT_OPACITY, type HoldStyle } from './HoldLayer';
import type { KeyContext } from './PhotoViewer';
import { heatLegend, heatReadout, heatSummary, legendTitle, showThese } from './resetCopy';
import { sprayTextButton } from './glass';

type Bin = 0 | 1 | 2 | 3 | 4;
/** Start, hand, foot and finish counts of one hold. */
export type RoleCounts = [number, number, number, number];

export const holdUseStyle = (bin: Bin): HoldStyle => `heat-${bin}`;

/** The counts by hold id. A hold that is not in the map is in no published problem. */
export const countsOf = (use: Pick<SprayHoldUse, 'holds'>): Map<string, RoleCounts> => new Map(use.holds.map(([id, s, h, f, t]) => [id, [s, h, f, t] as RoleCounts]));

const total = (c: RoleCounts | undefined): number => (c ? c[0] + c[1] + c[2] + c[3] : 0);

/** The style to draw each hold with. */
export const heatStyleOf = (counts: Map<string, RoleCounts>) => (id: string): HoldStyle => holdUseStyle(heatBin(total(counts.get(id))));

/** For the screen-reader line: holds on the photo, how many are in no published problem, and the most used. */
export function holdUseTotals(counts: Map<string, RoleCounts>, holdIds: string[]): { holds: number; unused: number; max: number } {
  let unused = 0;
  let max = 0;
  for (const id of holdIds) {
    const n = total(counts.get(id));
    if (n === 0) unused++;
    if (n > max) max = n;
  }
  return { holds: holdIds.length, unused, max };
}

export function HoldUseLegend() {
  return (
    <div data-hold-use-legend className="flex flex-col gap-1 px-4">
      <p className="text-[13px] text-fg-muted">{legendTitle}</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {heatLegend.map((label, i) => (
          <li key={label} className="flex min-h-6 items-center gap-2 text-[13px]">
            <span
              aria-hidden="true"
              className={`inline-block size-5 shrink-0 rounded-sm ring-1 ring-inset ring-hair-strong ${i === 0 ? 'border border-dashed border-fg-muted' : 'bg-fg'}`}
              style={i === 0 ? undefined : { opacity: HEAT_OPACITY[i as Bin] }}
            />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What the last tapped hold says. Always in the page, so a screen reader hears it change. */
export function HoldUseReadout({ hold, use, onShow }: { hold: string | null; use: Map<string, RoleCounts>; onShow?: (holdId: string) => void }) {
  const counts = hold === null ? undefined : use.get(hold);
  const used = total(counts) > 0;
  return (
    <div role="status" data-hold-use-readout className="flex min-h-6 flex-col items-start gap-1 px-4">
      {hold !== null && <p className="text-[15px] leading-[1.4]">{heatReadout(used ? (counts ?? null) : null)}</p>}
      {hold !== null && used && onShow && (
        <button type="button" onClick={() => onShow(hold)} className={sprayTextButton(`${TEXT_BUTTON} -ml-2`)}>{showThese}</button>
      )}
    </div>
  );
}

export const HoldUseSummary = ({ holds, unused, max }: { holds: number; unused: number; max: number }) => (
  <p className="sr-only">{heatSummary(holds, unused, max)}</p>
);

const NUMBERS_ALWAYS_MAX = 12;

/** Each used hold's number: always when 12 or fewer holds are used, otherwise once the photo is zoomed in (2x or more). */
export function HeatNumbers({ holds, counts, photo, k }: { holds: SprayHold[]; counts: Map<string, RoleCounts>; photo: PhotoSize; k: number }) {
  // Few used holds are numbered at any zoom; with many, numbers wait for a zoom of 2x so they don't crowd.
  const used = holds.filter((h) => total(counts.get(h.id)) > 0).length;
  if (k < 2 && used > NUMBERS_ALWAYS_MAX) return null;
  const size = 14 / k;
  return (
    <svg viewBox={`0 0 ${photo.width} ${photo.height}`} width={photo.width} height={photo.height} className="pointer-events-none absolute top-0 left-0" aria-hidden="true">
      {holds.map((h) => {
        const n = total(counts.get(h.id));
        if (n === 0) return null;
        const [cx, cy] = centroid(h.points as Pt[], photo);
        return (
          <text key={h.id} data-hold-number={h.id} x={cx * photo.width} y={cy * photo.height} fontSize={size} fontWeight={700} textAnchor="middle" dominantBaseline="central" fill="white" stroke="black" strokeWidth={size * 0.2} paintOrder="stroke">
            {n}
          </text>
        );
      })}
    </svg>
  );
}

/** A hold edge up to 22 screen px away still counts as that hold. */
const HIT_PX = 22;

/**
 * The tap path the setter's hold step uses, for any screen that only picks a hold: `findTarget`, `onIntent` (a tap on a hold; drags and
 * taps on the photo are ignored) and `onKey` (Enter picks the hold at the middle of what is on screen).
 */
export function holdTapProps(holds: SprayHold[], photo: PhotoSize, onPick: (holdId: string) => void) {
  const at = (p: readonly [number, number], k: number) => holdAt(holds, [p[0], p[1]], photo, HIT_PX / k);
  return {
    findTarget: (norm: readonly [number, number], k: number): Target => {
      const h = at(norm, k);
      return h ? { kind: 'hold', id: h.id, selected: false } : { kind: 'empty' };
    },
    onIntent: (intent: { kind: string; target?: Target }) => {
      if (intent.kind === 'tap' && intent.target?.kind === 'hold') onPick(intent.target.id);
    },
    onKey: (e: KeyboardEvent, ctx: KeyContext): boolean => {
      if (e.key !== 'Enter') return false;
      if (e.repeat) return true;
      const h = at(ctx.centre, ctx.k);
      if (h) onPick(h.id);
      return true;
    },
  };
}
