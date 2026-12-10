// Plan a reset from the gym's grade curve: the climbs each zone being reset should get, by colour and grade.
import { expected, type GradeTargets, type SetterColor, type SetterDay } from '@vekt/shared';
import { countsOf, type Counts } from './plan';
import type { DayWall } from './board/board';

/** How many climbs a zone takes: its live climbs, else its pending set elsewhere (stripped ones left out), else its stretch size. */
export function sizeOf(w: DayWall): number {
  if (w.live.length) return w.live.length;
  const pending = (w.otherPending?.climbs ?? []).filter((c) => !c.stripped).length;
  return pending || w.stretchSize;
}

/** Only a zone with no saved plan, on this day or another, starts filled from the curve; a planned one keeps its counts. */
export const startsFromCurve = (w: DayWall): boolean => w.set?.status !== 'pending' && !w.otherPending;

/** The most climbs of one grade a zone of `size` gets: 6 climbs → 1 of each grade, 12 → 2. */
export const capOf = (size: number) => Math.ceil(size / 8);

export const hasWeight = (t: GradeTargets | null): t is GradeTargets => !!t && Object.values(t).some((w) => w > 0);
const add = (into: Record<string, number>, g: string, n: number) => (into[g] = (into[g] ?? 0) + n);

/**
 * Colours for one zone's grades, low to high. Each climb takes the first colour by: its range covers the grade, it is
 * not on this zone yet, it is the least used at that grade gym-wide (`used`, which this updates), its family differs
 * from the previous climb's (neutral matches anything), then sort and id. A rule no colour passes is dropped.
 */
function colourIn(grades: Record<string, number>, colors: SetterColor[], used: Counts): Counts {
  const out: Counts = {};
  const onWall = new Set<string>();
  let prev: SetterColor | null = null;
  const order = Object.keys(grades).map(Number).sort((a, b) => a - b);
  for (const g of order) {
    for (let i = 0; i < grades[g]!; i++) {
      let pool = colors.filter((c) => (c.gradeStart == null || c.gradeStart <= g) && (c.gradeEnd == null || g <= c.gradeEnd));
      if (!pool.length) pool = colors;
      const fresh = pool.filter((c) => !onWall.has(c.id));
      if (fresh.length) pool = fresh;
      const usedAt = (c: SetterColor) => used[c.id]?.[g] ?? 0;
      const clash = (c: SetterColor) => (prev && c.family !== 'neutral' && c.family === prev.family ? 1 : 0);
      const pick = [...pool].sort((a, b) => usedAt(a) - usedAt(b) || clash(a) - clash(b) || a.sort - b.sort || a.id.localeCompare(b.id))[0];
      if (!pick) continue;
      out[pick.id] = { ...out[pick.id], [g]: (out[pick.id]?.[g] ?? 0) + 1 };
      used[pick.id] = { ...used[pick.id], [g]: usedAt(pick) + 1 };
      onWall.add(pick.id);
      prev = pick;
    }
  }
  return out;
}

/**
 * Fill the `auto` zones from the gym's curve. Standing is every other wall's live climbs, with the `fixed` walls
 * (hand-edited or pending) counted at their planned counts instead. A zone with its own targets fills from those. The
 * rest are dealt one climb a turn in wall order: each takes the grade the gym is shortest of, among those it holds fewer
 * than `capOf(size)` of. Throws when the gym has no target weight: the caller keeps `prefillOf` then.
 *
 * `need` is the gym's shortfall per grade before the fill (positive entries only); `after` is climbs per grade once the
 * day is set.
 */
export function autoPlan(
  day: SetterDay,
  auto: string[],
  sizes: Record<string, number>,
  fixed: Record<string, Counts>,
): { counts: Record<string, Counts>; need: Record<string, number>; after: Record<string, number> } {
  const targets = day.targets;
  if (!hasWeight(targets)) throw new Error('autoPlan needs gym targets with weight');
  const autoSet = new Set(auto);

  // 1. Standing, per grade and per colour and grade.
  const standing: Record<string, number> = {};
  const used: Counts = {};
  // `used` is per colour and grade, for the colour rule; unpainted live climbs count toward `standing` only.
  const use = (c: Counts) => {
    for (const [colorId, row] of Object.entries(c))
      for (const [g, n] of Object.entries(row)) if (g !== 'none') used[colorId] = { ...used[colorId], [g]: (used[colorId]?.[g] ?? 0) + n };
  };
  const join = (c: Counts) => {
    use(c);
    for (const row of Object.values(c)) for (const [g, n] of Object.entries(row)) if (g !== 'none') add(standing, g, n);
  };
  for (const w of day.walls) {
    if (autoSet.has(w.id) || w.id in fixed) continue;
    for (const c of w.live) if (c.grade != null) add(standing, String(c.grade), 1);
    use(countsOf(w.live));
  }
  for (const c of Object.values(fixed)) join(c);

  const counts: Record<string, Counts> = {};
  const zones = day.walls.filter((w) => autoSet.has(w.id)).sort((a, b) => a.wallOrder - b.wallOrder);

  // 2. Zones with their own targets.
  const dealt: DayWall[] = [];
  for (const w of zones) {
    const own = hasWeight(w.targets) ? expected(w.targets, sizes[w.id] ?? 0) : null;
    if (!own) {
      dealt.push(w);
      continue;
    }
    counts[w.id] = colourIn(own, day.colors, used);
    join(counts[w.id]!);
  }

  // 3. The gym's curve.
  const n = dealt.reduce((a, w) => a + (sizes[w.id] ?? 0), 0);
  const graded = Object.values(standing).reduce((a, x) => a + x, 0);
  const want = expected(targets, graded + n) ?? {};
  const weight = (g: string) => targets[g] ?? 0;
  const targeted = Object.keys(targets).filter((g) => weight(g) > 0);
  const deficit: Record<string, number> = Object.fromEntries(targeted.map((g) => [g, (want[g] ?? 0) - (standing[g] ?? 0)]));
  const need = Object.fromEntries(Object.entries(deficit).filter(([, d]) => d > 0));

  // 4. Deal, one climb a turn in wall order.
  const held: Record<string, Record<string, number>> = Object.fromEntries(dealt.map((w) => [w.id, {}]));
  const cap: Record<string, number> = Object.fromEntries(dealt.map((w) => [w.id, capOf(sizes[w.id] ?? 0)]));
  const left = (w: DayWall) => (sizes[w.id] ?? 0) - Object.values(held[w.id]!).reduce((a, x) => a + x, 0);
  while (dealt.some((w) => left(w) > 0)) {
    for (const w of dealt) {
      if (left(w) <= 0) continue;
      const mine = held[w.id]!;
      let open = targeted.filter((g) => (mine[g] ?? 0) < cap[w.id]!);
      while (!open.length) {
        cap[w.id]! += 1;
        open = targeted.filter((g) => (mine[g] ?? 0) < cap[w.id]!);
      }
      // Deviation from the brief: between grades tied on deficit and weight, the one farthest from the mean grade this
      // zone already holds wins, before the lower grade. With "lower grade" alone, the first zone dealt takes every low
      // grade of a mirrored tie (V2/V6, V1/V7, V0/V8) and the next zone every high one, so neither keeps its spread.
      const count = Object.values(mine).reduce((a, x) => a + x, 0);
      const mean = count ? Object.entries(mine).reduce((a, [h, x]) => a + Number(h) * x, 0) / count : null;
      const far = (h: string) => (mean == null ? 0 : Math.abs(Number(h) - mean));
      const g = open.sort((a, b) => deficit[b]! - deficit[a]! || weight(b) - weight(a) || far(b) - far(a) || Number(a) - Number(b))[0]!;
      mine[g] = (mine[g] ?? 0) + 1;
      deficit[g]! -= 1;
    }
  }

  // 5. Colours, per zone.
  for (const w of dealt) {
    counts[w.id] = colourIn(held[w.id]!, day.colors, used);
    join(counts[w.id]!);
  }

  return { counts, need, after: standing };
}

/**
 * Plan a day's counts: `manual` holds every picked wall (its entry for an auto zone is a placeholder). The boulder zones
 * in `auto` are filled from the curve; every other picked boulder wall stands at its hand-entered counts. Rope walls stay
 * as entered and out of the boulder curve. Null when the gym has no curve, or while `isRope` is null because the ropes
 * read isn't in (a rope wall would otherwise count as a boulder): the caller keeps `manual`.
 */
export function planFill(
  day: SetterDay,
  manual: Record<string, Counts>,
  auto: ReadonlySet<string>,
  sizes: Record<string, number>,
  isRope: ((wallId: string) => boolean) | null,
): { counts: Record<string, Counts>; need: Record<string, number>; after: Record<string, number> } | null {
  if (!hasWeight(day.targets) || !isRope) return null;
  const boulders = { ...day, walls: day.walls.filter((w) => !isRope(w.id)) };
  const filled = Object.keys(manual).filter((id) => auto.has(id) && !isRope(id));
  const fixed = Object.fromEntries(Object.entries(manual).filter(([id]) => !auto.has(id) && !isRope(id)));
  const { counts, need, after } = autoPlan(boulders, filled, sizes, fixed);
  return { counts: { ...manual, ...counts }, need, after };
}

/**
 * What "The day" drawer compares with the curve: with a curve (and a boulder day), the gym after the day, standing plus
 * everything planned, the same `after` the cards use; otherwise the day's own planned climbs, as before.
 */
export const daySpread = (fill: { after: Record<string, number> } | null, planned: Record<string, number>, ropeDay: boolean): Record<string, number> =>
  fill && !ropeDay ? fill.after : planned;
