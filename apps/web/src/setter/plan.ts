// The numbers behind Plan the day: a wall's counts, the check slots they make, and the spread across walls.
import { ROPE_GRADES, type CheckSlot, type Distribution, type SetterDay, type WallKind, type Warning } from '@vekt/shared';
import { joinNames } from './wallList';

/**
 * The walls a day warning is about, by the names setters know ("Comp Wall 17 and Comp Wall 18"), or null when its text
 * already names them all. A next-door, same-grade or anchor warning names climbs but not their wall.
 */
export function warningWalls(w: Pick<Warning, 'slotIds' | 'text'>, wallOfSlot: ReadonlyMap<string, string>, nameOf: (wallId: string) => string | undefined): string | null {
  const names = [...new Set(w.slotIds.map((id) => wallOfSlot.get(id)))].flatMap((id) => {
    const name = id ? nameOf(id) : undefined;
    return name ? [name] : [];
  });
  return names.length === 0 || names.every((n) => w.text.includes(n)) ? null : joinNames(names);
}

/** Climbs per colour, then per grade ("0".."17", or "none"): what the count grid edits. */
export type Counts = Record<string, Record<string, number>>;

const keyOf = (grade: number | null) => (grade === null ? 'none' : String(grade));

/** Counts per colour and grade; stripped and unpainted climbs don't count. */
export function countsOf(climbs: { colorId: string | null; grade: number | null; stripped?: boolean }[]): Counts {
  const out: Counts = {};
  for (const c of climbs) {
    if (c.stripped || !c.colorId) continue;
    const k = keyOf(c.grade);
    out[c.colorId] = { ...out[c.colorId], [k]: (out[c.colorId]?.[k] ?? 0) + 1 };
  }
  return out;
}

/**
 * The count grid's columns: V0 up to `maxGrade` (at least V10), any higher grade the counts already hold, then "none".
 * A rope wall's grid runs the whole route scale (5.Intro to 5.14d), then "none".
 */
export function gradeColumns(maxGrade: number, counts: Counts, kind: WallKind = 'boulder'): string[] {
  if (kind === 'rope') return [...ROPE_GRADES.map((_, g) => String(g)), 'none'];
  const top = Math.max(10, maxGrade);
  const high = new Set(Object.values(counts).flatMap((row) => Object.keys(row).filter((k) => k !== 'none' && Number(k) > top)));
  return [...Array.from({ length: top + 1 }, (_, g) => String(g)), ...[...high].sort((a, b) => Number(a) - Number(b)), 'none'];
}

export const toDistribution = (counts: Counts): Distribution =>
  Object.entries(counts)
    .map(([colorId, row]) => ({ colorId, counts: Object.fromEntries(Object.entries(row).filter(([, n]) => n > 0)) }))
    .filter((d) => Object.keys(d.counts).length > 0);

export const totalOf = (counts: Counts) => Object.values(counts).reduce((sum, row) => sum + Object.values(row).reduce((a, b) => a + b, 0), 0);

/** A wall's starting counts: its set on this date, else the pending set that saving moves here, else the climbs up now. */
export const prefillOf = (w: SetterDay['walls'][number]): Counts => countsOf(w.set?.climbs ?? w.otherPending?.climbs ?? w.live);

/**
 * What Save sends, and what it takes away. A picked wall with nothing in it is left out, like an unticked one, so a
 * pending set on this date is removed. A wall whose set on this date is already current is never sent.
 */
export function planPayload(day: SetterDay, counts: Record<string, Counts>): { plan: Record<string, Distribution>; removed: string[] } {
  const plan: Record<string, Distribution> = {};
  const removed: string[] = [];
  for (const w of day.walls) {
    if (w.set?.status === 'current') continue;
    const mine = counts[w.id];
    if (mine && totalOf(mine) > 0) plan[w.id] = toDistribution(mine);
    else if (w.set?.status === 'pending') removed.push(w.id);
  }
  return { plan, removed };
}

/** The day as check slots: a planned wall gives one slot per planned climb, every other wall its climbs as they are. */
export function planSlots(day: SetterDay, plan: Record<string, Distribution>): CheckSlot[] {
  return day.walls.flatMap((w): CheckSlot[] => {
    const base = { wallId: w.id, wallName: w.name, structure: w.structure, wallOrder: w.wallOrder, tags: [], staffId: null, stretch: null, pos: null };
    const planned = plan[w.id];
    if (!planned) return w.live.map((c) => ({ ...base, id: c.id, colorId: c.colorId, grade: c.grade, live: true }));
    return planned.flatMap((d) =>
      Object.entries(d.counts).flatMap(([grade, n]) =>
        Array.from({ length: n }, (_, i): CheckSlot => ({ ...base, id: `plan:${w.id}:${d.colorId}:${grade}:${i}`, colorId: d.colorId, grade: grade === 'none' ? null : Number(grade), live: false })),
      ),
    );
  });
}

/** Climbs per grade ("none" for no grade) across every planned wall. */
export function spread(plan: Record<string, Distribution>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const dist of Object.values(plan)) for (const d of dist) for (const [grade, n] of Object.entries(d.counts)) out[grade] = (out[grade] ?? 0) + n;
  return out;
}

const isTaken = (c: { status: number; setterIds: string[] }) => c.status > 1 || c.setterIds.length > 0;

/**
 * Taken slots the plan would lower, one sentence each, mirroring what the save refuses: a wall's pending set on this
 * date loses more of a colour and grade than it has free slots, or the wall is left out of the plan. A set on another date counts when its wall is planned.
 */
export function lowerBlocked(day: SetterDay, plan: Record<string, Distribution>): string[] {
  const colourName = new Map(day.colors.map((c) => [c.id, c.name.toLowerCase()]));
  const staffName = new Map(day.staff.map((s) => [s.id, s.name]));
  const out: string[] = [];
  for (const w of day.walls) {
    // The pending set Save would edit: this date's, or (for a planned wall) the one on another date that Save moves here.
    const set = w.set?.status === 'pending' ? w.set : plan[w.id] ? w.otherPending : null;
    if (!set) continue;
    const want: Counts = Object.fromEntries((plan[w.id] ?? []).map((d) => [d.colorId, d.counts]));
    const groups = new Map<string, typeof set.climbs>();
    for (const c of set.climbs.filter((x) => !x.stripped)) groups.set(`${c.colorId}|${c.grade}`, [...(groups.get(`${c.colorId}|${c.grade}`) ?? []), c]);
    for (const rows of groups.values()) {
      const first = rows[0]!;
      const n = (first.colorId ? want[first.colorId]?.[keyOf(first.grade)] : 0) ?? 0;
      const taken = rows.filter(isTaken);
      if (n >= rows.length || rows.length - taken.length >= rows.length - n) continue;
      const names = [...new Set(taken.flatMap((c) => (c.setterIds.length ? c.setterIds.map((id) => staffName.get(id) ?? 'Someone') : ['Someone'])))];
      const colour = first.colorId ? (colourName.get(first.colorId) ?? 'unpainted') : 'unpainted';
      const what = `${colour} ${first.grade === null ? 'climb' : `V${first.grade}`}`;
      out.push(`${names.join(' and ')} already took ${/^[aeiou]/.test(what) ? 'an' : 'a'} ${what} on ${w.name}.`);
    }
  }
  return out;
}
