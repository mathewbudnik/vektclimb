// Plastic's climb dialog as rows: the top line (Date set, a status button, ⋮, ×), then one row each for colour + grade,
// Setter, Notes, Location, Media, Tags, Points, Benchmark, Gem and Name, in Plastic's order. The climb page adds a Wall
// row before Location (Plastic has none): it moves the climb to another wall set the same day. A row opens in place, as
// Plastic's Location does. VEKT's own Risk, Intensity and Complexity sit last. The rows only show and report changes;
// the entry sheet and the climb page each keep their own save. Plastic's Comments & ratings row is the climb page's
// read-only FeedbackRow (counts only: VEKT has no climber comments or star ratings), passed in as `feedback`.
//
// In the glass kit's look (owner, 2026-12-14): the rows sit in the kit's rounded groups (design/sheetKit.tsx SheetRows),
// sentence case, Benchmark and Gem as switches, the setters and walls as rows with a check. An open row's content shows
// under its group and the rows after it start a new group, so a list that opens is never a group inside a group.
import { Fragment, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { SETTER_STATUS, type ClimbEdit, type MoveWall, type SetterColor, type SetterStaff, type SetterTag, type WallKind } from '@vekt/shared';
import type { Part } from '@vekt/geometry';
import { GlassButton } from '../../design/GlassButton';
import { pressFeedback } from '../../design/haptics';
import { SPRING_BACK } from '../../design/press';
import { RemixIcon } from '../../design/remixIcons';
import { useSheet } from '../../design/sheetContext';
import { useMediaEnabled } from '../apiMedia';
import { Scale, fromDay, input, toDay } from '../fields';
import { gradeLabel } from '../grades';
import { StyleChips } from '../StyleChips';
import { tagName } from '../tags';
import { ColorBar } from '../Swatch';
import { WallView3D } from '../WallView3D';
import { CheckMark, rowButton, rowGroup, switchLook } from '../zone/ZoneParts';
import { ColourGradePicker } from './ColourGradePicker';
import '../../design/glass.css';

type Pt = [number, number];

/** The fields the rows show and change. */
export type RowFields = Pick<ClimbEdit, 'colorId' | 'grade' | 'setterIds' | 'notes' | 'pin' | 'tags' | 'points' | 'benchmark' | 'gem' | 'name' | 'risk' | 'intensity' | 'complexity'>;
export type SetField = <K extends keyof RowFields>(k: K, v: RowFields[K]) => void;

/** A neighbouring climb, drawn faded beside this one in the Location row. */
export type OtherClimb = { id: string; pin: Pt | null; hex: string; hex2: string | null; label: string };
export type WallDrawing = { polyline: Pt[]; zone: Pt[] | null; pads: Pt[][]; parts?: Part[] | null; angle?: number };

export type MenuItem = { label: string; onClick: () => void; disabled?: boolean };

/** A small list that drops from a button, on the kit's menu glass (design/GlassMenu.tsx); a tap outside closes it.
 *  Not the kit's GlassMenu itself: these items can be greyed out (Move left at the left end), which it has no way to show. */
function Menu({ items, onClose }: { items: MenuItem[]; onClose: () => void }) {
  return (
    <>
      <button type="button" tabIndex={-1} aria-label="Close the menu" className="fixed inset-0 z-10 cursor-default" onClick={onClose} />
      <div role="menu" className="vekt-glass-menu absolute right-0 top-full z-20 mt-2 flex min-w-52 flex-col overflow-hidden rounded-[20px] py-1.5">
        {items.map((it, i) => (
          <button
            key={it.label}
            type="button"
            role="menuitem"
            disabled={it.disabled}
            className={`vekt-glass-row flex h-11 items-center px-4 text-left text-[16px] disabled:opacity-40 ${i ? 'vekt-glass-sep' : ''}`}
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
      <span aria-hidden="true" className={`size-3.5 shrink-0 rounded-[3px] border-2 border-[#79C1B4] ${done ? 'bg-[#79C1B4]' : ''}`} />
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
  /** × at the end of the line. Left out on the climb page (its back button does the same), and inside a glass sheet,
   *  whose header has its own Close. */
  onClose?: () => void;
};

/** Plastic's top line: Date set, the status button, ⋮ and ×. */
export function ClimbTop({ dateSet, onDate, status, statusChoices, onStatus, menu, onClose }: TopProps) {
  const [open, setOpen] = useState<'status' | 'more' | null>(null);
  const { inSheet } = useSheet();
  const canStatus = !!onStatus && !!statusChoices?.length;
  return (
    <div className="flex items-center gap-2">
      <label className="flex min-w-0 flex-1 flex-col text-[13px] font-semibold text-[#9A99A2] sm:flex-row sm:items-center sm:gap-2">
        <span className="shrink-0 whitespace-nowrap">Date set</span>
        <input
          className="min-h-9 w-full min-w-0 rounded-lg bg-transparent text-[16px] font-normal text-fg outline-none disabled:opacity-100 sm:min-h-11"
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
            className="vekt-glass vekt-press inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-[14px] font-semibold"
            onClick={() => setOpen(open === 'status' ? null : 'status')}
          >
            <StatusMark status={status.value} name={status.name} />
          </button>
        ) : (
          <span className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/[0.06] px-3.5 text-[14px] font-semibold" aria-label={`Status: ${status.name}`}>
            <StatusMark status={status.value} name={status.name} />
          </span>
        )}
        {open === 'status' && canStatus && (
          <Menu items={statusChoices!.map((s) => ({ label: s.name, onClick: () => onStatus!(s.status) }))} onClose={() => setOpen(null)} />
        )}
      </div>
      {menu.length > 0 && (
        <div className="relative">
          <GlassButton aria-label="More" aria-haspopup="menu" aria-expanded={open === 'more'} className="size-11" onClick={() => setOpen(open === 'more' ? null : 'more')}>
            <RemixIcon name="moreVertical" className="size-[22px]" />
          </GlassButton>
          {open === 'more' && <Menu items={menu} onClose={() => setOpen(null)} />}
        </div>
      )}
      {onClose && !inSheet && (
        <GlassButton aria-label="Close" className="size-11" onClick={onClose}>
          <RemixIcon name="close" className="size-[22px]" />
        </GlassButton>
      )}
    </div>
  );
}

/** One row's tap target, the kit's row look: its label, what it holds now, and a chevron that turns down while open. */
function RowHead({ label, summary, open, onToggle }: { label: ReactNode; summary?: ReactNode; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-expanded={open} className={rowButton} onClick={onToggle}>
      {typeof label === 'string' ? <span className="shrink-0">{label}</span> : label}
      <span className="flex min-w-0 flex-1 items-center justify-end gap-2 truncate text-[15px] text-[#9A99A2]">{summary}</span>
      <RemixIcon name="arrowRightS" className={`size-5 shrink-0 text-[#6F6E76] transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
    </button>
  );
}

/** A yes/no row (Benchmark, Gem), Apple's switch in the kit's teal: the whole row is the tap target. */
function SwitchRow({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled: boolean }) {
  return (
    <label className={`${rowButton} relative cursor-pointer justify-between has-[:disabled]:cursor-default`}>
      <span>{label}</span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true" className={`${switchLook} peer-disabled:opacity-40`} />
    </label>
  );
}

/** A row in the list: its head in a group, and what shows under the group while it is open. */
type Item = { key: string; head: ReactNode; body?: ReactNode };

/** The rows in the kit's rounded groups. An open row ends its group: its content follows, and the next rows start a new one. */
function Groups({ items }: { items: Item[] }) {
  const out: ReactNode[] = [];
  let heads: Item[] = [];
  const flush = () => {
    if (heads.length) out.push(<div key={`g-${heads[0]!.key}`} className={rowGroup}>{heads.map((h) => <Fragment key={h.key}>{h.head}</Fragment>)}</div>);
    heads = [];
  };
  for (const it of items) {
    heads.push(it);
    if (it.body) {
      flush();
      out.push(<div key={`b-${it.key}`} className="flex flex-col gap-3 pb-2">{it.body}</div>);
    }
  }
  flush();
  return <>{out}</>;
}

/** The pill under the picked half of Solo | Collab; it slides across (the zone tabs' look). */
const ModePill = () => <motion.span layoutId="setter-mode" aria-hidden="true" className="absolute inset-0 -z-10 rounded-full bg-white/[0.13]" transition={SPRING_BACK} />;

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
  // The text comes first in each button and the pill or check after it (the climb tests read the buttons that way).
  return (
    <div className="flex flex-col gap-3">
      <div className="vekt-glass flex rounded-full p-[3px]" role="group" aria-label="Solo or collab">
        {(['solo', 'collab'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => {
              if (m !== mode) pressFeedback('tick');
              onMode(m);
            }}
            className={`relative isolate flex h-10 flex-1 items-center justify-center rounded-full px-4 text-[15px] ${mode === m ? 'font-semibold text-fg' : 'font-medium text-[#A9A8B0]'}`}
          >
            {m === 'solo' ? 'Solo' : 'Collab'}
            {mode === m && <ModePill />}
          </button>
        ))}
      </div>
      {staff.length === 0 ? (
        <p className="px-1 text-[15px] text-[#9A99A2]">No setters added yet.</p>
      ) : (
        <div className={rowGroup}>
          {staff.map((s) => (
            <button key={s.id} type="button" className={rowButton} disabled={readOnly} aria-pressed={ids.includes(s.id)} onClick={() => tap(s.id)}>
              {s.name}
              <CheckMark on={ids.includes(s.id)} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The Wall row's choices: the climb's own wall first, then the walls set the same day. */
export function WallChoices({ wallId, home, choices, logged = false, onWall, disabled }: WallMove & { disabled: boolean }) {
  if (choices === null) return <p className="px-1 text-[15px] text-[#9A99A2]">Loading the walls…</p>;
  // Each send holds the wall it was logged on, so a logged climb moving would leave its sends behind.
  if (logged) return <p className="px-1 text-[15px] text-[#9A99A2]">Climbers have logged this climb on {home.name}, so it stays there. If it’s on the wrong wall, strip it here and add it on the right one.</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className={rowGroup}>
        {[home, ...choices].map((w) => (
          <button key={w.id} type="button" className={rowButton} disabled={disabled} aria-pressed={w.id === wallId} onClick={() => onWall(w.id)}>
            {w.name}
            <CheckMark on={w.id === wallId} />
          </button>
        ))}
      </div>
      <p className="px-1 text-[13px] text-[#9A99A2]">{choices.length ? 'A climb can move to a wall with a set from the same day. Its spot is cleared, so place it again after saving.' : 'No other wall has a set from the same day.'}</p>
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

  // Each row's head, and its content while it is open.
  const row = (key: RowName, label: ReactNode, summary: ReactNode, body: ReactNode): Item => ({
    key,
    head: <RowHead label={label} summary={summary} open={open === key} onToggle={() => toggle(key)} />,
    body: open === key ? body : undefined,
  });
  const items: Item[] = [
    row(
      'colour',
      <span className="flex min-w-0 items-center gap-3 py-1.5 text-[17px] font-semibold">
        <ColorBar color={color} />
        <span className="truncate">
          {color?.name ?? 'Undecided'}, {gradeLabel(v.grade, kind)}
        </span>
      </span>,
      undefined,
      <>
        <ColourGradePicker colors={colors} kind={kind} colorId={v.colorId} grade={v.grade} disabled={readOnly || planned} onColor={(id) => set('colorId', id)} onGrade={(g) => set('grade', g)} />
        {planned && <p className="px-1 text-[13px] text-[#9A99A2]">This climb’s colour and grade come from the day’s plan. Change them in Plan a day.</p>}
      </>,
    ),
    row('setter', 'Setter', setters.join(', ') || 'None', <SetterChoices ids={v.setterIds} staff={staff} mode={setterMode} onMode={setSetterMode} set={set} readOnly={readOnly} />),
    row('notes', 'Notes', v.notes ?? '', <textarea aria-label="Notes" className={`${input} min-h-24 py-2`} maxLength={500} disabled={readOnly} value={v.notes ?? ''} onChange={(e) => set('notes', e.target.value || null)} />),
    ...(move ? [row('wall', 'Wall', movedTo?.name ?? move.home.name, <WallChoices {...move} disabled={readOnly} />)] : []),
    row(
      'location',
      'Location',
      v.pin ? <RemixIcon name="check" className="size-6 text-[#79C1B4]" /> : 'Not placed',
      <>
        {movedTo ? (
          <p className="px-1 text-[15px] text-[#9A99A2]">Place it on {movedTo.name} after saving.</p>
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
          <p className="px-1 text-[15px] text-[#9A99A2]">Loading the wall…</p>
        )}
        {!readOnly && !movedTo && <p className="px-1 text-[13px] text-[#9A99A2]">{v.pin ? 'Tap the wall or the floor to move this climb, or drag its dot along the wall.' : 'Tap the wall or the floor where this climb starts.'}</p>}
      </>,
    ),
    ...(mediaOn ? [row('media', 'Media', undefined, media)] : []),
    row('tags', 'Tags', v.tags.map((k) => tagName(tags, k)).join(', '), <StyleChips tags={tags} value={v.tags} onChange={(tags) => set('tags', tags)} disabled={readOnly} />),
    row(
      'points',
      'Points',
      v.points ?? '',
      <input
        aria-label="Points"
        className={input}
        inputMode="numeric"
        disabled={readOnly}
        value={v.points ?? ''}
        onChange={(e) => set('points', e.target.value === '' ? null : Math.min(10000, Number(e.target.value.replace(/\D/g, ''))))}
      />,
    ),
    { key: 'benchmark', head: <SwitchRow label="Benchmark" checked={v.benchmark} disabled={readOnly} onChange={(b) => set('benchmark', b)} /> },
    { key: 'gem', head: <SwitchRow label="Gem" checked={v.gem} disabled={readOnly} onChange={(b) => set('gem', b)} /> },
    row('name', 'Name', v.name ?? '', <input aria-label="Name" className={input} maxLength={60} disabled={readOnly} value={v.name ?? ''} onChange={(e) => set('name', e.target.value || null)} />),
  ];

  return (
    <div className="flex flex-col gap-3">
      <Groups items={items} />

      {feedback}

      <div className="flex flex-wrap gap-x-6 gap-y-4 px-1 pt-2">
        <Scale tall label="Risk" value={v.risk} onChange={(n) => !readOnly && set('risk', n)} />
        <Scale tall label="Intensity" value={v.intensity} onChange={(n) => !readOnly && set('intensity', n)} />
        <Scale tall label="Complexity" value={v.complexity} onChange={(n) => !readOnly && set('complexity', n)} />
      </div>
    </div>
  );
}
