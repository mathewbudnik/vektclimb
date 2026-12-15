// The pool as a sheet: the wall's unclaimed slots, those that fit this place first, each marked "fits" or with what taking it would raise. Tap a slot,
// then one style chip (or "Place without a style") and it is placed.
import { useMemo, useState } from 'react';
import { anchorOfPlace, DNA_SKILLS, type SetterDay, type SetterRopes, type SetterTag } from '@vekt/shared';
import { secondary } from '../SetterShell';
import { Sheet } from '../Sheet';
import { GradeDot } from '../Swatch';
import { StyleChips } from '../StyleChips';
import { BUILTIN_SETTER_TAGS } from '../tags';
import { isNote, poolOf, poolOrder, reasonLine, styleWarnings, wouldWarn, type DayWall } from './board';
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
  /** The gym's tags: the built-in skills' colours and icons for the chips. */
  tags: SetterTag[];
};

// A slot's style is a skill from Holds or Movement; terrain is the wall's, so it isn't offered.
const skillTags = (tags: SetterTag[]) => (tags.length > 0 ? tags : BUILTIN_SETTER_TAGS).filter((t) => !t.key.startsWith('terrain-'));

export function PoolSheet({ day, wall, stretch, pos, picked: chosen, busy, refusal = null, onTake, onClose, ropes, tags }: Props) {
  const kind = kindOf(ropes, wall.id);
  const layout = layoutFor(ropes, wall.id);
  const anchor = layout ? anchorOfPlace(layout, stretch * wall.stretchSize + pos) : null;
  const [pickedId, setPickedId] = useState<string | null>(chosen ?? null);
  const colors = new Map(day.colors.map((c) => [c.id, c]));
  // The rows are the pool as it was when the sheet opened, in the order it had then (what fits this place first), so nothing
  // moves under a finger while others take slots.
  const [openedWith] = useState(() => poolOrder(day, wall, stretch, pos, ropes));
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
          <GradeDot color={colors.get(picked.colorId ?? '')} grade={picked.grade} kind={kind} size="md" />
          {colors.get(picked.colorId ?? '')?.name ?? 'No colour'}
        </h2>
        {refusal ? <p className="text-[15px] font-semibold text-ink-vermilion-text" role="alert">{refusal}</p> : gone && <p className="text-[15px] text-ink-vermilion-text" role="alert">{holder(picked.id)} took that a moment ago.</p>}
        <StyleChips tags={skillTags(tags)} skillsOnly single value={[]} disabled={busy || gone} warnings={gone ? {} : styleNotes} onChange={([t]) => onTake(picked.id, t ?? null)} />
        <button type="button" className={secondary} disabled={busy || gone} onClick={() => onTake(picked.id, null)}>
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
            <li key={id} className="border-b border-white/[0.08] last:border-0">
              <button type="button" disabled={taken} className={`vekt-press flex min-h-12 w-full items-center gap-3 py-2 text-left ${taken ? 'opacity-50' : ''}`} onClick={() => setPickedId(id)}>
                <GradeDot color={colors.get(c.colorId ?? '')} grade={c.grade} kind={kind} size="md" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] text-fg-muted">{colors.get(c.colorId ?? '')?.name.toLowerCase() ?? 'no colour'}</span>
                  {taken ? (
                    <span className="text-[13px] text-fg-muted">{holder(id)} took it</span>
                  ) : (
                    w.length > 0 && (
                      <span className={`text-[13px] ${isNote(w[0]!) ? 'text-fg-muted' : 'text-ink-vermilion-text'}`}>
                        {!isNote(w[0]!) && <span className="font-semibold" aria-hidden="true">! </span>}
                        {reasonLine(day, w[0]!, id)}
                        {w.length > 1 && ` and ${w.length - 1} more`}
                      </span>
                    )
                  )}
                </span>
                {!taken && w.length === 0 && <span className="shrink-0 text-[13px] font-semibold text-fg-muted">✓ fits</span>}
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
