// Staff form for a spray wall: a name, the angle, and whether the holds are mirrored. Adds a wall, or edits one. Map-first:
// the glass sheet's fields, the one glass switch and the filled action (settings/rows.tsx).
import type { SprayWall } from '@vekt/shared';
import { useId, useState, type FormEvent } from 'react';
import { pill } from '../design/pill';
import { SheetRows } from '../design/sheetKit';
import { BottomAction } from '../design/foot';
import { FillButton, SwitchRow, fieldInput, fieldLabel } from '../settings/rows';
import { SpraySheet } from './SpraySheet';
import { Switch } from '../push/NotificationSettings';
import { wallError } from './copy';
import { useSprayGlass } from './glass';
import { useSprayActions } from './useSpray';

const FIELD =
  'h-11 w-full rounded-xl border border-hair bg-tile px-3.5 text-[16px] text-fg outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg disabled:opacity-50';

type FormProps = {
  edit: boolean;
  name: string;
  angle: string;
  symmetric: boolean;
  angleLocked: boolean;
  busy: boolean;
  error: string;
  onName: (v: string) => void;
  onAngle: (v: string) => void;
  onSymmetric: () => void;
  onSubmit: (e: FormEvent) => void;
};

/** The fields and the button. Separate from the sheet so it renders without a portal. */
export function WallForm({ edit, name, angle, symmetric, angleLocked, busy, error, onName, onAngle, onSymmetric, onSubmit }: FormProps) {
  const nameId = useId();
  const angleId = useId();
  const helpId = useId();
  const formId = useId();
  const glass = useSprayGlass();
  if (glass)
    return (
      <form id={formId} onSubmit={onSubmit} className="-mx-4 -mt-2 flex flex-col pb-2">
        <div className="mx-4 flex flex-col gap-2">
          <label htmlFor={nameId} className={`${fieldLabel} px-1`}>Name</label>
          <input id={nameId} type="text" maxLength={40} value={name} onChange={(e) => onName(e.target.value)} autoComplete="off" className={fieldInput} />
        </div>
        <div className="mx-4 mt-5 flex flex-col gap-2">
          <label htmlFor={angleId} className={`${fieldLabel} px-1`}>Angle</label>
          <div className="flex items-center gap-2">
            <input
              id={angleId}
              type="number"
              inputMode="numeric"
              min={0}
              max={70}
              step={1}
              value={angle}
              disabled={angleLocked}
              aria-describedby={helpId}
              onChange={(e) => onAngle(e.target.value)}
              className={`${fieldInput} max-w-28 disabled:opacity-50`}
            />
            <span aria-hidden="true" className="text-[17px]">°</span>
          </div>
          <p id={helpId} className="px-1 text-[13px] leading-[1.35] text-fg-muted">How far the wall leans past vertical. It can't change once the wall is published.</p>
        </div>
        <SheetRows>
          <SwitchRow label="The holds are mirrored left to right" on={symmetric} onToggle={onSymmetric} data="mirrored" />
        </SheetRows>
        {error && <p role="alert" className="mx-5 mt-3 text-[15px]">{error}</p>}
        <BottomAction>
          <FillButton type="submit" form={formId} name="save-wall" disabled={busy || name.trim() === '' || angle.trim() === ''} className="w-full">
            {edit ? 'Save' : 'Add wall'}
          </FillButton>
        </BottomAction>
      </form>
    );
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4 pb-2">
      <div className="flex flex-col gap-1">
        <label htmlFor={nameId} className="text-[15px] font-semibold">Name</label>
        <input id={nameId} type="text" maxLength={40} value={name} onChange={(e) => onName(e.target.value)} autoComplete="off" className={FIELD} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={angleId} className="text-[15px] font-semibold">Angle</label>
        <div className="flex items-center gap-2">
          <input
            id={angleId}
            type="number"
            inputMode="numeric"
            min={0}
            max={70}
            step={1}
            value={angle}
            disabled={angleLocked}
            aria-describedby={helpId}
            onChange={(e) => onAngle(e.target.value)}
            className={`${FIELD} w-24`}
          />
          <span aria-hidden="true" className="text-[16px]">°</span>
        </div>
        <p id={helpId} className="text-[13px] text-fg-muted">How far the wall leans past vertical. It can't change once the wall is published.</p>
      </div>
      <Switch label="The holds are mirrored left to right" on={symmetric} disabled={false} onToggle={onSymmetric} />
      {error && <p role="alert" className="text-[15px]">{error}</p>}
      <button type="submit" disabled={busy || name.trim() === '' || angle.trim() === ''} className={`${pill} self-start px-5`}>
        {edit ? 'Save' : 'Add wall'}
      </button>
    </form>
  );
}

/** `wall` makes it an edit. The angle is locked once the wall has been published. */
export function AddSprayWallSheet({ slug, wall, angleLocked = false, onDone, onClose }: { slug: string; wall?: SprayWall; angleLocked?: boolean; onDone: (wall: SprayWall) => void; onClose: () => void }) {
  const actions = useSprayActions();
  const [name, setName] = useState(wall?.name ?? '');
  const [angle, setAngle] = useState(wall ? String(wall.angleDeg) : '');
  const [symmetric, setSymmetric] = useState(wall?.symmetric ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const deg = Number(angle);
    if (!Number.isInteger(deg) || angle.trim() === '') return setError(wallError({ code: 'invalid' }));
    setBusy(true);
    setError('');
    try {
      const body = { name: name.trim(), symmetric };
      const saved = wall ? await actions.save(wall.id, angleLocked ? body : { ...body, angleDeg: deg }) : await actions.create(slug, { ...body, angleDeg: deg });
      onDone(saved);
    } catch (err) {
      setError(wallError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SpraySheet detent="full" title={wall ? 'Edit spray wall' : 'Add a spray wall'} onClose={onClose}>
      <WallForm edit={!!wall} name={name} angle={angle} symmetric={symmetric} angleLocked={angleLocked} busy={busy} error={error} onName={setName} onAngle={setAngle} onSymmetric={() => setSymmetric((v) => !v)} onSubmit={(e) => void submit(e)} />
    </SpraySheet>
  );
}
