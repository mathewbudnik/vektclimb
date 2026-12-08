// The setting-day checks (setter round 2): slots, colours and clash pairs in, warnings out. Pure, so the
// worker and the browser run the same rules. Every check is a warning; none refuses a save. Rope walls (round 3) are checked
// anchor by anchor: see the rope section of checkDay.
import { anchorOfPlace, type AnchorLayout, type WallKind } from './setterRopes';
import { gradeLabelOf } from './setter';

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
  live: boolean;                                     // a climb already up on a wall not being reset: counts for the duplicate checks only
};
export type WarningKind = 'duplicate' | 'same-colour-neighbour' | 'family-neighbour' | 'clash-neighbour' | 'hand-repeat' | 'hand-bunched' | 'bad-remainder' | 'grade-neighbour' | 'duplicate-far' | 'style-cluster';
/** Same colour and grade fewer than this many places apart along a structure is a `duplicate`; further apart it is only a `duplicate-far` note (owner 2026-12-07: "15 boulders apart... it's probably fine"). */
export const DUPLICATE_NEAR = 15;
/** Notes, not warnings: shown where they apply but left out of the board's count. */
export const MILD_KINDS: readonly WarningKind[] = ['duplicate-far', 'grade-neighbour', 'style-cluster'];
export type Warning = { kind: WarningKind; slotIds: string[]; staffIds: string[]; text: string };
export const CHECK_LIMITS = { clusterSize: 3, remainderMinSlots: 2 } as const;
export type CheckInput = {
  slots: CheckSlot[]; colors: CheckColor[]; clashes: [string, string][];
  staffNames: Record<string, string>; stretchSize: Record<string, number>; // by wallId
  me?: string; // the reader's staff id: their own climbs read "Your" instead of "{Name}'s"
  kinds?: Record<string, WallKind>; // by wallId; a wall left out is a boulder wall
  layouts?: Record<string, AnchorLayout>; // by wallId: a rope wall's anchors; a rope wall without one is checked place by place
  blends?: string[][]; // colour ids that run together on a rope (red, pink, orange): any two of one group warn on rope walls
};

// The mild kinds come last, so a note never outranks a colour warning on the same slot.
const KIND_ORDER: WarningKind[] = ['duplicate', 'same-colour-neighbour', 'family-neighbour', 'clash-neighbour', 'hand-repeat', 'hand-bunched', 'bad-remainder', 'grade-neighbour', 'duplicate-far', 'style-cluster'];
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
  const { slots, colors, clashes, staffNames, stretchSize, me, kinds = {}, layouts = {}, blends = [] } = input;
  const kindOf = (wallId: string): WallKind => kinds[wallId] ?? 'boulder';
  const isRope = (s: CheckSlot) => kindOf(s.wallId) === 'rope';
  const label = (s: CheckSlot) => gradeLabelOf(s.grade, kindOf(s.wallId));
  /** "V5s", or "5.10a routes" on a rope wall. */
  const plural = (s: CheckSlot) => (isRope(s) ? `${label(s)} routes` : `${label(s)}s`);
  const colorById = new Map(colors.map((c) => [c.id, c]));
  const colorName = (s: CheckSlot) => (s.colorId ? (colorById.get(s.colorId)?.name ?? s.colorId).toLowerCase() : 'unpainted');
  const familyOf = (s: CheckSlot): ColorFamily | null => (s.colorId ? (colorById.get(s.colorId)?.family ?? null) : null);
  const staffIdsOf = (group: CheckSlot[]) => distinct(group.map((s) => s.staffId).filter((id): id is string => id !== null));
  // A neighbour pair keeps its left-to-right order; every other group lists its ids sorted, so input order never shows.
  const make = (kind: WarningKind, group: CheckSlot[], text: string): Warning => {
    const ids = group.map((s) => s.id);
    return { kind, slotIds: kind.endsWith('-neighbour') ? ids : ids.sort(), staffIds: staffIdsOf(group), text };
  };
  const climbName = (s: CheckSlot, first = true) => `${s.staffId ? (s.staffId === me ? (first ? 'Your' : 'your') : `${staffNames[s.staffId] ?? 'Someone'}'s`) : 'an unclaimed'} ${colorName(s)}${s.grade === null ? (isRope(s) ? ' route' : ' climb') : ` ${label(s)}`}`;
  const clashSet = new Set(clashes.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const out: Warning[] = [];

  // Where each boulder slot sits along its structure, counted in places: walls in `wallOrder`, each as long as the climbs it
  // holds. A placed slot is one place; a pool slot or a live climb could be anywhere on its wall, so it spans the whole wall.
  const span = new Map<string, [number, number]>();
  for (const walls of groupBy(groupBy(slots.filter((s) => !isRope(s)), (s) => s.wallId), (w) => w[0]!.structure)) {
    let offset = 0;
    for (const wall of [...walls].sort((a, b) => a[0]!.wallOrder - b[0]!.wallOrder || (a[0]!.wallId < b[0]!.wallId ? -1 : 1))) {
      const size = stretchSize[wall[0]!.wallId] ?? 0;
      const placeOf = (s: CheckSlot) => (isPlaced(s) ? s.stretch * size + s.pos : null);
      const length = Math.max(wall.length, ...wall.map((s) => (placeOf(s) ?? -1) + 1));
      for (const s of wall) {
        const place = placeOf(s);
        span.set(s.id, place === null ? [offset, offset + length - 1] : [offset + place, offset + place]);
      }
      offset += length;
    }
  }
  const near = (a: CheckSlot, b: CheckSlot) => {
    const [x, y] = [span.get(a.id), span.get(b.id)];
    return !x || !y || Math.max(x[0] - y[1], y[0] - x[1], 0) < DUPLICATE_NEAR;
  };

  // duplicate: one structure, same colour and grade, fewer than DUPLICATE_NEAR places apart; live climbs count. The same pair
  // further apart on the structure (its other face included) is the quieter duplicate-far.
  // On a rope wall a duplicate is the same colour and grade on that wall.
  for (const group of groupBy(slots, (s) => (s.colorId && s.grade !== null ? `${isRope(s) ? `rope|${s.wallId}` : s.structure}|${s.colorId}|${s.grade}` : null))) {
    if (group.length < 2 || group.every((s) => s.live)) continue; // live climbs are already up; only a planned one makes a duplicate
    const where = (members: CheckSlot[]) => {
      const walls = distinct(members.map((s) => s.wallName));
      return walls.length === 1 ? walls[0]! : `${members[0]!.structure} (${joinAnd(walls)})`;
    };
    const count = (members: CheckSlot[]) => `${countWord(members.length)} ${colorName(members[0]!)} ${plural(members[0]!)}`;
    // clusters: slots joined by a chain of near pairs
    const clusters: CheckSlot[][] = [];
    for (const s of group) {
      const joined = clusters.filter((c) => c.some((t) => near(s, t)));
      const rest = clusters.filter((c) => !joined.includes(c));
      clusters.splice(0, clusters.length, ...rest, [...joined.flat(), s]);
    }
    for (const cluster of clusters) {
      if (cluster.length > 1 && !cluster.every((s) => s.live)) out.push(make('duplicate', cluster, `${count(cluster)} on ${where(cluster)}`));
    }
    if (clusters.length > 1) out.push(make('duplicate-far', group, `${count(group)} far apart on ${where(group)}`));
  }

  // neighbours: left to right inside a wall, then wall to wall inside a structure
  const pairs: [Placed, Placed][] = [];
  const placedByWall = groupBy(slots.filter(isPlaced), (s) => s.wallId).map((g) => g.sort(byPlace));
  const anchored = (wallId: string) => kindOf(wallId) === 'rope' && layouts[wallId] !== undefined;
  for (const wall of placedByWall) {
    if (anchored(wall[0]!.wallId)) continue; // a rope wall with anchors is checked anchor by anchor below
    const size = stretchSize[wall[0]!.wallId] ?? 0;
    for (let i = 0; i + 1 < wall.length; i++) {
      const a = wall[i]!, b = wall[i + 1]!;
      if (a.stretch * size + a.pos + 1 === b.stretch * size + b.pos) pairs.push([a, b]);
    }
  }
  for (const walls of groupBy(placedByWall.filter((w) => !isRope(w[0]!)), (w) => w[0]!.structure)) {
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
  // grade-neighbour: the same grade next door in someone else's stretch. Inside one stretch it is already a hand-repeat, and
  // with the same colour a duplicate. Rope walls keep round 3's rules.
  for (const [a, b] of pairs) {
    if (isRope(a) || a.grade === null || a.grade !== b.grade || a.colorId === b.colorId) continue;
    if (a.wallId === b.wallId && a.stretch === b.stretch) continue;
    out.push(make('grade-neighbour', [a, b], `${climbName(a)} is next to ${climbName(b, false)}: same grade`));
  }

  // ropes: routes on one anchor hang side by side and are the closest neighbours there are (owner 2026-12-07: "each anchor
  // shouldn't have 2 warms or 2 colds"); routes on neighbouring anchors follow the boulder rules, with same family only a mild
  // note there because anchors hold 1 then 2 routes and can't always alternate. Red, pink and orange "blend into one another".
  const blendSet = new Set(blends.flatMap((g) => g.flatMap((a) => g.filter((b) => b !== a).map((b) => `${a}|${b}`))));
  const firm = new Set<Warning>(); // one-anchor warnings: listed before everything else
  for (const wall of placedByWall.filter((w) => anchored(w[0]!.wallId))) {
    const layout = layouts[wall[0]!.wallId]!;
    const size = stretchSize[wall[0]!.wallId] ?? 0;
    const anchorOf = (s: Placed) => anchorOfPlace(layout, s.stretch * size + s.pos);
    const byAnchor = new Map<number, Placed[]>();
    for (const s of wall) {
      const a = anchorOf(s);
      if (a !== null) byAnchor.set(a, [...(byAnchor.get(a) ?? []), s]);
    }
    const why = (a: Placed, b: Placed): { kind: WarningKind; text: string; mild?: boolean } | null => {
      if (a.colorId && a.colorId === b.colorId) return familyOf(a) === 'neutral' ? null : { kind: 'same-colour-neighbour', text: 'same colour' };
      if (!a.colorId || !b.colorId) return null;
      if (clashSet.has(`${a.colorId}|${b.colorId}`)) return { kind: 'clash-neighbour', text: 'hard to tell apart' };
      if (blendSet.has(`${a.colorId}|${b.colorId}`)) return { kind: 'clash-neighbour', text: 'they blend together on a rope' };
      const [fa, fb] = [familyOf(a), familyOf(b)];
      if (fa && fa === fb && fa !== 'neutral') return { kind: 'family-neighbour', text: `both ${fa} colours`, mild: true };
      return null;
    };
    for (const [anchor, here] of [...byAnchor.entries()].sort((x, y) => x[0] - y[0])) {
      for (let i = 0; i + 1 < here.length; i++) {
        const [a, b] = [here[i]!, here[i + 1]!];
        const w = why(a, b);
        if (!w) continue;
        const text = w.text === 'they blend together on a rope'
          ? `${climbName(a)} and ${climbName(b, false)} on anchor ${anchor} will blend together`
          : w.kind === 'family-neighbour'
            ? `${climbName(a)} and ${climbName(b, false)} on anchor ${anchor} are both ${familyOf(a)}: one anchor needs a warm and a cool`
            : `${climbName(a)} and ${climbName(b, false)} on anchor ${anchor}: ${w.text}`;
        const made = make(w.kind, [a, b], text);
        firm.add(made);
        out.push(made);
      }
      for (const b of byAnchor.get(anchor + 1) ?? []) {
        for (const a of here) {
          const w = why(a, b);
          if (!w) continue;
          const tail = w.mild ? `${w.text}, alternate where you can` : w.text;
          out.push(make(w.kind, [a, b], `${climbName(a)} on anchor ${anchor} is next to ${climbName(b, false)} on anchor ${anchor + 1}: ${tail}`));
        }
      }
    }
  }

  // hands: one stretch on one wall
  const hands = groupBy(slots.filter(isPlaced), (s) => `${s.wallId}|${s.stretch}`).map((g) => g.sort(byPlace));
  for (const hand of hands) {
    const rope = isRope(hand[0]!);
    const unit = rope ? 'pair' : 'stretch'; // a rope setter's hand is two routes
    const place = `${hand[0]!.wallName}, ${unit} ${hand[0]!.stretch + 1}`;
    for (const same of groupBy(hand, (s) => (s.grade === null ? null : `g${s.grade}`))) {
      if (same.length > 1) out.push(make('hand-repeat', same, `${countWord(same.length)} ${plural(same[0]!)} in one ${unit} (${place})`));
    }
    for (const same of groupBy(hand, (s) => (familyOf(s) === 'neutral' ? null : s.colorId))) { // two blacks in one hand are fine
      if (same.length > 1) out.push(make('hand-repeat', same, `${countWord(same.length)} ${colorName(same[0]!)} ${rope ? 'routes' : 'climbs'} in one ${unit} (${place})`));
    }
    if (rope) continue; // with two routes to a pair, any two neighbouring grades would read as bunched
    const size = stretchSize[hand[0]!.wallId];
    const grades = hand.map((s) => s.grade);
    if (size !== undefined && hand.length === size && grades.every((g): g is number => g !== null) && gradeSpan(grades) < size) {
      out.push(make('hand-bunched', hand, `A full stretch only spans V${Math.min(...grades)} to V${Math.max(...grades)} (${place})`));
    }
  }

  // remainder: the pool left on a wall that has something placed spans fewer grades than it has slots (up to a stretch's worth)
  for (const wall of groupBy(slots.filter((s) => !s.live), (s) => s.wallId)) {
    if (!wall.some(isPlaced) || isRope(wall[0]!)) continue; // off for ropes, like hand-bunched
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
  const tagged = slots.filter((s) => !s.live && s.grade !== null).flatMap((s) => distinct(s.tags).filter((t) => !t.startsWith('terrain-')).map((tag) => ({ s, key: `${kindOf(s.wallId)}|${s.grade}|${tag}`, tag })));
  for (const group of groupBy(tagged, (t) => t.key)) {
    if (group.length < CHECK_LIMITS.clusterSize) continue;
    const members = group.map((t) => t.s);
    out.push(make('style-cluster', members, `${countWord(members.length)} ${plural(members[0]!)} are all ${styleName(group[0]!.tag)} (${joinAnd(distinct(members.map((s) => s.wallName)))})`));
  }

  const rank = (w: Warning) => (firm.has(w) ? -1 : KIND_ORDER.indexOf(w.kind));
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
