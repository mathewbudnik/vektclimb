// Edit the climbs picked on the wall screen in one go: status, colour, grade, setters and date set. Fields left on "Leave
// as is" don't change. All or none: if someone saved one of the climbs meanwhile, nothing is written.
import { useState } from 'react';
import { STATUS_NAMES, type EditMany, type SetterColor, type SetterStaff, type WallKind } from '@vekt/shared';
import { Btn, CheckRow, Choice, caption, fromDay, rows, select, switchInput } from '../fields';
import { gradeLabel, gradesFor, nClimbs } from '../grades';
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
  const label = `flex flex-col gap-1.5 ${caption}`;
  const footer = (
    <div className="flex gap-2">
      <Btn onClick={onClose}>Cancel</Btn>
      <Btn kind="fill" className="flex-1" disabled={busy || !change} onClick={() => change && onApply(change)}>
        Save {nClimbs(count)}
      </Btn>
    </div>
  );
  return (
    <Sheet label="Edit climbs" onClose={onClose} footer={footer}>
      <h2 className="type-title">Edit {nClimbs(count)}</h2>
      <p className="text-[15px] text-fg-muted">Only the fields you change are saved, on every picked climb.</p>
      <Choice label="Status" value={status} options={[{ value: KEEP, label: 'Leave as is' }, ...Object.entries(STATUS_NAMES).map(([n, name]) => ({ value: n, label: name }))]} onChange={setStatus} />
      {planned ? (
        <p className="text-[13px] text-fg-muted">Colour and grade come from the day’s plan in a planned set, so they aren’t here.</p>
      ) : (
        <>
          <Choice
            label="Colour"
            value={color}
            options={[{ value: KEEP, label: 'Leave as is' }, ...colors.map((c) => ({ value: c.id, label: c.name, hex: c.hex, hex2: c.hex2 })), { value: 'none', label: 'No colour' }]}
            onChange={setColor}
          />
          <Choice
            label="Grade"
            scroll
            value={grade}
            options={[{ value: KEEP, label: 'Leave as is' }, ...gradesFor(kind).map((g) => ({ value: String(g), label: gradeLabel(g, kind) })), { value: 'none', label: 'No grade' }]}
            onChange={setGrade}
          />
        </>
      )}
      <fieldset className="flex flex-col">
        <legend className={`pb-1.5 ${caption}`}>Setters</legend>
        <div className={rows}>
          <label className="flex min-h-[50px] cursor-pointer items-center justify-between gap-3 px-4 text-[16px]">
            Change setters
            <input type="checkbox" className={switchInput} checked={setters !== null} onChange={(e) => setSetters(e.target.checked ? [] : null)} />
          </label>
          {setters !== null &&
            staff.map((s) => (
              <CheckRow key={s.id} checked={setters.includes(s.id)} onTap={() => setSetters(setters.includes(s.id) ? setters.filter((x) => x !== s.id) : [...setters, s.id])}>
                {s.name}
              </CheckRow>
            ))}
        </div>
      </fieldset>
      <label className={label}>
        Date set
        <input type="date" className={select} value={date} onChange={(e) => setDate(e.target.value)} />
        <span className="text-[13px] font-normal text-fg-muted">Empty leaves each climb’s date as it is.</span>
      </label>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </Sheet>
  );
}
