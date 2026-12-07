// One slot on the board: colour swatch, grade, a tick once it is complete, a dot when a warning names it, and its style once tagged.
import type { SetterClimb, SetterColor } from '@vekt/shared';
import { gradeLabel } from '../grades';
import { Swatch } from '../WallScreen';
import { styleLabel } from './board';

type Props = {
  climb: SetterClimb;
  color: SetterColor | undefined;
  warned: boolean;
  highlighted: boolean;
  /** Tapping opens the slot's actions; without it the chip is only shown. */
  onClick?: () => void;
};

export function SlotChip({ climb, color, warned, highlighted, onClick }: Props) {
  const style = climb.tags.find((t) => !t.startsWith('terrain-'));
  const ring = highlighted ? 'ring-2 ring-fg' : '';
  const body = (
    <>
      <span className="flex items-center gap-1.5">
        <Swatch color={color} />
        <span className="text-[15px] font-semibold tabular-nums">{gradeLabel(climb.grade)}</span>
        {climb.status >= 5 && <span className="text-[13px] font-semibold" aria-label="Complete">✓</span>}
        {warned && <span role="img" aria-label="Has a warning" className="size-2.5 rounded-full bg-ink-vermilion-text" />}
      </span>
      {style && <span className="truncate text-[11px] text-fg-muted">{styleLabel(style)}</span>}
    </>
  );
  const base = `flex min-h-12 min-w-0 flex-col items-start justify-center rounded-lg bg-tile px-2 text-left ${ring}`;
  return onClick ? (
    <button type="button" className={`${base} vekt-press`} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className={base}>{body}</div>
  );
}
