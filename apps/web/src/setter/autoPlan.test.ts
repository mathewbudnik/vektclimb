import { describe, expect, it } from 'vitest';
import type { SetterClimb, SetterColor, SetterDay } from '@vekt/shared';
import { autoPlan, capOf, sizeOf } from './autoPlan';
import type { Counts } from './plan';
import type { DayWall } from './board/board';

const TARGETS = { '0': 2, '1': 3, '2': 4, '3': 6, '4': 7, '5': 6, '6': 4, '7': 3, '8': 2 };

const wall = (over: Partial<DayWall> & { id: string }): DayWall => ({
  name: `Wall ${over.id}`,
  structure: 'Comp Wall',
  wallOrder: 1,
  stretchSize: 4,
  targets: null,
  stretches: [],
  set: null,
  otherPending: null,
  live: [],
  ageDays: null,
  rotationWeeks: 8,
  ...over,
});
const colour = (id: string, family: SetterColor['family'], sort: number, gradeStart: number | null = null, gradeEnd: number | null = null): SetterColor => ({
  id, name: id, hex: '#000', hex2: null, gradeStart, gradeEnd, sort, family,
});
const COLOURS = [colour('red', 'warm', 1, 0, 12), colour('blue', 'cool', 2, 0, 17), colour('purple', 'cool', 3), colour('black', 'neutral', 4)];
const day = (walls: DayWall[], colors = COLOURS): SetterDay => ({
  date: '2026-12-10',
  rev: '0',
  me: 'j',
  targets: TARGETS,
  maxGrade: 10,
  walls,
  colors,
  clashes: [],
  staff: [],
  names: {},
  warnings: [],
});
const climb = (id: string, grade: number | null, over: Partial<SetterClimb> = {}): SetterClimb => ({
  id, setId: 's', wallId: 'a', colorId: 'red', grade, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});
/** Live climbs, `n` at each grade of `perGrade`, all blue. */
const liveOf = (perGrade: Record<string, number>, prefix: string) =>
  Object.entries(perGrade).flatMap(([g, n]) => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${g}-${i}`, colorId: 'blue', grade: g === 'none' ? null : Number(g) })));

/** Climbs per grade across every colour of one wall's counts. */
const byGrade = (c: Counts): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const row of Object.values(c)) for (const [g, n] of Object.entries(row)) out[g] = (out[g] ?? 0) + n;
  return out;
};
const total = (c: Counts) => Object.values(byGrade(c)).reduce((a, n) => a + n, 0);
/** One entry per climb, low grade first, as [grade, colour]. */
const climbsOf = (c: Counts): [number, string][] =>
  Object.entries(c)
    .flatMap(([colorId, row]) => Object.entries(row).flatMap(([g, n]) => Array.from({ length: n }, (): [number, string] => [Number(g), colorId])))
    .sort((a, b) => a[0] - b[0]);

describe('sizeOf', () => {
  it('counts the live climbs', () => expect(sizeOf(wall({ id: 'a', live: liveOf({ '3': 6 }, 'l') }))).toBe(6));
  it('else the pending set elsewhere, without its stripped climbs', () =>
    expect(sizeOf(wall({ id: 'a', otherPending: { setDate: 1, climbs: [climb('1', 2), climb('2', 3), climb('3', 4), climb('4', 5), climb('5', 6, { stripped: true })] } }))).toBe(4));
  it('else the stretch size', () => expect(sizeOf(wall({ id: 'a', stretchSize: 5 }))).toBe(5));
});

describe('capOf', () => {
  it('is one of each grade up to 8 climbs, two up to 16', () => {
    expect(capOf(6)).toBe(1);
    expect(capOf(8)).toBe(1);
    expect(capOf(12)).toBe(2);
  });
});

describe('autoPlan', () => {
  // The gym's curve at 33 climbs, four V4s short: 2,3,4,6,3,6,4,3,2.
  const shortV4 = { '0': 2, '1': 3, '2': 4, '3': 6, '4': 3, '5': 6, '6': 4, '7': 3, '8': 2 };

  it('a zone with a V4 need keeps the spread: one V4 and six different grades', () => {
    const d = day([wall({ id: 'a', wallOrder: 1 }), wall({ id: 'b', wallOrder: 2, live: liveOf(shortV4, 'b') })]);
    const { counts, need } = autoPlan(d, ['a'], { a: 6 }, {});
    expect(need['4']).toBeGreaterThanOrEqual(4);
    const g = byGrade(counts.a!);
    expect(g['4']).toBe(1);
    expect(Object.keys(g)).toHaveLength(6);
    expect(Object.values(g).every((n) => n === 1)).toBe(true);
  });

  it('a 12-climb zone gets at most 2 of any grade', () => {
    const d = day([wall({ id: 'a', wallOrder: 1 }), wall({ id: 'b', wallOrder: 2, live: liveOf(shortV4, 'b') })]);
    const { counts } = autoPlan(d, ['a'], { a: 12 }, {});
    expect(total(counts.a!)).toBe(12);
    expect(Math.max(...Object.values(byGrade(counts.a!)))).toBeLessThanOrEqual(2);
  });

  it('deals two zones in, each spanning low to high', () => {
    const d = day([wall({ id: 'a', wallOrder: 1 }), wall({ id: 'b', wallOrder: 2 })]);
    const { counts } = autoPlan(d, ['a', 'b'], { a: 6, b: 6 }, {});
    for (const id of ['a', 'b']) {
      const grades = Object.keys(byGrade(counts[id]!)).map(Number);
      expect(total(counts[id]!)).toBe(6);
      expect(grades.some((g) => g <= 2)).toBe(true);
      expect(grades.some((g) => g >= 6 && g <= 8)).toBe(true);
    }
  });

  it('a wall with its own targets follows them, whatever the gym needs', () => {
    const d = day([wall({ id: 'a', targets: { '0': 1, '1': 1 } }), wall({ id: 'b', wallOrder: 2, live: liveOf(shortV4, 'b') })]);
    const { counts } = autoPlan(d, ['a'], { a: 2 }, {});
    expect(byGrade(counts.a!)).toEqual({ '0': 1, '1': 1 });
  });

  it('never gives a colour a grade outside its range', () => {
    const narrow = [colour('red', 'warm', 1, 0, 2), ...COLOURS.slice(1)];
    const d = day([wall({ id: 'a' })], narrow);
    const { counts } = autoPlan(d, ['a'], { a: 12 }, {});
    expect(Object.keys(counts.a!.red ?? {}).every((g) => Number(g) <= 2)).toBe(true);
    expect(counts.a!.red?.['5']).toBeUndefined();
  });

  it('a zone of 4 or fewer gets all different colours', () => {
    const d = day([wall({ id: 'a', wallOrder: 1 }), wall({ id: 'b', wallOrder: 2 })]);
    const { counts } = autoPlan(d, ['a', 'b'], { a: 4, b: 3 }, {});
    for (const id of ['a', 'b']) {
      const colours = climbsOf(counts[id]!).map(([, c]) => c);
      expect(new Set(colours).size).toBe(colours.length);
    }
  });

  it('does not put two warm climbs next to each other when a cool one is free', () => {
    const d = day([wall({ id: 'a', wallOrder: 1 }), wall({ id: 'b', wallOrder: 2 })]);
    const { counts } = autoPlan(d, ['a', 'b'], { a: 8, b: 6 }, {});
    const family = new Map(COLOURS.map((c) => [c.id, c.family]));
    for (const id of ['a', 'b']) {
      const fams = climbsOf(counts[id]!).map(([, c]) => family.get(c));
      for (let i = 1; i < fams.length; i++) expect(fams[i - 1] === 'warm' && fams[i] === 'warm').toBe(false);
    }
  });

  it('counts a hand-edited wall at its planned grades: its V3s lower the V3 need', () => {
    const walls = [wall({ id: 'a', wallOrder: 1 }), wall({ id: 'b', wallOrder: 2, live: liveOf(shortV4, 'b') }), wall({ id: 'c', wallOrder: 3 })];
    const without = autoPlan(day(walls), ['a'], { a: 12 }, { c: {} });
    const withV3s = autoPlan(day(walls), ['a'], { a: 12 }, { c: { red: { '3': 4 } } });
    expect(withV3s.need['3'] ?? 0).toBeLessThan(without.need['3'] ?? 0);
    expect(byGrade(withV3s.counts.a!)['3'] ?? 0).toBeLessThan(byGrade(without.counts.a!)['3'] ?? 0);
  });

  it('a fixed wall replaces its live climbs in the standing', () => {
    const walls = [wall({ id: 'a', wallOrder: 1 }), wall({ id: 'c', wallOrder: 2, live: liveOf({ '4': 10 }, 'c') })];
    const { need } = autoPlan(day(walls), ['a'], { a: 6 }, { c: {} });
    expect(need['4']).toBeGreaterThan(0);
  });

  it('ungraded climbs standing do not change the need', () => {
    const plain = day([wall({ id: 'a', wallOrder: 1 }), wall({ id: 'b', wallOrder: 2, live: liveOf(shortV4, 'b') })]);
    const withV = day([wall({ id: 'a', wallOrder: 1 }), wall({ id: 'b', wallOrder: 2, live: liveOf({ ...shortV4, none: 5 }, 'b') })]);
    expect(autoPlan(withV, ['a'], { a: 6 }, {}).need).toEqual(autoPlan(plain, ['a'], { a: 6 }, {}).need);
  });

  it('keeps only positive needs, and the counts add up to the sizes', () => {
    const d = day([wall({ id: 'a', wallOrder: 1 }), wall({ id: 'b', wallOrder: 2, live: liveOf(shortV4, 'b') }), wall({ id: 'c', wallOrder: 3 })]);
    const { counts, need, after } = autoPlan(d, ['a', 'c'], { a: 6, c: 9 }, {});
    expect(Object.values(need).every((n) => n > 0)).toBe(true);
    expect(total(counts.a!)).toBe(6);
    expect(total(counts.c!)).toBe(9);
    expect(Object.values(after).reduce((a, n) => a + n, 0)).toBe(33 + 15);
  });
});
