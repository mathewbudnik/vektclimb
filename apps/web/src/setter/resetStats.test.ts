// The reset screen's projected stats, checked against Plastic's Projected Stats for the same counts.
import { describe, expect, it } from 'vitest';
import type { SetterColor, SetterFloor } from '@vekt/shared';
import { countsOf } from './plan';
import { pourColour, pourInto, projectReset, targetLines, verdict } from './resetStats';

const colour = (id: string, name: string): SetterColor => ({ id, name, hex: '#000000', hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' }) as SetterColor;
const COLORS = ['Unassigned', 'Red', 'Black', 'Pink', 'Purple', 'Blue', 'Green', 'Yellow', 'Orange'].map((n) => colour(n.toLowerCase(), n));

type FloorWall = SetterFloor['walls'][number];
const fw = (id: string, climbs: [string | null, number | null][]): FloorWall => ({
  id, name: id, polyline: [], zone: null, labelAt: [0, 0], parts: null, setDate: 1, pending: false,
  climbs: climbs.map(([colorId, grade], i) => ({ id: `${id}-${i}`, colorId, grade, pin: null })),
});

// Plastic, Silver Street, 2026-12-09: Zone 6's set, and the rest of the gym's boulders per grade (Gym Distribution on a
// full reset with an empty grid: 291).
const ZONE6: [string, number][] = [['purple', 1], ['pink', 3], ['orange', 4], ['yellow', 5], ['green', 7], ['black', 8]];
const REST: Record<string, number> = { none: 15, 0: 22, 1: 24, 2: 33, 3: 34, 4: 37, 5: 34, 6: 27, 7: 25, 8: 17, 9: 13, 10: 7, 11: 2, 12: 1 };
const restWall = fw('rest', Object.entries(REST).flatMap(([g, n]) => Array.from({ length: n }, (): [string, number | null] => ['red', g === 'none' ? null : Number(g)])));
const zone6Climbs = ZONE6.map(([colorId, grade]) => ({ colorId, grade, stripped: false }));
const floor: SetterFloor = { floorLines: [], pads: [], walls: [restWall, fw('z6', ZONE6)] };
const base = { kind: 'boulder' as const, wallId: 'z6', wallClimbs: zone6Climbs, floor, kindOf: () => 'boulder' as const, colors: COLORS };
const bar = (s: { bars: { grade: number | null; total: number }[] } | null, grade: number | null) => s?.bars.find((b) => b.grade === grade)?.total ?? 0;

describe('projectReset, full reset (Plastic parity)', () => {
  it('an empty grid takes the old set out of the gym: 297 → 291', () => {
    const p = projectReset({ ...base, mode: 'full', counts: {} });
    expect(p.wall).toBeNull();
    expect(p.added).toBe(0);
    expect(p.gym!.total).toBe(291);
    expect(bar(p.gym, 3)).toBe(34);
    expect(bar(p.gym, null)).toBe(15);
  });

  it('Use current set counts gives back the wall and the gym as they are now: 6 and 297', () => {
    const p = projectReset({ ...base, mode: 'full', counts: countsOf(zone6Climbs) });
    expect(p.wall!.total).toBe(6);
    expect(p.gym!.total).toBe(297);
    expect([1, 3, 4, 5, 7, 8].map((g) => bar(p.gym, g))).toEqual([25, 35, 38, 35, 26, 18]);
  });

  it('Reset colours onto Unassigned, then one more V3: wall 7 (V3 2), gym 298 (V3 36)', () => {
    const counts = pourInto(countsOf(zone6Climbs), 'unassigned');
    counts.unassigned!['3'] = (counts.unassigned!['3'] ?? 0) + 1;
    const p = projectReset({ ...base, mode: 'full', counts });
    expect(p.wall!.total).toBe(7);
    expect(bar(p.wall, 3)).toBe(2);
    expect(p.wall!.colours.map((c) => c.paint.name)).toEqual(['Unassigned']);
    expect(p.gym!.total).toBe(298);
    expect(bar(p.gym, 3)).toBe(36);
  });

  it('the previous set is the wall’s set as it is now, for the overlay', () => {
    const p = projectReset({ ...base, mode: 'full', counts: {} });
    expect(p.previous!.total).toBe(6);
    expect(p.wallTotal).toBe(0);
  });

  it('a stripped climb is not part of the previous set', () => {
    const p = projectReset({ ...base, mode: 'full', counts: {}, wallClimbs: [...zone6Climbs, { colorId: 'red', grade: 2, stripped: true }] });
    expect(p.previous!.total).toBe(6);
  });

  it('counts only walls of the same kind in the gym', () => {
    const p = projectReset({ ...base, mode: 'full', counts: {}, kindOf: (id) => (id === 'rest' ? 'rope' : 'boulder') });
    expect(p.gym).toBeNull();
  });
});

describe('projectReset, fill-in', () => {
  it('keeps the set in the gym and on the wall total: +2 / 8, gym 299', () => {
    const p = projectReset({ ...base, mode: 'fill', counts: { red: { 3: 2 } } });
    expect(p.added).toBe(2);
    expect(p.wallTotal).toBe(8);
    expect(p.wall!.total).toBe(2);
    expect(p.previous!.total).toBe(6);
    expect(p.gym!.total).toBe(299);
    expect(bar(p.gym, 3)).toBe(37);
  });
});

describe('pourInto (Reset colours)', () => {
  it('moves every count onto one colour, grade by grade', () => {
    expect(pourInto({ red: { 3: 2, none: 1 }, black: { 3: 1, 5: 4 } }, 'unassigned')).toEqual({ unassigned: { 3: 3, 5: 4, none: 1 } });
  });

  it('pours into Unassigned when the gym has it, else its first colour', () => {
    expect(pourColour(COLORS)).toBe('unassigned');
    expect(pourColour(COLORS.slice(1))).toBe('red');
    expect(pourColour([])).toBeNull();
  });
});

describe('verdict (Plastic’s TargetAlert: count ÷ target)', () => {
  it.each([
    [7, 10, 'off'], [71, 100, 'warning'], [85, 100, 'warning'], [86, 100, 'on'],
    [114, 100, 'on'], [115, 100, 'warning'], [129, 100, 'warning'], [13, 10, 'off'],
  ] as const)('%i of %i is %s', (count, target, want) => {
    expect(verdict(count, target)).toBe(want);
  });

  it('lists the grades off target, worst first, then the warnings; nothing for grades with no target', () => {
    expect(targetLines({ 2: 33, 9: 13, 4: 10 }, { 2: 28, 9: 10, 4: 10, 11: 0 })).toEqual([
      { grade: 9, count: 13, target: 10, verdict: 'off' },
      { grade: 2, count: 33, target: 28, verdict: 'warning' },
    ]);
  });

  it('a targeted grade with nothing planned is off target', () => {
    expect(targetLines({}, { 11: 4 })).toEqual([{ grade: 11, count: 0, target: 4, verdict: 'off' }]);
  });
});
