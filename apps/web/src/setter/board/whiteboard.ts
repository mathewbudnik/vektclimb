// The numbers behind the setting day (docs/plan/setter-map-board.md): which walls are being reset today, what the grade
// curve still asks for, which walls to suggest, and what each wall's pin shows. Pure; the board only draws it.
import { SETTER_STATUS, type SetterClimb, type SetterDay } from '@vekt/shared';
import { autoPlan, hasWeight } from '../autoPlan';
import { stretchCountOf, type DayWall } from './mapSpots';

const unstripped = (w: DayWall): SetterClimb[] => (w.set?.climbs ?? []).filter((c) => !c.stripped);

/** The boulder walls being reset today: those whose set is still pending. */
export const todayWalls = (day: SetterDay, isRope: (id: string) => boolean): DayWall[] =>
  day.walls.filter((w) => !isRope(w.id) && w.set?.status === 'pending');

type Whiteboard = { left: Record<number, number>; over: Record<number, number>; stillNeeded: number; overPlan: number };
const sumOf = (r: Record<number, number>) => Object.values(r).reduce((a, n) => a + n, 0);

/**
 * What the curve asks of today against what is already taken. The plan is autoPlan's for today's walls at their slot
 * counts; each taken, graded climb on them counts off its grade. A grade still short goes in `left`, one past its plan in
 * `over` (as a positive number). No curve gives all zeros.
 */
export function whiteboard(day: SetterDay, isRope: (id: string) => boolean): Whiteboard {
  const today = todayWalls(day, isRope);
  if (!hasWeight(day.targets) || !today.length) return { left: {}, over: {}, stillNeeded: 0, overPlan: 0 };

  const boulders = { ...day, walls: day.walls.filter((w) => !isRope(w.id)) };
  const sizes = Object.fromEntries(today.map((w) => [w.id, unstripped(w).length]));
  const { counts } = autoPlan(boulders, today.map((w) => w.id), sizes, {});

  const net: Record<number, number> = {};
  for (const c of Object.values(counts))
    for (const row of Object.values(c)) for (const [g, n] of Object.entries(row)) if (g !== 'none') net[Number(g)] = (net[Number(g)] ?? 0) + n;
  for (const w of today) for (const c of unstripped(w)) if (c.stretch !== null && c.grade != null) net[c.grade] = (net[c.grade] ?? 0) - 1;

  const left: Record<number, number> = {};
  const over: Record<number, number> = {};
  for (const [g, n] of Object.entries(net)) {
    if (n > 0) left[Number(g)] = n;
    else if (n < 0) over[Number(g)] = -n;
  }
  return { left, over, stillNeeded: sumOf(left), overPlan: sumOf(over) };
}

/** Each setter takes about this many boulders in a day. */
const PER_SETTER = 4;

/** Boulder walls to reset today: the oldest first (no age last), added until their live climbs reach 4 for each setter. */
export function suggestToday(day: SetterDay, crew: number, isRope: (id: string) => boolean): string[] {
  const age = (w: DayWall) => w.ageDays ?? -Infinity;
  const walls = day.walls.filter((w) => !isRope(w.id) && w.live.length > 0).sort((a, b) => age(b) - age(a));
  const picked: string[] = [];
  let held = 0;
  for (const w of walls) {
    if (held >= PER_SETTER * crew) break;
    picked.push(w.id);
    held += w.live.length;
  }
  return picked;
}

/** A pending set with at least one climb, every unstripped one placed, graded, coloured and finished. */
export function readyToPublish(w: DayWall): boolean {
  const climbs = unstripped(w);
  return (
    w.set?.status === 'pending' &&
    climbs.length > 0 &&
    climbs.every((c) => c.stretch !== null && c.grade != null && c.colorId != null && c.status >= SETTER_STATUS.COMPLETE)
  );
}

/** A wall pin's facts: stretches nobody holds, whether you hold one, climbs finished of those in the set, and ready to publish. */
export function wallState(w: DayWall, me: string): { open: number; mine: boolean; finished: number; total: number; ready: boolean } {
  const climbs = unstripped(w);
  const size = Math.max(1, w.stretchSize);
  const held = new Set(w.stretches.filter((s) => s.staffId).map((s) => s.n));
  let open = 0;
  for (let n = 0; n < stretchCountOf(w) && n * size < climbs.length; n++) if (!held.has(n)) open++;
  return {
    open,
    mine: w.stretches.some((s) => s.staffId === me),
    finished: climbs.filter((c) => c.status >= SETTER_STATUS.COMPLETE).length,
    total: climbs.length,
    ready: readyToPublish(w),
  };
}
