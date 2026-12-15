// The numbers behind the setting-day board: who holds what, what is left in each wall's pool, and what a pick would
// warn about. Pure; the screens only draw it.
import { checkDay, gradeLabelOf, MILD_KINDS, newWarnings, ropeCheckInput, type CheckSlot, type SetterClimb, type SetterColor, type SetterDay, type SetterRopes, type Warning } from '@vekt/shared';

export type DayWall = SetterDay['walls'][number];

/** The day as check slots, built exactly as the worker's `daySlots`: this date's climbs, plus the live climbs of a wall with no set on it. */
export function slotsOf(day: SetterDay): CheckSlot[] {
  return day.walls.flatMap((w): CheckSlot[] => {
    const base = { wallId: w.id, wallName: w.name, structure: w.structure, wallOrder: w.wallOrder, tags: [] };
    if (w.set) return w.set.climbs.filter((c) => !c.stripped).map((c) => ({ ...base, id: c.id, colorId: c.colorId, grade: c.grade, tags: c.tags, staffId: c.claimedBy, stretch: c.stretch, pos: c.pos, live: false }));
    return w.live.map((c) => ({ ...base, id: c.id, colorId: c.colorId, grade: c.grade, staffId: null, stretch: null, pos: null, live: true }));
  });
}

/** `ropes` (the gym's rope read) makes rope walls check anchor by anchor, as the worker does. */
const checkInput = (day: SetterDay, slots: CheckSlot[], ropes?: SetterRopes) => ({
  ...ropeCheckInput(ropes),
  slots,
  colors: day.colors.map((c) => ({ id: c.id, name: c.name, family: c.family })),
  clashes: day.clashes,
  staffNames: day.names,
  me: day.me,
  stretchSize: Object.fromEntries(day.walls.map((w) => [w.id, w.stretchSize])),
});

const planned = (w: DayWall): SetterClimb[] => (w.set?.climbs ?? []).filter((c) => !c.stripped);

/** A wall's unclaimed slots, easiest first, no grade last. */
export const poolOf = (w: DayWall): SetterClimb[] =>
  planned(w)
    .filter((c) => c.claimedBy === null)
    .sort((a, b) => (a.grade ?? 99) - (b.grade ?? 99) || (a.id < b.id ? -1 : 1));

/** One stretch's places left to right: the climb in each, or null. */
export const placed = (w: DayWall, n: number): (SetterClimb | null)[] => {
  const here = planned(w).filter((c) => c.stretch === n && c.pos !== null);
  return Array.from({ length: w.stretchSize }, (_, pos) => here.find((c) => c.pos === pos) ?? null);
};

/** Who is setting a wall, for its name on the map: first names left to right, you as You, "+2" past two; "Open" when nobody holds a stretch. */
export function settersOn(w: Pick<DayWall, 'stretches'>, me: string, names: Record<string, string>): string {
  const ids = [...new Set([...w.stretches].sort((a, b) => a.n - b.n).flatMap((s) => (s.staffId ? [s.staffId] : [])))];
  if (!ids.length) return 'Open';
  const first = (id: string) => (id === me ? 'You' : (names[id] ?? 'Someone').split(' ')[0]!);
  return ids.slice(0, 2).map(first).join(', ') + (ids.length > 2 ? ` +${ids.length - 2}` : '');
}

/** Where a pool chip tapped on the board goes: the first empty place in the lowest stretch `me` holds on the wall; null when none is open. */
export function firstOpenPlace(w: DayWall, me: string): { stretch: number; pos: number } | null {
  for (const s of [...w.stretches].sort((a, b) => a.n - b.n)) {
    if (s.staffId !== me) continue;
    const pos = placed(w, s.n).indexOf(null);
    if (pos >= 0) return { stretch: s.n, pos };
  }
  return null;
}

/** `dots`: each climb's grade and colour, left to right. `noted`: a mild note (same grade next door) names one of them. */
type HandStretch = { wallName: string; n: number; grades: (number | null)[]; dots: { grade: number | null; color: SetterColor | undefined }[]; full: boolean; warned: boolean; noted: boolean };
export type Hand = { staffId: string; name: string; stretches: HandStretch[] };

const HAND_KINDS: Warning['kind'][] = ['hand-repeat', 'hand-bunched'];
const NEXT_KINDS: Warning['kind'][] = ['same-colour-neighbour', 'family-neighbour', 'clash-neighbour', 'grade-neighbour'];

/** A mild kind: shown where it applies, never counted. */
export const isNote = (w: Pick<Warning, 'kind'>): boolean => MILD_KINDS.includes(w.kind);

type WarningGroups = { next: Warning[]; hands: Warning[]; across: Warning[] };

/** The day's warnings under the three headings the board shows: next to each other, hands, and across the set (duplicates, style clusters, remainders). */
export function groupWarnings(warnings: Warning[]): WarningGroups {
  return {
    next: warnings.filter((w) => NEXT_KINDS.includes(w.kind)),
    hands: warnings.filter((w) => HAND_KINDS.includes(w.kind)),
    across: warnings.filter((w) => !NEXT_KINDS.includes(w.kind) && !HAND_KINDS.includes(w.kind)),
  };
}

/** The header's count: "{n} warnings" for neighbour and hand warnings, then "{m} across the set"; either part only when it has any, nothing when neither does. Notes (the mild kinds) are not counted. */
export function warningCount(g: WarningGroups): string {
  const firm = (list: Warning[]) => list.filter((w) => !isNote(w)).length;
  const [n, across] = [firm(g.next) + firm(g.hands), firm(g.across)];
  return [n > 0 && `${n} ${n === 1 ? 'warning' : 'warnings'}`, across > 0 && `${across} across the set`].filter(Boolean).join(' · ');
}

/** Slots a chip marks with a dot: only where a slot sits is the problem (neighbours and hands). */
export const dottedSlots = (g: WarningGroups): Set<string> => new Set([...g.next, ...g.hands].flatMap((w) => w.slotIds));

/** Everyone's hand: each staff member (and anyone removed who still holds something) with the stretches they hold on walls still being set. */
export function handsOf(day: SetterDay): Hand[] {
  const open = day.walls.filter((w) => w.set?.status === 'pending');
  const holders = open.flatMap((w) => w.stretches.map((s) => s.staffId)).filter((id): id is string => id !== null);
  const ids = [...new Set([...day.staff.map((p) => p.id), ...holders])];
  return ids.map((staffId) => ({
    staffId,
    name: day.names[staffId] ?? 'Someone',
    stretches: open.flatMap((w) =>
      w.stretches
        .filter((s) => s.staffId === staffId)
        .map((s): HandStretch => {
          const mine = placed(w, s.n).filter((c): c is SetterClimb => c !== null);
          const ids = new Set(mine.map((c) => c.id));
          return {
            wallName: w.name,
            n: s.n,
            grades: mine.map((c) => c.grade),
            dots: mine.map((c) => ({ grade: c.grade, color: day.colors.find((x) => x.id === c.colorId) })),
            full: mine.length === w.stretchSize,
            warned: day.warnings.some((x) => HAND_KINDS.includes(x.kind) && x.slotIds.some((id) => ids.has(id))),
            noted: day.warnings.some((x) => x.kind === 'grade-neighbour' && x.slotIds.some((id) => ids.has(id))),
          };
        }),
    ),
  }));
}

/**
 * The warnings the caller would add by taking this slot into (stretch, pos), with `tag` as its style if given: the day checked
 * with it placed, minus what it already has. A duplicate depends on where the slot lands, so one that names the slot once placed
 * is always listed when it also names a climb whose wall is settled (placed, or live); a twin still in the pool could go
 * anywhere. A far duplicate of a pair the board already named is not listed (placing it far away made nothing worse).
 */
export function wouldWarn(day: SetterDay, climbId: string, stretch: number, pos: number, tag: string | null = null, ropes?: SetterRopes): Warning[] {
  const slots = slotsOf(day);
  const slot = slots.find((s) => s.id === climbId);
  if (!slot || slot.staffId !== null) return [];
  const after = slots.map((s) => (s.id === climbId ? { ...s, staffId: day.me, stretch, pos, tags: tag ? [tag] : s.tags } : s));
  const [was, now] = [checkDay(checkInput(day, slots, ropes)), checkDay(checkInput(day, after, ropes))];
  const names = (w: Warning) => w.slotIds.includes(climbId);
  const knownPair = was.some((w) => (w.kind === 'duplicate' || w.kind === 'duplicate-far') && names(w));
  const added = new Set(newWarnings(was, now).filter((w) => !(w.kind === 'duplicate-far' && names(w) && knownPair)));
  const settled = new Set(slots.filter((s) => s.id !== climbId && (s.live || s.stretch !== null)).map((s) => s.id));
  return now.filter((w) => added.has(w) || (w.kind === 'duplicate' && names(w) && w.slotIds.some((id) => settled.has(id))));
}

/** The pool's ids in the order the sheet lists them for a place: slots that fit (nothing raised) first, then those with only a note, then those that warn; each group as `poolOf` has it. */
export function poolOrder(day: SetterDay, w: DayWall, stretch: number, pos: number, ropes?: SetterRopes): string[] {
  const rank = (id: string) => {
    const raised = wouldWarn(day, id, stretch, pos, null, ropes);
    return raised.length === 0 ? 0 : raised.every(isNote) ? 1 : 2;
  };
  return poolOf(w)
    .map((c, i) => ({ id: c.id, i, rank: rank(c.id) }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((x) => x.id);
}

/** A raised warning as one short line on the row of the slot being picked: a same-grade neighbour reads "Next to Jo’s V5". */
export function reasonLine(day: SetterDay, w: Warning, climbId: string): string {
  if (w.kind !== 'grade-neighbour') return w.text;
  const other = day.walls.flatMap((x) => x.set?.climbs ?? []).find((c) => c.id !== climbId && w.slotIds.includes(c.id));
  if (!other) return w.text;
  const whose = other.claimedBy === day.me ? 'your' : `${day.names[other.claimedBy ?? ''] ?? 'someone'}’s`;
  return `Next to ${whose} ${gradeLabelOf(other.grade, 'boulder')}`;
}

/** For each of `tags`, the style-cluster warning taking the slot with that style would add; tags that add none are left out. */
export function styleWarnings(day: SetterDay, climbId: string, stretch: number, pos: number, tags: string[], ropes?: SetterRopes): Record<string, string> {
  const out: Record<string, string> = {};
  for (const tag of tags) {
    const cluster = wouldWarn(day, climbId, stretch, pos, tag, ropes).find((w) => w.kind === 'style-cluster');
    if (cluster) out[tag] = cluster.text;
  }
  return out;
}

/** Whether "Take my stretch" is offered on stretch `n`: a boulder wall, slots left in the pool, and the stretch open or mine with nothing in it. */
export function canTakeStretch(w: DayWall, n: number, me: string, kind: 'boulder' | 'rope'): boolean {
  const holder = w.stretches.find((s) => s.n === n)?.staffId ?? null;
  return kind === 'boulder' && poolOf(w).length > 0 && (holder === null || (holder === me && placed(w, n).every((c) => c === null)));
}

/** `day` with the picked slots already placed in `stretch` (position = index) for the caller, so each later pick is checked against the earlier ones. */
const withPlaced = (day: SetterDay, stretch: number, ids: string[]): SetterDay => ({
  ...day,
  walls: day.walls.map((w) => (w.set ? { ...w, set: { ...w.set, climbs: w.set.climbs.map((c) => (ids.includes(c.id) ? { ...c, claimedBy: day.me, stretch, pos: ids.indexOf(c.id) } : c)) } } : w)),
});

/**
 * Up to `wall.stretchSize` pool slots for one stretch, left to right: grades all different, spread by taking from the low and high
 * ends of the pool in turn; colours all different; no warm colour next to another warm (neutral fits anywhere); and, among the
 * arrangements that fit, the one that adds no warning (`wouldWarn`). A rule that cannot be kept for lack of climbs is dropped, grade last.
 */
export function pickStretch(day: SetterDay, wall: DayWall, stretch: number): string[] {
  const pool = poolOf(wall);
  const size = Math.min(wall.stretchSize, pool.length);
  const familyOf = (c: SetterClimb) => day.colors.find((k) => k.id === c.colorId)?.family;
  const graded = pool.filter((c) => c.grade !== null);
  const order = [...graded.flatMap((_, i) => (i % 2 === 0 ? [graded[i / 2]!] : [graded[graded.length - 1 - (i - 1) / 2]!])), ...pool.filter((c) => c.grade === null)];
  const seen = new Set<string>();
  const alternating = order.filter((c) => !seen.has(c.id) && !!seen.add(c.id));
  // Most warm climbs a row of `size` can hold with none side by side.
  const warmCap = Math.ceil(size / 2);
  const rules: ((c: SetterClimb, chosen: SetterClimb[]) => boolean)[][] = [
    [(c, ch) => !ch.some((x) => x.grade === c.grade), (c, ch) => !ch.some((x) => x.colorId === c.colorId), (c, ch) => familyOf(c) !== 'warm' || ch.filter((x) => familyOf(x) === 'warm').length < warmCap],
    [(c, ch) => !ch.some((x) => x.grade === c.grade), (c, ch) => !ch.some((x) => x.colorId === c.colorId)],
    [(c, ch) => !ch.some((x) => x.grade === c.grade)],
    [],
  ];
  const chosen: SetterClimb[] = [];
  const clean = (placedIds: string[], c: SetterClimb) => wouldWarn(withPlaced(day, stretch, placedIds), c.id, stretch, placedIds.length).length === 0;
  // Clean in some place still free: the slots go in left to right for now, and the arrangement below moves them.
  const fitsClean = (placedIds: string[], c: SetterClimb) => Array.from({ length: size - placedIds.length }, (_, i) => placedIds.length + i).some((pos) => wouldWarn(withPlaced(day, stretch, placedIds), c.id, stretch, pos).length === 0);
  // Within a rule tier, slots that add no warning beside the picks so far come first; the rest only fill what is left.
  for (const tier of rules)
    for (const wantClean of [true, false])
      for (const c of alternating)
        if (chosen.length < size && !chosen.includes(c) && tier.every((ok) => ok(c, chosen)) && (!wantClean || fitsClean(chosen.map((x) => x.id), c))) chosen.push(c);

  // Arrange them: depth first over the places, trying slots that add no warning first.
  const arrange = (placedIds: string[], left: SetterClimb[], strict: boolean): string[] | null => {
    if (left.length === 0) return placedIds;
    const prev = chosen.find((c) => c.id === placedIds[placedIds.length - 1]);
    const fits = left.filter((c) => !(strict && prev && familyOf(prev) === 'warm' && familyOf(c) === 'warm'));
    const ranked = [...fits.filter((c) => clean(placedIds, c)), ...fits.filter((c) => !clean(placedIds, c))];
    for (const c of ranked) {
      const done = arrange([...placedIds, c.id], left.filter((x) => x !== c), strict);
      if (done) return done;
    }
    return null;
  };
  return arrange([], chosen, true) ?? arrange([], chosen, false) ?? [];
}
