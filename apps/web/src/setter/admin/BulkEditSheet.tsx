// Edit the climbs picked on the wall screen in one go: status, colour, grade, setters and date set. Fields left on "Leave
// as is" don't change. All or none: if someone saved one of the climbs meanwhile, nothing is written.
import { useState } from 'react';
import { STATUS_NAMES, type EditMany, type SetterColor, type SetterStaff, type WallKind } from '@vekt/shared';
import { chip, fromDay, select } from '../fields';
import { gradeLabel, gradesFor, nClimbs } from '../grades';
import { primary } from '../SetterShell';
import { Sheet } from '../Sheet';

export type Change = EditMany['set'];
const KEEP = 'keep';

/** The change the form describes; null when nothing would change. */
export function changeOf(f: { status: string; color: string; grade: string; setters: string[] | null; date: string }): Change | null {
  const c: Change = {};
  if (f.status !== KEEP) c.status = Number(f.status);
  if (f.color !== KEEP) c.colorId = f.color === 'none' ? null : f.color;
  if (f.grade !== KEEP) c.grade = f.grade === 'none' ? null : Number(f.grade);
  if (f.setters) c.setterIds = f.setters;
  if (f.date) c.dateSet = fromDay(f.date);
  return Object.keys(c).length ? c : null;
}

type Props = { count: number; planned: boolean; colors: SetterColor[]; staff: SetterStaff[]; busy: boolean; error: string | null; onApply: (c: Change) => void; onClose: () => void; kind?: WallKind };

export function BulkEditSheet({ count, planned, colors, staff, busy, error, onApply, onClose, kind = 'boulder' }: Props) {
  const [status, setStatus] = useState(KEEP);
  const [color, setColor] = useState(KEEP);
  const [grade, setGrade] = useState(KEEP);
  const [setters, setSetters] = useState<string[] | null>(null);
  const [date, setDate] = useState('');
  const change = changeOf({ status, color, grade, setters, date });
  const label = 'flex flex-col gap-1 text-[15px] font-semibold';
  return (
    <Sheet label="Edit climbs" onClose={onClose}>
      <h2 className="text-[17px] font-semibold">Edit {nClimbs(count)}</h2>
      <p className="text-[15px] text-fg-muted">Only the fields you change are saved, on every picked climb.</p>
      <label className={label}>
        Status
        <select className={select} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value={KEEP}>Leave as is</option>
          {Object.entries(STATUS_NAMES).map(([n, name]) => <option key={n} value={n}>{name}</option>)}
        </select>
      </label>
      {planned ? (
        <p className="text-[13px] text-fg-muted">Colour and grade come from the day’s plan in a planned set, so they aren’t here.</p>
      ) : (
        <>
          <label className={label}>
            Colour
            <select className={select} value={color} onChange={(e) => setColor(e.target.value)}>
              <option value={KEEP}>Leave as is</option>
              {colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="none">No colour</option>
            </select>
          </label>
          <label className={label}>
            Grade
            <select className={select} value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value={KEEP}>Leave as is</option>
              {gradesFor(kind).map((g) => <option key={g} value={String(g)}>{gradeLabel(g, kind)}</option>)}
              <option value="none">No grade</option>
            </select>
          </label>
        </>
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="text-[15px] font-semibold">Setters</legend>
        <label className="flex min-h-11 items-center gap-2 text-[15px]">
          <input type="checkbox" className="size-5" checked={setters !== null} onChange={(e) => setSetters(e.target.checked ? [] : null)} />
          Change setters
        </label>
        {setters !== null && (
          <div className="flex flex-wrap gap-2">
            {staff.map((s) => (
              <button key={s.id} type="button" className={chip} aria-pressed={setters.includes(s.id)} onClick={() => setSetters(setters.includes(s.id) ? setters.filter((x) => x !== s.id) : [...setters, s.id])}>
                {s.name}
              </button>
            ))}
          </div>
        )}
      </fieldset>
      <label className={label}>
        Date set
        <input type="date" className={select} value={date} onChange={(e) => setDate(e.target.value)} />
        <span className="text-[13px] font-normal text-fg-muted">Empty leaves each climb’s date as it is.</span>
      </label>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      <button type="button" className={primary} disabled={busy || !change} onClick={() => change && onApply(change)}>
        Save {nClimbs(count)}
      </button>
      <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}
