// The pool as a sheet: the wall's unclaimed slots by grade, each marked with what taking it would warn about. Tap a slot,
// then one style chip (or "Place without a style") and it is placed.
import { useMemo, useState } from 'react';
import { anchorOfPlace, DNA_SKILLS, type SetterDay, type SetterRopes } from '@vekt/shared';
import { pill } from '../../design/pill';
import { gradeLabel } from '../grades';
import { Sheet } from '../Sheet';
import { Swatch } from '../Swatch';
import { StyleChips } from '../StyleChips';
import { poolOf, styleWarnings, wouldWarn, type DayWall } from './board';
import { kindOf, layoutFor } from '../apiRopes';

type Props = {
  day: SetterDay;
  wall: DayWall;
  stretch: number;
  pos: number;
  /** A slot already chosen (a pool chip tapped on the board): the sheet opens on its styles. */
  picked?: string;
  busy: boolean;
  /** The board's last refusal, shown here while the sheet is open (it says who took the slot, so the sheet doesn't say it twice). */
  refusal?: string | null;
  onTake: (climbId: string, tag: string | null) => void;
  onClose: () => void;
  /** The gym's rope read: a rope wall's warnings are checked anchor by anchor and its grades read 5.x. */
  ropes?: SetterRopes;
};

export function PoolSheet({ day, wall, stretch, pos, picked: chosen, busy, refusal = null, onTake, onClose, ropes }: Props) {
  const kind = kindOf(ropes, wall.id);
  const layout = layoutFor(ropes, wall.id);
  const anchor = layout ? anchorOfPlace(layout, stretch * wall.stretchSize + pos) : null;
  const [pickedId, setPickedId] = useState<string | null>(chosen ?? null);
  const colors = new Map(day.colors.map((c) => [c.id, c]));
  // The rows are the pool as it was when the sheet opened, so nothing moves under a finger while others take slots.
  const [openedWith] = useState(() => poolOf(wall).map((c) => c.id));
  const every = new Map((wall.set?.climbs ?? []).map((c) => [c.id, c]));
  const free = (id: string) => poolOf(wall).some((c) => c.id === id);
  const holder = (id: string) => {
    const by = every.get(id)?.claimedBy;
    return by ? (by === day.me ? 'You' : (day.names[by] ?? 'Someone')) : 'Someone';
  };
  const warnings = useMemo(() => new Map(openedWith.map((id) => [id, wouldWarn(day, id, stretch, pos, null, ropes)])), [day, openedWith, stretch, pos, ropes]);
  const picked = pickedId ? (every.get(pickedId) ?? null) : null;
  const styleNotes = useMemo(
    () => (pickedId ? styleWarnings(day, pickedId, stretch, pos, [...DNA_SKILLS.holds, ...DNA_SKILLS.movement], ropes) : {}),
    [day, pickedId, stretch, pos, ropes],
  );

  if (picked) {
    const gone = !free(picked.id);
    return (
      <Sheet label="Pick a style" onClose={onClose}>
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          <Swatch color={colors.get(picked.colorId ?? '')} />
          {colors.get(picked.colorId ?? '')?.name} {gradeLabel(picked.grade, kind)}
        </h2>
        {refusal ? <p className="text-[15px] font-semibold text-ink-vermilion-text" role="alert">{refusal}</p> : gone && <p className="text-[15px] text-ink-vermilion-text" role="alert">{holder(picked.id)} took that a moment ago.</p>}
        <StyleChips groups={['holds', 'movement']} single value={[]} disabled={busy || gone} warnings={gone ? {} : styleNotes} onChange={([t]) => onTake(picked.id, t ?? null)} />
        <button type="button" className={pill} disabled={busy || gone} onClick={() => onTake(picked.id, null)}>
          Place without a style
        </button>
        <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={() => setPickedId(null)}>
          Back to the pool
        </button>
      </Sheet>
    );
  }
  return (
    <Sheet label="The pool" onClose={onClose}>
      <h2 className="text-[17px] font-semibold">{kind === 'rope' ? `${wall.name}: pair ${stretch + 1}, ${anchor == null ? `route ${pos + 1}` : `anchor ${anchor}`}` : `${wall.name}: place ${pos + 1} of stretch ${stretch + 1}`}</h2>
      {openedWith.length === 0 && <p className="text-[15px] text-fg-muted">Nothing is left in the pool.</p>}
      {refusal && <p className="text-[15px] font-semibold text-ink-vermilion-text" role="alert">{refusal}</p>}
      <ul className="flex flex-col">
        {openedWith.map((id) => {
          const c = every.get(id);
          if (!c) return null;
          const taken = !free(id);
          const w = warnings.get(id) ?? [];
          return (
            <li key={id} className="border-b border-hair last:border-0">
              <button type="button" disabled={taken} className={`vekt-press flex min-h-12 w-full items-center gap-3 py-2 text-left ${taken ? 'opacity-50' : ''}`} onClick={() => setPickedId(id)}>
                <Swatch color={colors.get(c.colorId ?? '')} />
                <span className={`${kind === 'rope' ? 'w-14' : 'w-9'} text-[17px] font-semibold tabular-nums`}>{gradeLabel(c.grade, kind)}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] text-fg-muted">{colors.get(c.colorId ?? '')?.name.toLowerCase() ?? 'no colour'}</span>
                  {taken ? (
                    <span className="text-[13px] text-fg-muted">{holder(id)} took it</span>
                  ) : (
                    w.length > 0 && (
                      <span className="text-[13px] text-ink-vermilion-text">
                        <span className="font-semibold" aria-hidden="true">! </span>
                        {w[0]!.text}
                        {w.length > 1 && ` and ${w.length - 1} more`}
                      </span>
                    )
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}
