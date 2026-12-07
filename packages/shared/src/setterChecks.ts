// The setting-day checks (setter round 2): slots, colours and clash pairs in, warnings out. Pure, so the
// worker and the browser run the same rules. Every check is a warning; none refuses a save.

export type ColorFamily = 'warm' | 'cool' | 'neutral';

const WARM = ['red', 'orange', 'yellow', 'pink'];
const COOL = ['green', 'blue', 'purple', 'teal'];

/** A colour's family from its name; anything unlisted is neutral. */
export const familyOfName = (name: string): ColorFamily => {
  const n = name.toLowerCase();
  if (WARM.some((w) => n.includes(w))) return 'warm';
  if (COOL.some((c) => n.includes(c))) return 'cool';
  return 'neutral';
};

export type CheckColor = { id: string; name: string; family: ColorFamily };
export type CheckSlot = {
  id: string; wallId: string; wallName: string;      // wallName as shown ("Comp Wall 13")
  structure: string; wallOrder: number;
  colorId: string | null; grade: number | null; tags: string[];
  staffId: string | null;                             // holder; null in the pool or for a live climb
  stretch: number | null; pos: number | null;        // null in the pool
  live: boolean;                                     // a climb already up on a wall not being reset: counts for `duplicate` only
};
export type WarningKind = 'duplicate' | 'same-colour-neighbour' | 'family-neighbour' | 'clash-neighbour' | 'hand-repeat' | 'hand-bunched' | 'bad-remainder' | 'style-cluster';
export type Warning = { kind: WarningKind; slotIds: string[]; staffIds: string[]; text: string };
export const CHECK_LIMITS = { clusterSize: 3, remainderMinSlots: 2 } as const;
export type CheckInput = {
  slots: CheckSlot[]; colors: CheckColor[]; clashes: [string, string][];
  staffNames: Record<string, string>; stretchSize: Record<string, number>; // by wallId
  me?: string; // the reader's staff id: their own climbs read "Your" instead of "{Name}'s"
};

const KIND_ORDER: WarningKind[] = ['duplicate', 'same-colour-neighbour', 'family-neighbour', 'clash-neighbour', 'hand-repeat', 'hand-bunched', 'bad-remainder', 'style-cluster'];
const COUNT_WORDS: Record<number, string> = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five' };

type Placed = CheckSlot & { stretch: number; pos: number };
const isPlaced = (s: CheckSlot): s is Placed => !s.live && s.stretch !== null && s.pos !== null;
const byPlace = (a: Placed, b: Placed) => a.stretch - b.stretch || a.pos - b.pos;

const groupBy = <T>(items: T[], key: (item: T) => string | null): T[][] => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (k === null) continue;
    groups.set(k, [...(groups.get(k) ?? []), item]);
  }
  return [...groups.values()];
};

const distinct = <T>(items: T[]): T[] => [...new Set(items)];
const joinAnd = (items: string[]): string => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const gradeSpan = (grades: number[]): number => Math.max(...grades) - Math.min(...grades);
const countWord = (n: number): string => COUNT_WORDS[n] ?? String(n);

export function checkDay(input: CheckInput): Warning[] {
  const { slots, colors, clashes, staffNames, stretchSize, me } = input;
  const colorById = new Map(colors.map((c) => [c.id, c]));
  const colorName = (s: CheckSlot) => (s.colorId ? (colorById.get(s.colorId)?.name ?? s.colorId).toLowerCase() : 'unpainted');
  const familyOf = (s: CheckSlot): ColorFamily | null => (s.colorId ? (colorById.get(s.colorId)?.family ?? null) : null);
  const staffIdsOf = (group: CheckSlot[]) => distinct(group.map((s) => s.staffId).filter((id): id is string => id !== null));
  // A neighbour pair keeps its left-to-right order; every other group lists its ids sorted, so input order never shows.
  const make = (kind: WarningKind, group: CheckSlot[], text: string): Warning => {
    const ids = group.map((s) => s.id);
    return { kind, slotIds: kind.endsWith('-neighbour') ? ids : ids.sort(), staffIds: staffIdsOf(group), text };
  };
  const climbName = (s: CheckSlot, first = true) => `${s.staffId ? (s.staffId === me ? (first ? 'Your' : 'your') : `${staffNames[s.staffId] ?? 'Someone'}'s`) : 'an unclaimed'} ${colorName(s)}${s.grade === null ? ' climb' : ` V${s.grade}`}`;
  const clashSet = new Set(clashes.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const out: Warning[] = [];

  // duplicate: one structure, same colour and grade; live climbs count
  for (const group of groupBy(slots, (s) => (s.colorId && s.grade !== null ? `${s.structure}|${s.colorId}|${s.grade}` : null))) {
    if (group.length < 2 || group.every((s) => s.live)) continue; // live climbs are already up; only a planned one makes a duplicate
    const first = group[0]!;
    const walls = distinct(group.map((s) => s.wallName));
    const where = walls.length === 1 ? walls[0]! : `${first.structure} (${joinAnd(walls)})`;
    out.push(make('duplicate', group, `${countWord(group.length)} ${colorName(first)} V${first.grade}s on ${where}`));
  }

  // neighbours: left to right inside a wall, then wall to wall inside a structure
  const pairs: [Placed, Placed][] = [];
  const placedByWall = groupBy(slots.filter(isPlaced), (s) => s.wallId).map((g) => g.sort(byPlace));
  for (const wall of placedByWall) {
    const size = stretchSize[wall[0]!.wallId] ?? 0;
    for (let i = 0; i + 1 < wall.length; i++) {
      const a = wall[i]!, b = wall[i + 1]!;
      if (a.stretch * size + a.pos + 1 === b.stretch * size + b.pos) pairs.push([a, b]);
    }
  }
  for (const walls of groupBy(placedByWall, (w) => w[0]!.structure)) {
    const ordered = [...walls].sort((a, b) => a[0]!.wallOrder - b[0]!.wallOrder);
    for (let i = 0; i + 1 < ordered.length; i++) {
      if (ordered[i + 1]![0]!.wallOrder - ordered[i]![0]!.wallOrder !== 1) continue; // only walls side by side; a gap is not a neighbour
      pairs.push([ordered[i]![ordered[i]!.length - 1]!, ordered[i + 1]![0]!]);
    }
  }
  for (const [a, b] of pairs) {
    const next = (why: string) => `${climbName(a)} is next to ${climbName(b, false)}: ${why}`;
    // One warning per pair: same colour, then clash, then family. A neutral colour (black) side by side is fine.
    if (a.colorId && a.colorId === b.colorId) {
      if (familyOf(a) !== 'neutral') out.push(make('same-colour-neighbour', [a, b], next('same colour')));
      continue;
    }
    if (a.colorId && b.colorId && clashSet.has(`${a.colorId}|${b.colorId}`)) { out.push(make('clash-neighbour', [a, b], next('hard to tell apart'))); continue; }
    const [fa, fb] = [familyOf(a), familyOf(b)];
    if (fa && fa === fb && fa !== 'neutral') out.push(make('family-neighbour', [a, b], next(`both ${fa} colours`)));
  }

  // hands: one stretch on one wall
  const hands = groupBy(slots.filter(isPlaced), (s) => `${s.wallId}|${s.stretch}`).map((g) => g.sort(byPlace));
  for (const hand of hands) {
    const place = `${hand[0]!.wallName}, stretch ${hand[0]!.stretch + 1}`;
    for (const same of groupBy(hand, (s) => (s.grade === null ? null : `g${s.grade}`))) {
      if (same.length > 1) out.push(make('hand-repeat', same, `${countWord(same.length)} V${same[0]!.grade}s in one stretch (${place})`));
    }
    for (const same of groupBy(hand, (s) => (familyOf(s) === 'neutral' ? null : s.colorId))) { // two blacks in one hand are fine
      if (same.length > 1) out.push(make('hand-repeat', same, `${countWord(same.length)} ${colorName(same[0]!)} climbs in one stretch (${place})`));
    }
    const size = stretchSize[hand[0]!.wallId];
    const grades = hand.map((s) => s.grade);
    if (size !== undefined && hand.length === size && grades.every((g): g is number => g !== null) && gradeSpan(grades) < size) {
      out.push(make('hand-bunched', hand, `A full stretch only spans V${Math.min(...grades)} to V${Math.max(...grades)} (${place})`));
    }
  }

  // remainder: the pool left on a wall that has something placed spans fewer grades than it has slots (up to a stretch's worth)
  for (const wall of groupBy(slots.filter((s) => !s.live), (s) => s.wallId)) {
    if (!wall.some(isPlaced)) continue;
    const pool = wall.filter((s) => s.stretch === null && s.grade !== null);
    if (pool.length < CHECK_LIMITS.remainderMinSlots) continue;
    const grades = pool.map((s) => s.grade as number);
    const [lo, hi] = [Math.min(...grades), Math.max(...grades)];
    if (gradeSpan(grades) < Math.min(pool.length, stretchSize[wall[0]!.wallId] ?? pool.length)) {
      out.push(make('bad-remainder', pool, `What's left on ${wall[0]!.wallName} is only ${lo === hi ? `V${lo}` : `V${lo}–V${hi}`}`));
    }
  }

  // style: three of one grade sharing a holds or movement tag
  const styleName = (tag: string) => tag.replace(/^(holds|movement)-/, '').replace(/-/g, ' '); // "holds-crimp" is "crimp", "movement-drop-knee" is "drop knee"
  const tagged = slots.filter((s) => !s.live && s.grade !== null).flatMap((s) => distinct(s.tags).filter((t) => !t.startsWith('terrain-')).map((tag) => ({ s, key: `${s.grade}|${tag}`, tag })));
  for (const group of groupBy(tagged, (t) => t.key)) {
    if (group.length < CHECK_LIMITS.clusterSize) continue;
    const members = group.map((t) => t.s);
    out.push(make('style-cluster', members, `${countWord(members.length)} V${members[0]!.grade}s are all ${styleName(group[0]!.tag)} (${joinAnd(distinct(members.map((s) => s.wallName)))})`));
  }

  const rank = (w: Warning) => KIND_ORDER.indexOf(w.kind);
  return out
    .map((w, i) => ({ w, i }))
    .sort((a, b) => rank(a.w) - rank(b.w) || (a.w.slotIds[0]! < b.w.slotIds[0]! ? -1 : a.w.slotIds[0]! > b.w.slotIds[0]! ? 1 : a.i - b.i))
    .map(({ w }) => w);
}

// The text is part of the key: one set of slots can carry two warnings of a kind (two shared tags, a repeated grade and colour).
const warningKey = (w: Warning) => `${w.kind}|${[...w.slotIds].sort().join(',')}|${w.text}`;

/** The warnings `after` has that `before` doesn't (same kind, slot ids and text): what a pick would add. */
export function newWarnings(before: Warning[], after: Warning[]): Warning[] {
  const seen = new Set(before.map(warningKey));
  return after.filter((w) => !seen.has(warningKey(w)));
}
