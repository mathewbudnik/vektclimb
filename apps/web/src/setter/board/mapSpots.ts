// The numbers behind the map board (docs/plan/setter-map-board.md): each lit zone's spots along its wall line, who holds
// them, warm colours side by side, and what tapping two of your own does. Pure; MapBoard only draws it.
import { placeInSections, type SetterClimb, type SetterColor, type SetterDay } from '@vekt/shared';

export type DayWall = SetterDay['walls'][number];
type Pt = [number, number];

/** A setter as two initials, first and last name ("Juliana Reyes" is JR); a one-word name keeps its first two letters ("Ju"). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 1).toUpperCase() + words[0]!.slice(1, 2).toLowerCase();
  return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
}

/**
 * Each setter's own colour (owner 2026-12-15): muted, mid-light tones, well away from every hold colour (red, orange,
 * yellow, pink, blue, green, purple, black, white, salmon, teal, grey), so a setter's ring never reads as a climb.
 */
// Ordered so setters numbered one after another get tones far apart (straw, steel, orchid, sage, clay, ...).
export const SETTER_TONES: readonly string[] = ['#D8C98F', '#8FA6D2', '#C99CC4', '#93B78C', '#B88A6C', '#A9C4C9', '#D3A7A0', '#A79CD6', '#B4B886', '#8C9AA8'];

/** A setter's tone: their kept number (setter_staff.mark), else one worked out from their id. */
export function toneOf(staff: { id: string; mark?: number | null }): string {
  if (staff.mark != null) return SETTER_TONES[((staff.mark % SETTER_TONES.length) + SETTER_TONES.length) % SETTER_TONES.length]!;
  let h = 0;
  for (const ch of staff.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return SETTER_TONES[h % SETTER_TONES.length]!;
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

/** The lowest stretch nobody holds that still has a spot in it, or null when every spot of the zone is taken. */
export function nextOpenStretch(w: DayWall): number | null {
  const size = Math.max(1, w.stretchSize);
  const slots = live(w).length;
  for (let n = 0; n < stretchCountOf(w); n++) {
    if (n * size >= slots) break;
    if (!w.stretches.some((s) => s.n === n && s.staffId)) return n;
  }
  return null;
}

/** Spots side by side (wall order, any setter) whose climbs are both warm. Black is neutral, so it never counts. */
export function warmPairs(spots: Spot[], familyOf: (colorId: string | null) => SetterColor['family'] | undefined): [Spot, Spot][] {
  const out: [Spot, Spot][] = [];
  for (let i = 1; i < spots.length; i++) {
    const [a, b] = [spots[i - 1]!, spots[i]!];
    if (a.climb && b.climb && familyOf(a.climb.colorId) === 'warm' && familyOf(b.climb.colorId) === 'warm') out.push([a, b]);
  }
  return out;
}

/** The pair's one-line note: the later one next to the earlier, "Orange next to red: both warm". */
export function warmLine(a: Spot, b: Spot, nameOf: (colorId: string | null) => string): string {
  const later = nameOf(b.climb?.colorId ?? null).toLowerCase();
  const earlier = nameOf(a.climb?.colorId ?? null).toLowerCase();
  return `${later.charAt(0).toUpperCase()}${later.slice(1)} next to ${earlier}: both warm`;
}

/**
 * What tapping your boulder `a` and then spot `b` does. Only another boulder of yours swaps (an empty spot of yours is
 * picked instead, to be given its own grade and colour): in the same stretch, `move` (the worker swaps the two places);
 * in another stretch or zone, `swap` (grade and colour trade over). Anything else, nothing.
 */
export function swapPlan(a: SetterClimb, b: Spot, me: string): { kind: 'move'; pos: number } | { kind: 'swap'; with: SetterClimb } | null {
  if (!b.climb || b.climb.id === a.id || b.climb.claimedBy !== me) return null;
  if (b.wallId === a.wallId && b.stretch === a.stretch) return { kind: 'move', pos: b.pos };
  return { kind: 'swap', with: b.climb };
}

/** Hold colours on the board, with yellow a clear lemon and orange a deep orange so the two never read alike. */
export function boardHex(c: Pick<SetterColor, 'name' | 'hex'>): string {
  const name = c.name.trim().toLowerCase();
  if (name === 'yellow') return '#F7E23B';
  if (name === 'orange') return '#F2620F';
  return c.hex;
}

/** The tray's colours: warm first, then cool, then black and white (the neutrals), each group in the gym's own order. */
export function trayColors(colors: SetterColor[]): { warm: SetterColor[]; rest: SetterColor[] } {
  const by = (f: SetterColor['family']) => colors.filter((c) => c.family === f).sort((a, b) => a.sort - b.sort);
  return { warm: by('warm'), rest: [...by('cool'), ...by('neutral')] };
}
