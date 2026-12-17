// The numbers behind the map board (docs/plan/setter-map-board.md): each lit zone's spots along its wall line, who holds
// them, its sections, which pool slot a painted spot takes, and which sections go back. Pure; MapBoard only draws it.
import { SETTER_STATUS, placeInSections, type SetterClimb, type SetterColor, type SetterDay } from '@vekt/shared';
import { poolOf } from './board';

export type DayWall = SetterDay['walls'][number];
type Pt = [number, number];

/** A setter as two initials, first and last name ("Juliana Reyes" is JR); a one-word name keeps its first two letters ("Ju"). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 1).toUpperCase() + words[0]!.slice(1, 2).toLowerCase();
  return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
}

/** A place on a zone's wall: the climb in it (null while nobody has given it a grade and colour) and who holds its stretch. */
export type Spot = { wallId: string; stretch: number; pos: number; climb: SetterClimb | null; holder: string | null; at: Pt };

export const spotKey = (s: Pick<Spot, 'wallId' | 'stretch' | 'pos'>): string => `${s.wallId}|${s.stretch}|${s.pos}`;

const live = (w: DayWall): SetterClimb[] => (w.set?.climbs ?? []).filter((c) => !c.stripped);

/** How many stretches the wall's line is cut into, as the worker's `sectionsFor` counts them. */
export const stretchCountOf = (w: DayWall): number => Math.max(Math.ceil(live(w).length / Math.max(1, w.stretchSize)), w.stretches.length, 1);

/**
 * A zone's spots in wall order: one for each of the set's slots, stretch by stretch, plus any climb placed past them. Each
 * sits where the worker puts that place's pin (placeInSections), so the board snaps to the wall line as the worker does.
 */
export function spotsOf(w: DayWall, line: Pt[]): Spot[] {
  if (!w.set) return [];
  const climbs = live(w);
  const size = Math.max(1, w.stretchSize);
  const count = stretchCountOf(w);
  const holder = new Map(w.stretches.map((s) => [s.n, s.staffId]));
  const out: Spot[] = [];
  for (let n = 0; n < count; n++)
    for (let pos = 0; pos < size; pos++) {
      const climb = climbs.find((c) => c.stretch === n && c.pos === pos) ?? null;
      if (!climb && n * size + pos >= climbs.length) continue;
      out.push({ wallId: w.id, stretch: n, pos, climb, holder: climb?.claimedBy ?? holder.get(n) ?? null, at: placeInSections(line, count, size, n, pos) });
    }
  return out;
}

/** A wall's sections, one per stretch that has a spot, in wall order: who holds it and its first and last spot. */
export function sectionsOf(w: DayWall, spots: Spot[]): { n: number; holder: string | null; from: Spot; to: Spot }[] {
  const out: { n: number; holder: string | null; from: Spot; to: Spot }[] = [];
  for (const s of spots) {
    const last = out[out.length - 1];
    if (last?.n === s.stretch) last.to = s;
    else out.push({ n: s.stretch, holder: w.stretches.find((x) => x.n === s.stretch)?.staffId ?? null, from: s, to: s });
  }
  return out;
}

/** The pool slot an empty spot takes when it is painted: the first planned at that grade, else the easiest left; never one in `skip` (lost to another setter). */
export const slotFor = (w: DayWall, grade: number | null, skip: ReadonlySet<string> = new Set()): SetterClimb | undefined => {
  const pool = poolOf(w).filter((c) => !skip.has(c.id));
  return pool.find((c) => c.grade === grade) ?? pool[0];
};

/** Whether any boulder in stretch `n` of the wall is marked finished: such a section is never given back. */
export const finishedIn = (w: DayWall, n: number): boolean => live(w).some((c) => c.stretch === n && c.status >= SETTER_STATUS.COMPLETE);

/** How many boulders are placed in stretch `n` of the wall, finished or not. */
export const placedIn = (w: DayWall, n: number): number => live(w).filter((c) => c.stretch === n).length;

/**
 * The sections `me` holds today, on any wall still being set, that go back when they take `keep`: only empty ones. A
 * section with a boulder placed in it, finished or not, is never given back on its own (owner report 2026-12-17), nor one
 * in `drafted` (`wallId|n`: a grade tapped there and not written yet).
 */
export function toGiveBack(day: Pick<SetterDay, 'walls'>, me: string, keep: { wallId: string; n: number }, drafted: ReadonlySet<string> = new Set()): { setId: string; n: number }[] {
  return day.walls.flatMap((w) =>
    w.set?.status === 'pending'
      ? w.stretches
          .filter((s) => s.staffId === me && !(w.id === keep.wallId && s.n === keep.n) && placedIn(w, s.n) === 0 && !drafted.has(`${w.id}|${s.n}`))
          .map((s) => ({ setId: w.set!.id, n: s.n }))
      : [],
  );
}

/** Hold colours on the board, with yellow a clear lemon and orange a deep orange so the two never read alike. */
export function boardHex(c: Pick<SetterColor, 'name' | 'hex'>): string {
  const name = c.name.trim().toLowerCase();
  if (name === 'yellow') return '#F7E23B';
  if (name === 'orange') return '#F2620F';
  return c.hex;
}

/** Dark hold colours (black) get a white edge and white text, so a black boulder never looks like an empty spot. */
export const isDark = (hex: string): boolean => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(n)) return false;
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) < 60;
};

/** The tray's colours: warm first, then cool, then black and white (the neutrals), each group in the gym's own order. */
export function trayColors(colors: SetterColor[]): { warm: SetterColor[]; rest: SetterColor[] } {
  const by = (f: SetterColor['family']) => colors.filter((c) => c.family === f).sort((a, b) => a.sort - b.sort);
  return { warm: by('warm'), rest: [...by('cool'), ...by('neutral')] };
}
