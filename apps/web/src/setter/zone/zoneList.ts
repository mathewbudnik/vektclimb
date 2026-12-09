// Pure pieces of the zone (wall) page, Plastic's layout: what the ⋮ menu lists, the Filter / Sort / Hide Completed bar,
// and select mode's picks. The screen only wires these to buttons.
import { SETTER_STATUS, type SetterClimb, type SetterColor, type SetterSet } from '@vekt/shared';

export type Sort = 'wall' | 'grade' | 'colour' | 'status' | 'date';
export type Dir = 'asc' | 'desc';
/** One list for the wall page and the cards under the map, so Sort offers the same choices on both. */
export const SORTS: { id: Sort; label: string }[] = [
  { id: 'wall', label: 'Left to right' },
  { id: 'grade', label: 'Grade' },
  { id: 'colour', label: 'Colour' },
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

export type MenuId = 'print' | 'stripColours' | 'stripTags' | 'reset' | 'fill' | 'planned' | 'editSet';
export type MenuItem = { id: MenuId; label: string };

/**
 * The ⋮ sheet's rows, in order. Print is always there; everything that changes the wall needs a gym VEKT runs and a set
 * that isn't a past one. The admin's delete row comes after these, from admin/WallHeaderActions.
 */
export function menuItems(o: { runByVekt: boolean; kind: SetterSet['status']; shown: Pick<SetterSet, 'status'> | null; pending: { name: string } | null; hasClimbs: boolean }): MenuItem[] {
  const items: MenuItem[] = [{ id: 'print', label: 'Print climb cards' }];
  if (!o.runByVekt) return items;
  const editable = o.kind !== 'past' && o.shown !== null;
  if (editable && o.hasClimbs) items.push({ id: 'stripColours', label: 'Strip by colours' }, { id: 'stripTags', label: 'Strip by tags' });
  if (!o.pending && o.kind !== 'past') items.push({ id: 'reset', label: 'Reset wall' });
  if (editable) items.push({ id: 'fill', label: 'Fill-in' });
  if (o.pending && o.kind === 'current') items.push({ id: 'planned', label: `Planned set: ${o.pending.name}` });
  if (o.shown) items.push({ id: 'editSet', label: 'Edit set' });
  return items;
}
