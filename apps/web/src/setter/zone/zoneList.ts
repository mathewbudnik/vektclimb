// Pure pieces of the zone (wall) page, Plastic's layout: what the ⋮ menu lists, the Filter / Sort / Hide Completed bar,
// and select mode's picks. The screen only wires these to buttons. The map page's filter and its ⋮ strip list are at
// the end.
import { SETTER_STATUS, type AgeTone, type SetterClimb, type SetterColor, type SetterFloor, type SetterSet, type WallKind } from '@vekt/shared';

export type Sort = 'wall' | 'grade' | 'colour' | 'status' | 'date';
export type Dir = 'asc' | 'desc';
/** One list for the wall page and the cards under the map, so Sort offers the same choices on both. */
export const SORTS: { id: Sort; label: string }[] = [
  { id: 'wall', label: 'Left to right' },
  { id: 'grade', label: 'Grade' },
  { id: 'colour', label: 'Color' },
  { id: 'status', label: 'Status' },
  { id: 'date', label: 'Date set' },
];

/** Where a climb sits along the wall: its slot, else its pin, else last. */
export const leftToRight = (c: SetterClimb): number => c.pos ?? c.pin?.[0] ?? Number.POSITIVE_INFINITY;

const byGrade = (a: SetterClimb, b: SetterClimb) => (a.grade ?? 99) - (b.grade ?? 99);

/** The climbs in the bar's order. Ties fall back to grade, then id, so the list never shuffles between reads. */
export function sortClimbs(climbs: SetterClimb[], sort: Sort, dir: Dir, colors: Map<string, Pick<SetterColor, 'sort'>>): SetterClimb[] {
  const key: Record<Sort, (a: SetterClimb, b: SetterClimb) => number> = {
    wall: (a, b) => leftToRight(a) - leftToRight(b) || 0,
    grade: byGrade,
    colour: (a, b) => (colors.get(a.colorId ?? '')?.sort ?? 99) - (colors.get(b.colorId ?? '')?.sort ?? 99),
    status: (a, b) => a.status - b.status,
    date: (a, b) => (a.dateSet ?? Infinity) - (b.dateSet ?? Infinity),
  };
  const sign = dir === 'asc' ? 1 : -1;
  return [...climbs].sort((a, b) => sign * (key[sort](a, b) || byGrade(a, b)) || (a.id < b.id ? -1 : 1));
}

export type Filter = { grades: number[]; statuses: number[]; colorIds: string[]; setterIds: string[]; tags: string[] };
export const NO_FILTER: Filter = { grades: [], statuses: [], colorIds: [], setterIds: [], tags: [] };

/** A climb passes when it matches one of the picks in every group that has picks. Grade and status match exactly, as Plastic's do. */
export const filterClimbs = (climbs: SetterClimb[], f: Filter): SetterClimb[] =>
  climbs.filter(
    (c) =>
      (f.grades.length === 0 || (c.grade !== null && f.grades.includes(c.grade))) &&
      (f.statuses.length === 0 || f.statuses.includes(c.status)) &&
      (f.colorIds.length === 0 || (c.colorId !== null && f.colorIds.includes(c.colorId))) &&
      (f.setterIds.length === 0 || c.setterIds.some((id) => f.setterIds.includes(id))) &&
      (f.tags.length === 0 || c.tags.some((t) => f.tags.includes(t))),
  );

export const filterCount = (f: Filter): number => f.grades.length + f.statuses.length + f.colorIds.length + f.setterIds.length + f.tags.length;
/** Plastic's wording: "Filter not set" until something is picked. */
export const filterLabel = (f: Filter): string => {
  const n = filterCount(f);
  return n === 0 ? 'Filter not set' : `${n} filter${n === 1 ? '' : 's'} on`;
};

/** With Hide Completed on, the climbs still short of Complete. */
export const hideCompleted = (climbs: SetterClimb[], on: boolean): SetterClimb[] => (on ? climbs.filter((c) => c.status < SETTER_STATUS.COMPLETE) : climbs);

/** What a filter group offers: the values this set uses plus any already picked, sorted, so a pick can always be undone. */
export const withPicked = <T extends number | string>(used: T[], picked: T[]): T[] =>
  [...new Set([...used, ...picked])].sort((a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))));

/** Plastic's progress bar: climbs at Complete or past it (checked off, cut short), out of every climb in the set. */
export const setProgress = (climbs: Pick<SetterClimb, 'status'>[]): { done: number; total: number } => ({
  done: climbs.filter((c) => c.status >= SETTER_STATUS.COMPLETE).length,
  total: climbs.length,
});

export const toggleId = (list: string[], id: string): string[] => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export type MenuId = 'print' | 'stripColours' | 'stripTags' | 'reset' | 'fill' | 'planned' | 'editSet' | 'delete' | PhoneMenuId;
/** The rows the phone build adds (owner, 2026-12-16): what the desktop shows as header icons, tabs and buttons. */
export type PhoneMenuId = 'select' | 'tagMode' | 'refresh' | 'publishFinished' | 'planDay' | 'wallTab' | 'settersTab' | 'tagsTab' | 'gymTab' | 'photoTab';
export type MenuItem = { id: MenuId; label: string };

/** What the phone's ⋮ adds on top of the desktop rows; left out, the menu is the desktop one. */
export type PhoneMenu = { selecting: boolean; tagging: boolean; canPick: boolean; finished: number | null; planDay: boolean };

/**
 * The ⋮ sheet's rows, in order. Print is always there; everything that changes the wall needs a gym VEKT runs and a set
 * that isn't a past one. The admin's delete row comes after these, behind More. On a phone (`phone`)
 * the header's select, tag and refresh icons, the second publish button, Plan a day and the Gym and Photo tabs come first.
 */
export function menuItems(o: { runByVekt: boolean; kind: SetterSet['status']; shown: Pick<SetterSet, 'status'> | null; pending: { name: string } | null; hasClimbs: boolean; phone?: PhoneMenu; /** An admin's last row: delete the set or plan shown. */ canDelete?: boolean }): MenuItem[] {
  const items: MenuItem[] = [];
  const p = o.phone;
  if (p) {
    if (p.finished !== null) items.push({ id: 'publishFinished', label: `Publish the ${p.finished} finished` });
    if (p.canPick) items.push({ id: 'select', label: p.selecting ? 'Leave select mode' : 'Select climbs' }, { id: 'tagMode', label: p.tagging ? 'Leave tag mode' : 'Tag climbs' });
    if (p.planDay) items.push({ id: 'planDay', label: 'Plan a day' });
    items.push({ id: 'wallTab', label: 'Wall spread' }, { id: 'gymTab', label: 'Gym spread' }, { id: 'settersTab', label: 'Setters' }, { id: 'tagsTab', label: 'Tags' }, { id: 'photoTab', label: 'Wall photo' }, { id: 'refresh', label: 'Refresh' });
  }
  items.push({ id: 'print', label: 'Print climb cards' });
  if (!o.runByVekt) return items;
  const editable = o.kind !== 'past' && o.shown !== null;
  if (editable && o.hasClimbs) items.push({ id: 'stripColours', label: 'Strip by color' }, { id: 'stripTags', label: 'Strip by tag' });
  if (!o.pending && o.kind !== 'past') items.push({ id: 'reset', label: 'Reset wall' });
  if (editable) items.push({ id: 'fill', label: 'Fill-in' });
  if (o.pending && o.kind === 'current') items.push({ id: 'planned', label: `Planned set: ${o.pending.name}` });
  if (o.shown) items.push({ id: 'editSet', label: 'Edit set' });
  if (o.canDelete && o.shown) items.push({ id: 'delete', label: o.shown.status === 'pending' ? 'Delete this plan' : 'Delete this set' });
  return items;
}

/** What is behind the ⋮ pop-up's More, in this order. */
const REST: MenuId[] = ['stripTags', 'editSet', 'planDay', 'print', 'photoTab', 'wallTab', 'gymTab', 'settersTab', 'tagsTab', 'refresh', 'delete'];
/** What the pop-up shows first, in this order (owner 2026-12-20, "A. Small pop-up"). */
const MAIN: MenuId[] = ['publishFinished', 'select', 'tagMode', 'fill', 'stripColours', 'planned', 'reset'];
/** A menu this short is shown whole. */
const SHORT = 7;

export function splitMenu(items: MenuItem[]): { main: MenuItem[]; rest: MenuItem[] } {
  if (items.length <= SHORT) return { main: items.filter((i) => i.id !== 'delete'), rest: items.filter((i) => i.id === 'delete') };
  const main = MAIN.flatMap((id) => items.filter((i) => i.id === id));
  return { main, rest: items.filter((i) => !main.includes(i)).sort((a, b) => REST.indexOf(a.id) - REST.indexOf(b.id)) };
}

// ---- The map page (Plastic's GymMapFilterModal and the map ⋮) ----

/** A climb's tags as the filter and strip read them. Today these are the 18 skills; gym tags swap in here. */
export const climbTags = (c: { tags?: string[] }): string[] => c.tags ?? [];

/** Each climb's age against its wall's rotation: over half of it (past it included), or past it. */
export type AgePick = 'half' | 'past';
export const AGE_PICKS: { id: AgePick; label: string }[] = [
  { id: 'half', label: 'Over half its rotation' },
  { id: 'past', label: 'Past its rotation' },
];

/**
 * Plastic's map filter, the parts VEKT has data for, in Plastic's order: grade range, colours, date set, age, walls, setters, tags,
 * benchmark, gem. Grades are a range per wall kind (boulder and rope grades are separate scales). Dates are local days,
 * "YYYY-MM-DD", either end open. Colours, walls and setters match any pick; tags must all be on the climb, as in Plastic.
 */
export type MapFilter = {
  boulderGrades: [number, number] | null;
  ropeGrades: [number, number] | null;
  colorIds: string[];
  setFrom: string | null;
  setTo: string | null;
  ages: AgePick[];
  wallIds: string[];
  setterIds: string[];
  tags: string[];
  benchmark: boolean;
  gem: boolean;
};
export const NO_MAP_FILTER: MapFilter = { boulderGrades: null, ropeGrades: null, colorIds: [], setFrom: null, setTo: null, ages: [], wallIds: [], setterIds: [], tags: [], benchmark: false, gem: false };

export type MapClimb = { wallId: string; grade: number | null; colorId: string | null; dateSet: number | null; setterIds: string[]; tags: string[]; gem: boolean; benchmark: boolean };
export type MapContext = { kindOf: (wallId: string) => WallKind; ageToneOf: (wallId: string, ageDays: number) => AgeTone; now: number };

const DAY_MS = 86_400_000;
const dayStart = (ymd: string): number => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y!, m! - 1, d!).getTime();
};

export function passesMapFilter(c: MapClimb, f: MapFilter, ctx: MapContext): boolean {
  const range = ctx.kindOf(c.wallId) === 'rope' ? f.ropeGrades : f.boulderGrades;
  if (range && (c.grade === null || c.grade < range[0] || c.grade > range[1])) return false;
  if (f.colorIds.length > 0 && (c.colorId === null || !f.colorIds.includes(c.colorId))) return false;
  if ((f.setFrom || f.setTo || f.ages.length > 0) && c.dateSet === null) return false;
  if (f.setFrom && c.dateSet! < dayStart(f.setFrom)) return false;
  if (f.setTo && c.dateSet! >= dayStart(f.setTo) + DAY_MS) return false;
  if (f.ages.length > 0) {
    const tone = ctx.ageToneOf(c.wallId, Math.floor((ctx.now - c.dateSet!) / DAY_MS));
    const fits = (a: AgePick) => (a === 'past' ? tone === 'red' : tone !== 'none');
    if (!f.ages.some(fits)) return false;
  }
  if (f.wallIds.length > 0 && !f.wallIds.includes(c.wallId)) return false;
  if (f.setterIds.length > 0 && !c.setterIds.some((id) => f.setterIds.includes(id))) return false;
  if (f.tags.length > 0 && !f.tags.every((t) => climbTags(c).includes(t))) return false;
  if (f.gem && !c.gem) return false;
  if (f.benchmark && !c.benchmark) return false;
  return true;
}

export const mapFilterCount = (f: MapFilter): number =>
  (f.boulderGrades ? 1 : 0) +
  (f.ropeGrades ? 1 : 0) +
  f.colorIds.length +
  (f.setFrom || f.setTo ? 1 : 0) +
  f.ages.length +
  f.wallIds.length +
  f.setterIds.length +
  f.tags.length +
  (f.benchmark ? 1 : 0) +
  (f.gem ? 1 : 0);

export const mapFilterLabel = (f: MapFilter): string => {
  const n = mapFilterCount(f);
  return n === 0 ? 'Filter not set' : `${n} filter${n === 1 ? '' : 's'} on`;
};

type FloorWall = SetterFloor['walls'][number];
type FloorClimb = FloorWall['climbs'][number];

/** A floor climb as the filter reads it; with no date of its own it takes its wall's set date, as the cards show it. */
export const mapClimbOf = (w: Pick<FloorWall, 'id' | 'setDate'>, c: FloorClimb): MapClimb => ({
  wallId: w.id,
  grade: c.grade,
  colorId: c.colorId,
  dateSet: c.dateSet ?? w.setDate,
  setterIds: c.setterIds ?? [],
  tags: climbTags(c),
  gem: c.gem ?? false,
  benchmark: c.benchmark ?? false,
});

/** The floor with each wall's climbs narrowed to the filter. Every wall stays, so the map still draws them all. */
export const narrowFloor = (floor: SetterFloor, f: MapFilter, ctx: MapContext): SetterFloor =>
  mapFilterCount(f) === 0 ? floor : { ...floor, walls: floor.walls.map((w) => ({ ...w, climbs: w.climbs.filter((c) => passesMapFilter(mapClimbOf(w, c), f, ctx)) })) };

/**
 * The walls a filter covers, drawn as picked on the map: the walls it names, or with only climb filters on, the walls
 * with a climb left. Undefined while the filter is off.
 */
export function coveredWalls(narrowed: SetterFloor, f: MapFilter): Set<string> | undefined {
  if (mapFilterCount(f) === 0) return undefined;
  const onlyWalls = mapFilterCount(f) === f.wallIds.length;
  return new Set(narrowed.walls.filter((w) => (onlyWalls ? f.wallIds.includes(w.id) : w.climbs.length > 0)).map((w) => w.id));
}

/**
 * The map ⋮'s Strip by color / by tags: every climb up on the walls the filter covers (the tinted ones; every wall
 * while the filter is off, so `walls` undefined) that has a picked colour, or any picked tag. A filter that covers no
 * wall strips nothing. The same list gives the count shown and the ids sent, so they agree.
 */
export function stripTargets(floor: SetterFloor, walls: ReadonlySet<string> | undefined, by: 'colour' | 'tag', picked: string[]): { ids: string[]; walls: number } {
  const hit = (c: FloorClimb) => (by === 'colour' ? c.colorId !== null && picked.includes(c.colorId) : climbTags(c).some((t) => picked.includes(t)));
  const per = floor.walls.filter((w) => !walls || walls.has(w.id)).map((w) => w.climbs.filter(hit).map((c) => c.id));
  return { ids: per.flat(), walls: per.filter((ids) => ids.length > 0).length };
}

/** The strip route takes at most 100 ids a call. */
export const chunked = <T>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

const mapFilterKey = (slug: string) => `vekt.setter.mapFilter.${slug}`;
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const range = (v: unknown): v is [number, number] | null => v === null || (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number'));
const day = (v: unknown): v is string | null => v === null || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v));

/** The map filter stays on, per gym, until it is cleared: opening a climb and coming back finds it still set. */
export function readMapFilter(slug: string): MapFilter {
  try {
    const v = JSON.parse(sessionStorage.getItem(mapFilterKey(slug)) ?? 'null') as Record<string, unknown> | null;
    if (!v) return NO_MAP_FILTER;
    const ok =
      range(v.boulderGrades) && range(v.ropeGrades) && (v.colorIds === undefined || strings(v.colorIds)) && day(v.setFrom) && day(v.setTo) && strings(v.ages) && strings(v.wallIds) &&
      strings(v.setterIds) && strings(v.tags) && typeof v.benchmark === 'boolean' && typeof v.gem === 'boolean';
    return ok ? ({ ...NO_MAP_FILTER, ...v } as MapFilter) : NO_MAP_FILTER;
  } catch {
    return NO_MAP_FILTER;
  }
}

export function writeMapFilter(slug: string, f: MapFilter): void {
  try {
    if (mapFilterCount(f) === 0) sessionStorage.removeItem(mapFilterKey(slug));
    else sessionStorage.setItem(mapFilterKey(slug), JSON.stringify(f));
  } catch {
    // private mode: the filter lasts until the page closes
  }
}
