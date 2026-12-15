// The keyboard way to pick holds: a select of every hold (top to bottom, then left to right) and one button per role for the hold
// chosen. It goes through the same reducer and limits as a tap. Visible, not hidden: picking is the main job of this screen.
import type { SprayRole } from '@vekt/shared';
import type { Dispatch } from 'react';
import { SheetRows } from '../design/sheetKit';
import { CHIP, FOCUS_RING } from './chipStyle';
import { CHOICE_GLASS, CHOICE_PICKED, useSprayGlass } from './glass';
import { SelectRow } from './glassRows';
import type { PickAction, PickState } from './problemPick';

const RING = FOCUS_RING;
const BUTTON = CHIP;
const ROLES: { role: SprayRole; label: string }[] = [
  { role: 'start', label: 'Start' },
  { role: 'hand', label: 'Hand' },
  { role: 'foot', label: 'Foot' },
  { role: 'finish', label: 'Finish' },
];

export function HoldPicker({ order, state, dispatch }: { order: string[]; state: PickState; dispatch: Dispatch<PickAction> }) {
  const chosen = state.chosen;
  const roleOf = chosen === null ? undefined : state.roles.get(chosen);
  const glass = useSprayGlass();
  if (glass) {
    // Map-first: the hold as the kit's select row, its role as the vote grades' glass capsules (the picked one filled light).
    const set = (role: SprayRole | null) => chosen !== null && dispatch({ type: 'setRole', id: chosen, role });
    const choice = (label: string, on: boolean, role: SprayRole | null) => (
      <button key={label} type="button" disabled={chosen === null} aria-pressed={on} onClick={() => set(role)} className={`${CHOICE_GLASS} px-4`} style={on ? CHOICE_PICKED : undefined}>
        {label}
      </button>
    );
    return (
      <div className="flex flex-col">
        <SheetRows className="mt-0!">
          <SelectRow
            label="Choose a hold"
            value={chosen ?? ''}
            options={[{ value: '', label: 'None' }, ...order.map((id, i) => ({ value: id, label: `Hold ${i + 1}, ${state.roles.get(id) ?? 'not used'}` }))]}
            onChange={(v) => dispatch({ type: 'choose', id: v || null })}
            data="hold-picker"
            attrs={{ 'data-hold-picker': '' }}
          />
        </SheetRows>
        <div className="flex flex-wrap gap-2 px-4 pt-3">
          {ROLES.map((r) => choice(r.label, roleOf === r.role, r.role))}
          {choice('Not used', chosen !== null && roleOf === undefined, null)}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 px-4">
      <label className="flex flex-wrap items-center gap-2 text-[15px]">
        Choose a hold
        <select
          data-hold-picker
          value={chosen ?? ''}
          onChange={(e) => dispatch({ type: 'choose', id: e.target.value || null })}
          className={`min-h-11 min-w-11 rounded-full border border-hair bg-bg px-3 text-[15px] ${RING}`}
        >
          <option value="">None</option>
          {order.map((id, i) => (
            <option key={id} value={id}>{`Hold ${i + 1}, ${state.roles.get(id) ?? 'not used'}`}</option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        {ROLES.map((r) => (
          <button key={r.role} type="button" disabled={chosen === null} aria-pressed={roleOf === r.role} onClick={() => chosen !== null && dispatch({ type: 'setRole', id: chosen, role: r.role })} className={BUTTON}>
            {r.label}
          </button>
        ))}
        <button type="button" disabled={chosen === null} aria-pressed={chosen !== null && roleOf === undefined} onClick={() => chosen !== null && dispatch({ type: 'setRole', id: chosen, role: null })} className={BUTTON}>
          Not used
        </button>
      </div>
    </div>
  );
}
