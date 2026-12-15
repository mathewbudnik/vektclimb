// One slot on the board: Plastic's mark (a circle in the hold colour with the grade inside), a tick once it is complete, a "!" when a warning or note names it;
// under it the colour's name and its style once tagged ("orange · crimp"), so colour is never the only signal.
import { SETTER_STATUS, type SetterClimb, type SetterColor, type SetterTag, type WallKind } from '@vekt/shared';
import { GradeDot } from '../Swatch';
import { tagName } from '../tags';
import type { DragHandlers } from './useDrag';
import { isFiltering, keeps, useBoardFilter } from './filter';

type Props = {
  climb: SetterClimb;
  color: SetterColor | undefined;
  warned: boolean;
  highlighted: boolean;
  /** Tapping opens the slot's actions; without it the chip is only shown. */
  onClick?: () => void;
  /** The wall's kind: a route's grade reads 5.x. */
  kind?: WallKind;
  /** The gym's tags, to name the style. */
  tags: SetterTag[];
  /** Press-and-drag handlers (from useDrag); the tap and the buttons work as before. */
  drag?: DragHandlers;
};

export function SlotChip({ climb, color, warned, highlighted, onClick, kind = 'boulder', tags, drag }: Props) {
  const style = climb.tags.find((t) => !t.startsWith('terrain-'));
  const finished = climb.status === SETTER_STATUS.COMPLETE || climb.status === SETTER_STATUS.CHECKED_OFF;
  const filter = useBoardFilter();
  const ring = `${highlighted ? 'ring-2 ring-fg' : ''} ${isFiltering(filter) && !keeps(filter, climb) ? 'opacity-30' : ''}`;
  const body = (
    <>
      <span className="flex items-center gap-1">
        <GradeDot color={color} grade={climb.grade} kind={kind} />
        {finished && <span className="text-[13px] font-semibold" role="img" aria-label="Complete">✓</span>}
        {warned && <span className="text-[15px] font-semibold text-ink-vermilion-text" role="img" aria-label="Has a warning">!</span>}
      </span>
      <span className="w-full truncate text-[12px] text-fg-muted">{[color?.name.toLowerCase() ?? 'no colour', style && tagName(tags, style)].filter(Boolean).join(' · ')}</span>
      {climb.status === SETTER_STATUS.CUT_SHORT && <span className="text-[12px] font-semibold">cut short</span>}
    </>
  );
  const base = `flex min-h-12 min-w-0 flex-col items-start justify-center rounded-[10px] bg-white/[0.08] px-2 py-1 text-left ${ring}`;
  return onClick ? (
    <button type="button" className={`${base} vekt-press`} onClick={onClick} {...drag}>
      {body}
    </button>
  ) : (
    <div className={base} {...drag}>{body}</div>
  );
}
