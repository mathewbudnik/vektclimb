// The zone page's tabs, as Plastic has them (Map · Wall · Gym · Setters · Tags · Photo; RIC is off at Silver Street, so
// left out): which tab is remembered, and the numbers the Wall, Setters and Tags tabs draw from the set's climbs.
import { TAG_TYPES, type SetterClimb, type SetterColor, type SetterTag, type WallKind } from '@vekt/shared';
import { gymStats, type KindStats } from '../overview/stats';
import { tagName } from '../tags';

export const ZONE_TABS = [
  { id: 'map', label: 'Map' },
  { id: 'wall', label: 'Wall' },
  { id: 'gym', label: 'Gym' },
  { id: 'setters', label: 'Setters' },
  { id: 'tags', label: 'Tags' },
  { id: 'photo', label: 'Photo' },
] as const;
export type ZoneTab = (typeof ZONE_TABS)[number]['id'];

// One key for every wall, as Plastic keeps one tab index: the tab picked on one wall is open on the next.
const TAB_KEY = 'vekt.setter.zoneTab';
const isTab = (v: string | null): v is ZoneTab => ZONE_TABS.some((t) => t.id === v);

export const readZoneTab = (): ZoneTab => {
  try {
    const v = localStorage.getItem(TAB_KEY);
    return isTab(v) ? v : 'map';
  } catch {
    return 'map';
  }
};

export const writeZoneTab = (tab: ZoneTab): void => {
  try {
    localStorage.setItem(TAB_KEY, tab);
  } catch {
    // private window: the choice lasts until the page closes
  }
};

/** This set's grade × colour chart, worked out the way the Gym overview's is; null when the set has no climbs. */
export function wallStats(climbs: SetterClimb[], colors: SetterColor[], kind: WallKind): KindStats | null {
  const floor = { floorLines: [], pads: [], walls: [{ id: 'this', name: '', polyline: [], zone: null, labelAt: [0, 0], parts: null, setDate: null, pending: false, climbs }] };
  return gymStats(floor as unknown as Parameters<typeof gymStats>[0], colors, () => kind)[0] ?? null;
}

export type SetterCard = { id: string | null; name: string; count: number; gems: number; spread: Record<string, number>; topGrade: number | null; topColour: string | null };

/** The most common value; ties go to the first one seen. */
function most<T>(values: T[]): T | null {
  const n = new Map<T, number>();
  for (const v of values) n.set(v, (n.get(v) ?? 0) + 1);
  let best: T | null = null;
  for (const [v, k] of n) if (best === null || k > n.get(best)!) best = v;
  return best;
}

/** One card per setter on the set, most climbs first; a climb set by two counts for both. Climbs nobody has taken yet
 *  share one card at the end. */
export function setterCards(climbs: SetterClimb[], staff: Map<string, string>, colors: SetterColor[]): SetterCard[] {
  const by = new Map<string | null, SetterClimb[]>();
  for (const c of climbs) for (const id of c.setterIds.length ? c.setterIds : [null]) by.set(id, [...(by.get(id) ?? []), c]);
  const colourName = new Map(colors.map((c) => [c.id, c.name]));
  const cards = [...by].map(([id, mine]): SetterCard => {
    const spread: Record<string, number> = {};
    for (const c of mine) spread[c.grade == null ? 'none' : String(c.grade)] = (spread[c.grade == null ? 'none' : String(c.grade)] ?? 0) + 1;
    const colour = most(mine.flatMap((c) => (c.colorId ? [c.colorId] : [])));
    return {
      id,
      name: id === null ? 'No setter yet' : (staff.get(id) ?? 'Former setter'),
      count: mine.length,
      gems: mine.filter((c) => c.gem).length,
      spread,
      topGrade: most(mine.flatMap((c) => (c.grade == null ? [] : [c.grade]))),
      topColour: colour ? (colourName.get(colour) ?? null) : null,
    };
  });
  return cards.sort((a, b) => Number(a.id === null) - Number(b.id === null) || b.count - a.count || a.name.localeCompare(b.name));
}

export type TagRow = { tag: string; group: string; label: string; count: number };
export type TagCounts = { rows: TagRow[]; groups: string[]; untagged: number };

// Before the gym's tags load, a tag's group is the word before its first dash, in the old sheet's order (any other
// group follows, A to Z). Once they have, it is the tag's own group, in Plastic's order.
const GROUP_ORDER: string[] = ['terrain', 'holds', 'movement'];
const groupRank = (order: readonly string[], g: string) => (order.includes(g) ? order.indexOf(g) : order.length);

/** How many climbs carry each tag, most used first; the groups in use; and how many climbs have no tag. */
export function tagCounts(climbs: SetterClimb[], tags: SetterTag[] = []): TagCounts {
  const n = new Map<string, number>();
  for (const c of climbs) for (const t of new Set(c.tags)) n.set(t, (n.get(t) ?? 0) + 1);
  const order = tags.length > 0 ? TAG_TYPES : GROUP_ORDER;
  const byGroup = (a: string, b: string) => groupRank(order, a) - groupRank(order, b) || a.localeCompare(b);
  const groupOf = (key: string) => (tags.length > 0 ? (tags.find((t) => t.key === key)?.type ?? 'custom') : (key.split('-')[0] ?? key));
  const rows = [...n]
    .map(([tag, count]) => ({ tag, group: groupOf(tag), label: tagName(tags, tag) || tag, count }))
    .sort((a, b) => b.count - a.count || byGroup(a.group, b.group) || a.label.localeCompare(b.label));
  return { rows, groups: [...new Set(rows.map((r) => r.group))].sort(byGroup), untagged: climbs.filter((c) => c.tags.length === 0).length };
}
