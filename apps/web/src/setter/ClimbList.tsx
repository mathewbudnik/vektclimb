// VEKT's own climb list for the setter side (2026-12-16), replacing Plastic's climb card. The look is not settled: the
// owner picks it from new mock-ups (one climb's card, and the whole list grouped by zone, then grade). So the pieces are
// apart, each swappable on its own:
//   ZoneHeader    the zone's line: its name and the facts every climb shares (summaryLine)
//   gradeSections the climbs cut into grades (pure), drawn by GradeSection
//   ClimbRow      one climb: what it shows and the two taps (open, done)
// The data (RowClimb, rowClimbOf, placesOf) and the taps don't change with the look. Two interim looks, picked by
// CLIMB_LIST:
//   'ledger' (A): zone header, grade sections, one 52 px ClimbRow per climb: the grade chip in the hold colour, where it
//                 sits ("3rd from left"), the setter's initials, then the done tick. The row opens the climb; the tick
//                 marks it Complete or Not set.
//   'board'  (B): one row per stretch, as the crew splits the wall: the holder's initials, the stretch's grade chips in
//                 wall order, and how many are complete. A chip opens its climb.
// The facts every climb shares (the wall, how many, how many placed) sit once in the line above the list. The hold colour
// is on the grade chip and the tick only. A climb with nothing to do on tap (a read-only gym) draws no button.
// It only shows the climbs and reports taps; the screens decide what a tap does.
import type { ReactNode } from 'react';
import type { SetterClimb, SetterColor } from '@vekt/shared';
import { SETTER_STATUS } from '@vekt/shared';
import { GradeChip } from '../design/sheetKit';
import { RemixIcon } from '../design/remixIcons';
import { ordinal } from '../log/TickRows';
import { holdLook } from '../map/holdLook';
import { gradeLabel } from './grades';
import { initialsOf } from './sections/SectionStrip';
import { leftToRight } from './zone/zoneList';

export type RowVariant = 'ledger' | 'board';

/** The owner's pick between the two lists: 'ledger' (A) or 'board' (B). */
export const CLIMB_LIST: RowVariant = 'ledger';

/** The list drawn: CLIMB_LIST, or VITE_CLIMB_LIST on a dev build so both can be looked at without an edit. */
export const climbListVariant = (env: string | undefined = import.meta.env.VITE_CLIMB_LIST): RowVariant => (env === 'ledger' || env === 'board' ? env : CLIMB_LIST);

export type RowClimb = {
  id: string;
  /** As setters read it: V4, 5.10a. */
  grade: string;
  /** The stored grade, for grouping and order; null with no grade. */
  gradeValue: number | null;
  /** The hold's hex, or null with no colour. */
  hex: string | null;
  colourName: string;
  /** 1 for the climb furthest left, counted over the whole set; null when it has no place yet. */
  place: number | null;
  setterName: string | null;
  /** The stretch it belongs to on a planned set; null for climbs that never had one (Plastic's). */
  stretch: number | null;
  done: boolean;
  placed: boolean;
};

/** Each climb's place from the left over the whole set (not the filtered list), 1 first. Climbs with no place are left out. */
export function placesOf(climbs: SetterClimb[]): Map<string, number> {
  const ranked = climbs.filter((c) => Number.isFinite(leftToRight(c))).sort((a, b) => leftToRight(a) - leftToRight(b));
  return new Map(ranked.map((c, i) => [c.id, i + 1]));
}

/** A wall's climb as the list draws it. */
export function rowClimbOf(c: SetterClimb, o: { colors: Map<string, Pick<SetterColor, 'name' | 'hex'>>; staffName: (id: string) => string | undefined; kind: 'boulder' | 'rope'; places: Map<string, number> }): RowClimb {
  const colour = c.colorId ? o.colors.get(c.colorId) : undefined;
  // Who set it, else who holds it on a planned set (a slot's setter is only written when it is finished).
  const who = [...c.setterIds, ...(c.claimedBy ? [c.claimedBy] : [])].map(o.staffName).find((s) => s !== undefined);
  return {
    id: c.id,
    grade: gradeLabel(c.grade, o.kind),
    gradeValue: c.grade,
    hex: colour?.hex ?? null,
    colourName: colour?.name ?? 'No colour',
    place: o.places.get(c.id) ?? null,
    setterName: who ?? null,
    stretch: c.stretch,
    done: c.status >= SETTER_STATUS.COMPLETE,
    placed: c.pin !== null,
  };
}

/** "Comp Wall 17 · 15 climbs · 9 placed · 6 complete": the wall's shared facts; placed and complete only while some aren't. */
export function summaryLine(wallName: string | null, climbs: Pick<RowClimb, 'done' | 'placed'>[]): string {
  const n = climbs.length;
  const placed = climbs.filter((c) => c.placed).length;
  const done = climbs.filter((c) => c.done).length;
  return [wallName, `${n} ${n === 1 ? 'climb' : 'climbs'}`, placed < n ? `${placed} placed` : null, done < n ? `${done} complete` : null].filter(Boolean).join(' · ');
}

const where = (c: RowClimb): string => {
  const place = c.place === null ? null : `${ordinal(c.place)} from left`;
  if (c.placed) return place ?? 'On the wall';
  return place ? `${place} · no spot yet` : 'No spot yet';
};

const nameOf = (c: RowClimb) => `${c.colourName} ${c.grade}`;

/** The hold's fill, ink and edge for the tick, as the grade chip paints it; a quiet light fill with no colour. */
function tickLook(hex: string | null): { background: string; color: string; boxShadow?: string } {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex?.trim() ?? '')?.[1];
  if (!h) return { background: '#E4E3E8', color: '#16141C' };
  const look = holdLook(`#${h}`, true);
  return { background: look.background, color: look.color, boxShadow: look.family === 'black' ? `inset 0 0 0 1px ${look.edge}` : undefined };
}

/** Status where it can't be changed from the list: a bare tick in the hold colour, or "Not set". Nothing like a button. */
function StatusMark({ c }: { c: RowClimb }) {
  if (!c.done) return <span className="text-[13px] text-fg-muted">Not set</span>;
  const look = tickLook(c.hex);
  const ink = look.boxShadow ? '#E4E3E8' : look.background;
  return (
    <span data-tick="done" style={{ color: ink }}>
      <RemixIcon name="check" className="size-5" />
      <span className="sr-only">Complete</span>
    </span>
  );
}

/** Complete: a circle in the hold colour with a tick. Not complete: an empty ring. */
function Tick({ c, size }: { c: RowClimb; size: 'row' | 'badge' }) {
  const box = size === 'row' ? 'size-6' : 'size-4';
  const icon = size === 'row' ? 'size-4' : 'size-3';
  if (!c.done) return <span aria-hidden="true" data-tick="open" className={`${box} block rounded-full border-2 border-white/30`} />;
  const look = tickLook(c.hex);
  return (
    <span aria-hidden="true" data-tick="done" className={`${box} grid place-items-center rounded-full`} style={look}>
      <RemixIcon name="check" className={icon} />
    </span>
  );
}

/** The picked mark in select and tag mode: the kit's check circle (SheetRow's). */
const Picked = ({ on }: { on: boolean }) => (
  <span aria-hidden="true" data-picked={on || undefined} className={`grid size-[22px] place-items-center rounded-full ${on ? 'bg-fg text-[#121214]' : 'border border-white/25'}`}>
    {on && <RemixIcon name="check" className="size-4" />}
  </span>
);

export type ClimbListProps = {
  /** In the order to list them (the board lays them out left to right whatever this order is). */
  climbs: RowClimb[];
  /** The line above the list (summaryLine). */
  summary: string;
  variant?: RowVariant;
  /** Opens the climb (or, in select and tag mode, picks it). Without it the list is read only. */
  onOpen?: (id: string) => void;
  /** Marks it Complete, or back to Not set. Without it the tick is shown as status only. */
  onDone?: (id: string) => void;
  /** Select or tag mode: each climb shows whether it is picked, and a tap picks it. */
  picked?: ReadonlySet<string>;
  /** The label for a pick ("Tag Red V4 on Hummingbird 7 with League Boulder"); "Select <climb>" by default. */
  pickLabel?: (c: RowClimb) => string;
  /** The climb last opened, lit as its dot is on the wall drawing. */
  lit?: string | null;
};

/** The list: the zone's header, then the climbs (the ledger's grade sections, or the stretch board). */
export function ClimbList({ variant = climbListVariant(), ...p }: ClimbListProps) {
  return (
    <section data-climb-list={variant} className="px-4 pt-2 pb-4 lg:px-0">
      <ZoneHeader summary={p.summary} />
      {variant === 'board' ? <Board {...p} /> : <Ledger {...p} />}
    </section>
  );
}

/** The zone's line over its climbs: the shared facts, said once. */
export function ZoneHeader({ summary }: { summary: string }) {
  return <p data-zone-header className="pb-2 text-[13px] text-fg-muted tabular-nums">{summary}</p>;
}

export type GradeGroup = { key: string; label: string; climbs: RowClimb[] };

/** The climbs cut into grades, easiest first, no grade last; each keeps the order it was given in. */
export function gradeSections(climbs: RowClimb[]): GradeGroup[] {
  const groups = new Map<string, GradeGroup & { at: number }>();
  for (const c of climbs) {
    const key = c.gradeValue === null ? 'none' : String(c.gradeValue);
    const g = groups.get(key) ?? { key, label: c.gradeValue === null ? 'No grade' : c.grade, climbs: [], at: c.gradeValue ?? Number.POSITIVE_INFINITY };
    g.climbs.push(c);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => a.at - b.at).map(({ at: _at, ...g }) => g);
}

const group = 'overflow-hidden rounded-[14px] bg-white/[0.06] lg:max-w-2xl [&>*+*]:border-t [&>*+*]:border-white/[0.08]';

/** One grade's climbs under a quiet title: "V4 · 3". */
export function GradeSection({ label, count, children }: { label: string; count: number; children: ReactNode }) {
  return (
    <section data-grade-section={label} className="pt-3 first:pt-0">
      <h3 className="px-1 pb-1.5 text-[13px] font-semibold text-fg-muted tabular-nums">
        {label} · {count}
      </h3>
      <ul className={group}>{children}</ul>
    </section>
  );
}

type RowTaps = Pick<ClimbListProps, 'onOpen' | 'onDone' | 'pickLabel'> & { picking: boolean; on: boolean; lit: boolean };

/** One climb. Its look is the part the owner's pick replaces; the taps and DOM hooks (climb-card-<id>, data-climb-card,
 *  the open button first) stay. */
export function ClimbRow({ c, onOpen, onDone, pickLabel, picking, on, lit }: { c: RowClimb } & RowTaps) {
  const label = picking ? (pickLabel?.(c) ?? `Select ${nameOf(c)}`) : `${nameOf(c)}, ${where(c)}${c.setterName ? `, ${c.setterName}` : ''}`;
  const body = (
    <>
      <GradeChip grade={c.grade} colour={c.hex} size="md" />
      <span className={`min-w-0 flex-1 truncate text-[16px] ${c.placed ? '' : 'text-fg-muted'}`}>{where(c)}</span>
      <span className="w-7 shrink-0 text-right text-[13px] font-semibold text-fg-muted">{c.setterName ? initialsOf(c.setterName) : ''}</span>
    </>
  );
  return (
    <li id={`climb-card-${c.id}`} data-climb-card={c.id} data-lit={(!picking && lit) || undefined} className={`flex h-[52px] scroll-mt-32 items-center ${!picking && lit ? 'bg-white/[0.06]' : ''}`}>
      {onOpen ? (
        <button type="button" aria-label={label} aria-pressed={picking ? on : undefined} onClick={() => onOpen(c.id)} className="vekt-glass-row flex h-full min-w-0 flex-1 cursor-pointer items-center gap-3 pl-4 text-left active:bg-white/[0.05]">
          {body}
        </button>
      ) : (
        <span className="flex h-full min-w-0 flex-1 items-center gap-3 pl-4">{body}</span>
      )}
      {picking ? (
        <span className="grid w-12 shrink-0 place-items-center">
          <Picked on={on} />
        </span>
      ) : onDone ? (
        <button type="button" aria-label={`${nameOf(c)} complete`} aria-pressed={c.done} onClick={() => onDone(c.id)} className="mr-0.5 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full active:bg-white/[0.08]">
          <Tick c={c} size="row" />
        </button>
      ) : (
        <span className="grid min-w-12 shrink-0 place-items-center pr-3">
          <StatusMark c={c} />
        </span>
      )}
    </li>
  );
}

function Ledger({ climbs, onOpen, onDone, picked, pickLabel, lit }: Omit<ClimbListProps, 'summary' | 'variant'>) {
  const picking = picked !== undefined;
  return (
    <div className="lg:max-w-2xl">
      {gradeSections(climbs).map((g) => (
        <GradeSection key={g.key} label={g.label} count={g.climbs.length}>
          {g.climbs.map((c) => (
            <ClimbRow key={c.id} c={c} onOpen={onOpen} onDone={onDone} pickLabel={pickLabel} picking={picking} on={picked?.has(c.id) ?? false} lit={lit === c.id} />
          ))}
        </GradeSection>
      ))}
    </div>
  );
}

export type Stretch = { key: string; setterName: string | null; climbs: RowClimb[] };

/** The board's rows: the climbs left to right, cut into their stretches. Climbs with no stretch go in runs of `size`. */
export function stretchesOf(climbs: RowClimb[], size = 4): Stretch[] {
  const order = [...climbs].sort((a, b) => (a.place ?? Number.POSITIVE_INFINITY) - (b.place ?? Number.POSITIVE_INFINITY));
  const out: Stretch[] = [];
  let loose = 0;
  for (const c of order) {
    const key = c.stretch !== null ? `s${c.stretch}` : `r${Math.floor(loose++ / size)}`;
    const last = out[out.length - 1];
    const s = last?.key === key ? last : out.find((x) => x.key === key);
    if (s) s.climbs.push(c);
    else out.push({ key, setterName: null, climbs: [c] });
  }
  for (const s of out) s.setterName = s.climbs.find((c) => c.setterName)?.setterName ?? null;
  return out;
}

function Board({ climbs, onOpen, picked, pickLabel, lit }: Omit<ClimbListProps, 'summary' | 'variant'>) {
  const picking = picked !== undefined;
  return (
    <ul className={group}>
      {stretchesOf(climbs).map((s) => {
        const done = s.climbs.filter((c) => c.done).length;
        return (
          <li key={s.key} data-stretch={s.key} className="flex min-h-[52px] items-center gap-2 pr-4 pl-4">
            <span className="w-7 shrink-0 text-[13px] font-semibold text-fg-muted">
              <span aria-hidden="true">{s.setterName ? initialsOf(s.setterName) : '–'}</span>
              <span className="sr-only">{s.setterName ?? 'Nobody yet'}</span>
            </span>
            <ul className="flex min-w-0 flex-1 flex-wrap">
              {s.climbs.map((c) => {
                const on = picked?.has(c.id) ?? false;
                const label = picking ? (pickLabel?.(c) ?? `Select ${nameOf(c)}`) : `${nameOf(c)}, ${where(c)}, ${c.done ? 'complete' : 'not set'}`;
                const chip = (
                  <span className={`relative grid place-items-center rounded-[10px] p-0.5 ${on || (!picking && lit === c.id) ? 'ring-2 ring-fg' : ''}`}>
                    <GradeChip grade={c.grade} colour={c.hex} size="md" />
                    {c.done && (
                      <span className="absolute -top-1.5 -right-1.5 rounded-full ring-2 ring-[#1c1c20]">
                        <Tick c={c} size="badge" />
                      </span>
                    )}
                    {!c.placed && <span aria-hidden="true" data-unplaced className="absolute -right-1 -bottom-1 size-2.5 rounded-full border-[1.5px] border-white/70 bg-[#1c1c20]" />}
                  </span>
                );
                return (
                  <li key={c.id} id={`climb-card-${c.id}`} data-climb-card={c.id} data-lit={(!picking && lit === c.id) || undefined} className="scroll-mt-32">
                    {onOpen ? (
                      <button type="button" aria-label={label} aria-pressed={picking ? on : undefined} onClick={() => onOpen(c.id)} className="grid h-12 min-w-12 cursor-pointer place-items-center rounded-[12px] active:bg-white/[0.08]">
                        {chip}
                      </button>
                    ) : (
                      <span className="grid h-12 min-w-12 place-items-center">
                        {chip}
                        <span className="sr-only">{label}</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            <span className="shrink-0 text-[13px] text-fg-muted tabular-nums">
              {done} of {s.climbs.length}
              <span className="sr-only"> complete</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
