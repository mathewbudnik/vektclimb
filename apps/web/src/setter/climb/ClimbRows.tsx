// Plastic's climb dialog as rows: the top line (Date set, a status button, ⋮, ×), then one row each for colour + grade,
// Setter, Notes, Location, Media, Tags, Points, Benchmark, Gem and Name, in Plastic's order. The climb page adds a Wall
// row before Location (Plastic has none): it moves the climb to another wall set the same day. A row opens in place, as
// Plastic's Location does. VEKT's own Risk, Intensity and Complexity sit last. The rows only show and report changes;
// the entry sheet and the climb page each keep their own save. Plastic's Comments & ratings row is the climb page's
// read-only FeedbackRow (counts only: VEKT has no climber comments or star ratings), passed in as `feedback`.
import { useState, type ReactNode } from 'react';
import { SETTER_STATUS, type ClimbEdit, type MoveWall, type SetterColor, type SetterStaff, type SetterTag, type WallKind } from '@vekt/shared';
import type { Part } from '@vekt/geometry';
import { RemixIcon } from '../../design/remixIcons';
import { useMediaEnabled } from '../apiMedia';
import { Scale, fromDay, input, toDay, chip } from '../fields';
import { gradeLabel } from '../grades';
import { StyleChips } from '../StyleChips';
import { tagName } from '../tags';
import { ColorBar } from '../Swatch';
import { WallView3D } from '../WallView3D';
import { ColourGradePicker } from './ColourGradePicker';

type Pt = [number, number];

/** The fields the rows show and change. */
export type RowFields = Pick<ClimbEdit, 'colorId' | 'grade' | 'setterIds' | 'notes' | 'pin' | 'tags' | 'points' | 'benchmark' | 'gem' | 'name' | 'risk' | 'intensity' | 'complexity'>;
export type SetField = <K extends keyof RowFields>(k: K, v: RowFields[K]) => void;

/** A neighbouring climb, drawn faded beside this one in the Location row. */
export type OtherClimb = { id: string; pin: Pt | null; hex: string; hex2: string | null; label: string };
export type WallDrawing = { polyline: Pt[]; zone: Pt[] | null; pads: Pt[][]; parts?: Part[] | null; angle?: number };

export type MenuItem = { label: string; onClick: () => void; disabled?: boolean };

/** A small list that drops from a button; a tap outside closes it. */
function Menu({ items, onClose }: { items: MenuItem[]; onClose: () => void }) {
  return (
    <>
      <button type="button" tabIndex={-1} aria-label="Close the menu" className="fixed inset-0 z-10 cursor-default" onClick={onClose} />
      <div role="menu" className="absolute right-0 top-full z-20 mt-1 flex min-w-48 flex-col rounded-xl border border-hair bg-bg py-1 shadow-lg">
        {items.map((it) => (
          <button
            key={it.label}
            type="button"
            role="menuitem"
            disabled={it.disabled}
            className="min-h-11 px-4 text-left text-body font-semibold disabled:opacity-40"
            onClick={() => {
              onClose();
              it.onClick();
            }}
          >
            {it.label}
          </button>
        ))}
      </div>
    </>
  );
}

/** The status as Plastic's button: a box (filled once the climb is Complete or past it) and the status's name. */
function StatusMark({ status, name }: { status: number; name: string }) {
  const done = status >= SETTER_STATUS.COMPLETE;
  return (
    <>
      <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${done ? 'bg-done' : 'bg-fg-muted'}`} />
      {name}
    </>
  );
}

type TopProps = {
  dateSet: number | null;
  onDate?: (ms: number | null) => void;
  status: { value: number; name: string };
  /** The statuses the button offers; without them the status shows but can't be changed here. */
  statusChoices?: { status: number; name: string }[];
  onStatus?: (status: number) => void;
  menu: MenuItem[];
  onClose: () => void;
};

/** Plastic's top line: Date set, the status button, ⋮ and ×. */
export function ClimbTop({ dateSet, onDate, status, statusChoices, onStatus, menu, onClose }: TopProps) {
  const [open, setOpen] = useState<'status' | 'more' | null>(null);
  const canStatus = !!onStatus && !!statusChoices?.length;
  return (
    <div className="flex items-center gap-2">
      <label className="flex min-w-0 flex-1 flex-col text-caption font-semibold uppercase tracking-wide text-fg-muted sm:flex-row sm:items-center sm:gap-2 sm:text-meta">
        <span className="shrink-0 whitespace-nowrap">Date set</span>
        <input
          className="min-h-9 w-full min-w-0 rounded-lg bg-transparent text-body font-normal normal-case tracking-normal text-fg outline-none disabled:opacity-100 sm:min-h-11"
          type="date"
          disabled={!onDate}
          value={toDay(dateSet)}
          onChange={(e) => onDate?.(fromDay(e.target.value))}
        />
      </label>
      <div className="relative">
        {canStatus ? (
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open === 'status'}
            aria-label={`Status: ${status.name}`}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-body font-semibold ${status.value >= SETTER_STATUS.COMPLETE ? 'bg-done-tint text-done' : 'bg-overlay text-fg'}`}
            onClick={() => setOpen(open === 'status' ? null : 'status')}
          >
            <StatusMark status={status.value} name={status.name} />
          </button>
        ) : (
          <span className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-body font-semibold ${status.value >= SETTER_STATUS.COMPLETE ? 'bg-done-tint text-done' : 'bg-overlay text-fg'}`} aria-label={`Status: ${status.name}`}>
            <StatusMark status={status.value} name={status.name} />
          </span>
        )}
        {open === 'status' && canStatus && (
          <Menu items={statusChoices!.map((s) => ({ label: s.name, onClick: () => onStatus!(s.status) }))} onClose={() => setOpen(null)} />
        )}
      </div>
      {menu.length > 0 && (
        <div className="relative">
          <button type="button" aria-label="More" aria-haspopup="menu" aria-expanded={open === 'more'} className="grid size-11 place-items-center rounded-full" onClick={() => setOpen(open === 'more' ? null : 'more')}>
            <RemixIcon name="moreVertical" className="size-6" />
          </button>
          {open === 'more' && <Menu items={menu} onClose={() => setOpen(null)} />}
        </div>
      )}
      <button type="button" aria-label="Close" className="grid size-11 place-items-center rounded-full" onClick={onClose}>
        <RemixIcon name="close" className="size-6" />
      </button>
    </div>
  );
}

/** One row: its label, what it holds now, and a chevron; a tap opens it in place. */
function Row({ label, summary, open, onToggle, children }: { label: ReactNode; summary?: ReactNode; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className="border-b border-hair">
      <button type="button" aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 text-left" onClick={onToggle}>
        {typeof label === 'string' ? <span className="shrink-0 text-meta font-semibold uppercase tracking-wide">{label}</span> : label}
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2 truncate text-body text-fg-muted">{summary}</span>
        <RemixIcon name="caretDown" className={`size-5 shrink-0 text-fg-muted transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && <div className="flex flex-col gap-3 pb-4">{children}</div>}
    </div>
  );
}

/** A yes/no row (Benchmark, Gem): the whole row is the tap target. */
function CheckRow({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled: boolean }) {
  return (
    <label className="flex min-h-14 items-center justify-between gap-3 border-b border-hair">
      <span className="text-meta font-semibold uppercase tracking-wide">{label}</span>
      <input type="checkbox" className="size-5 accent-indigo" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** The Wall row: the climb's own wall (`home`), the walls it can move to, and the one picked now (`wallId`). */
export type WallMove = { wallId: string; home: MoveWall; choices: MoveWall[] | null; logged?: boolean; onWall: (id: string) => void };

export type SetterMode = 'solo' | 'collab';

/** The Setter row: a Solo | Collab switch over the gym's setters. Solo keeps one setter (a tap on the picked one clears it); Collab adds and removes. */
export function SetterChoices({ ids, staff, mode: picked, onMode, set, readOnly }: { ids: string[]; staff: readonly SetterStaff[]; mode: SetterMode; onMode: (m: SetterMode) => void; set: (key: 'setterIds', value: string[]) => void; readOnly: boolean }) {
  // Two or more setters picked always read as Collab, even if the switch was left on Solo (a reload can bring a second setter in).
  const mode = picked === 'solo' && ids.length >= 2 ? 'collab' : picked;
  const tap = (id: string) => {
    const on = ids.includes(id);
    set('setterIds', mode === 'solo' ? (on ? [] : [id]) : on ? ids.filter((x) => x !== id) : [...ids, id]);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2" role="group" aria-label="Solo or collab">
        {(['solo', 'collab'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => onMode(m)} className="min-h-11 flex-1 rounded-full border border-hair-strong px-4 text-body font-semibold capitalize aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg">
            {m === 'solo' ? 'Solo' : 'Collab'}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {staff.map((s) => (
          <button key={s.id} type="button" className={chip} disabled={readOnly} aria-pressed={ids.includes(s.id)} onClick={() => tap(s.id)}>
            {s.name}
          </button>
        ))}
        {staff.length === 0 && <span className="text-body text-fg-muted">No setters added yet.</span>}
      </div>
    </div>
  );
}

/** The Wall row's choices: the climb's own wall first, then the walls set the same day. */
export function WallChoices({ wallId, home, choices, logged = false, onWall, disabled }: WallMove & { disabled: boolean }) {
  if (choices === null) return <p className="text-body text-fg-muted">Loading the walls…</p>;
  // Each send holds the wall it was logged on, so a logged climb moving would leave its sends behind.
  if (logged) return <p className="text-body text-fg-muted">Climbers have logged this climb on {home.name}, so it stays there. If it’s on the wrong wall, strip it here and add it on the right one.</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {[home, ...choices].map((w) => (
          <button key={w.id} type="button" className={chip} disabled={disabled} aria-pressed={w.id === wallId} onClick={() => onWall(w.id)}>
            {w.name}
          </button>
        ))}
      </div>
      <p className="text-meta text-fg-muted">{choices.length ? 'A climb can move to a wall with a set from the same day. Its spot is cleared, so place it again after saving.' : 'No other wall has a set from the same day.'}</p>
    </div>
  );
}

type Props = {
  climbId: string;
  value: RowFields;
  set: SetField;
  colors: readonly SetterColor[];
  staff: readonly SetterStaff[];
  kind: WallKind;
  /** Nothing can be changed (a stripped climb, or a slot someone else holds). */
  readOnly: boolean;
  /** Colour and grade come from the day's plan: shown, not changed. */
  planned?: boolean;
  wall: WallDrawing | null;
  others: OtherClimb[];
  /** The gym's tags: the Tags row's names and picker. */
  tags: SetterTag[];
  /** The Media row's content (photos and video); the row is left out while media is off. */
  media: ReactNode;
  /** The Comments & ratings row, after Name; the entry sheet has none. */
  feedback?: ReactNode;
  /** Which row starts open. */
  initiallyOpen?: RowName | null;
  /** The Wall row; left out (the entry sheet) there is none. */
  move?: WallMove;
};

export type RowName = 'colour' | 'setter' | 'notes' | 'wall' | 'location' | 'media' | 'tags' | 'points' | 'name';

export function ClimbRows({ climbId, value: v, set, colors, staff, kind, readOnly, planned = false, wall, others, media, feedback, tags, initiallyOpen = null, move }: Props) {
  const [open, setOpen] = useState<RowName | null>(initiallyOpen);
  // Two or more setters on the climb start the row on Collab, otherwise on Solo.
  const [setterMode, setSetterMode] = useState<SetterMode>(v.setterIds.length >= 2 ? 'collab' : 'solo');
  const mediaOn = useMediaEnabled();
  const toggle = (r: RowName) => setOpen(open === r ? null : r);
  const color = colors.find((k) => k.id === v.colorId);
  const setters = v.setterIds.map((id) => staff.find((s) => s.id === id)?.name).filter(Boolean) as string[];
  // Picked another wall: the drawing on hand is the old wall's, so the Location row waits for the save.
  const movedTo = move && move.wallId !== move.home.id ? (move.choices?.find((w) => w.id === move.wallId) ?? { id: move.wallId, name: 'the new wall' }) : null;

  return (
    <div className="flex flex-col">
      <Row
        label={
          <span className="flex min-w-0 items-center gap-3 text-heading font-semibold">
            <ColorBar color={color} />
            <span className="truncate">
              {color?.name ?? 'Undecided'}, {gradeLabel(v.grade, kind)}
            </span>
          </span>
        }
        open={open === 'colour'}
        onToggle={() => toggle('colour')}
      >
        <ColourGradePicker colors={colors} kind={kind} colorId={v.colorId} grade={v.grade} disabled={readOnly || planned} onColor={(id) => set('colorId', id)} onGrade={(g) => set('grade', g)} />
        {planned && <p className="text-meta text-fg-muted">This climb’s colour and grade come from the day’s plan. Change them in Plan a day.</p>}
      </Row>

      <Row label="Setter" summary={setters.join(', ') || 'None'} open={open === 'setter'} onToggle={() => toggle('setter')}>
        <SetterChoices ids={v.setterIds} staff={staff} mode={setterMode} onMode={setSetterMode} set={set} readOnly={readOnly} />
      </Row>

      <Row label="Notes" summary={v.notes ?? ''} open={open === 'notes'} onToggle={() => toggle('notes')}>
        <textarea aria-label="Notes" className={`${input} min-h-24 py-2`} maxLength={500} disabled={readOnly} value={v.notes ?? ''} onChange={(e) => set('notes', e.target.value || null)} />
      </Row>

      {move && (
        <Row label="Wall" summary={movedTo?.name ?? move.home.name} open={open === 'wall'} onToggle={() => toggle('wall')}>
          <WallChoices {...move} disabled={readOnly} />
        </Row>
      )}

      <Row
        label="Location"
        summary={v.pin ? <RemixIcon name="check" className="size-6 text-indigo" /> : 'Not placed'}
        open={open === 'location'}
        onToggle={() => toggle('location')}
      >
        {movedTo ? (
          <p className="text-body text-fg-muted">Place it on {movedTo.name} after saving.</p>
        ) : wall ? (
          <div className="-mx-5">
            <WallView3D
              compact
              polyline={wall.polyline}
              zone={wall.zone}
              pads={wall.pads}
              parts={wall.parts}
              angle={wall.angle}
              focusClimbId={climbId}
              climbs={[...others, { id: climbId, pin: v.pin, hex: color?.hex ?? '#888888', hex2: color?.hex2 ?? null, label: gradeLabel(v.grade, kind) }]}
              onPick={readOnly ? undefined : (pt) => set('pin', pt)}
            />
          </div>
        ) : (
          <p className="text-body text-fg-muted">Loading the wall…</p>
        )}
        {!readOnly && !movedTo && <p className="text-meta text-fg-muted">{v.pin ? 'Tap the wall or the floor to move this climb.' : 'Tap the wall or the floor where this climb starts.'}</p>}
      </Row>

      {mediaOn && (
        <Row label="Media" open={open === 'media'} onToggle={() => toggle('media')}>
          {media}
        </Row>
      )}

      <Row label="Tags" summary={v.tags.map((k) => tagName(tags, k)).join(', ')} open={open === 'tags'} onToggle={() => toggle('tags')}>
        <StyleChips tags={tags} value={v.tags} onChange={(tags) => set('tags', tags)} disabled={readOnly} />
      </Row>

      <Row label="Points" summary={v.points ?? ''} open={open === 'points'} onToggle={() => toggle('points')}>
        <input
          aria-label="Points"
          className={input}
          inputMode="numeric"
          disabled={readOnly}
          value={v.points ?? ''}
          onChange={(e) => set('points', e.target.value === '' ? null : Math.min(10000, Number(e.target.value.replace(/\D/g, ''))))}
        />
      </Row>

      <CheckRow label="Benchmark" checked={v.benchmark} disabled={readOnly} onChange={(b) => set('benchmark', b)} />
      <CheckRow label="Gem" checked={v.gem} disabled={readOnly} onChange={(b) => set('gem', b)} />

      <Row label="Name" summary={v.name ?? ''} open={open === 'name'} onToggle={() => toggle('name')}>
        <input aria-label="Name" className={input} maxLength={60} disabled={readOnly} value={v.name ?? ''} onChange={(e) => set('name', e.target.value || null)} />
      </Row>

      {feedback}

      <div className="flex flex-wrap gap-x-6 gap-y-4 pt-4">
        <Scale tall label="Risk" value={v.risk} onChange={(n) => !readOnly && set('risk', n)} />
        <Scale tall label="Intensity" value={v.intensity} onChange={(n) => !readOnly && set('intensity', n)} />
        <Scale tall label="Complexity" value={v.complexity} onChange={(n) => !readOnly && set('complexity', n)} />
      </div>
    </div>
  );
}
