// The keyboard way to pick holds: a select of every hold (top to bottom, then left to right) and one button per role for the hold
// chosen. It goes through the same reducer and limits as a tap. Visible, not hidden: picking is the main job of this screen.
import type { SprayRole } from '@vekt/shared';
import type { Dispatch } from 'react';
import type { PickAction, PickState } from './problemPick';

const RING = 'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';
const BUTTON = `vekt-press inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-hair px-4 text-[15px] font-semibold disabled:opacity-40 aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg ${RING}`;
const ROLES: { role: SprayRole; label: string }[] = [
  { role: 'start', label: 'Start' },
  { role: 'hand', label: 'Hand' },
  { role: 'foot', label: 'Foot' },
  { role: 'finish', label: 'Finish' },
];

export function HoldPicker({ order, state, dispatch }: { order: string[]; state: PickState; dispatch: Dispatch<PickAction> }) {
  const chosen = state.chosen;
  const roleOf = chosen === null ? undefined : state.roles.get(chosen);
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
