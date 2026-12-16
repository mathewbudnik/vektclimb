import { describe, expect, it } from 'vitest';
import { SETTER_STATUS, type SetterClimb, type SetterColor, type SetterDay } from '@vekt/shared';
import { readyToPublish, suggestToday, todayWalls, wallState, whiteboard } from './whiteboard';

type DayWall = SetterDay['walls'][number];

const TARGETS = { '0': 2, '1': 3, '2': 4, '3': 6, '4': 7, '5': 6, '6': 4, '7': 3, '8': 2 };
const colour = (id: string, family: SetterColor['family'], sort: number): SetterColor => ({
  id, name: id, hex: '#000', hex2: null, gradeStart: null, gradeEnd: null, sort, family,
});
const COLOURS = [colour('red', 'warm', 1), colour('blue', 'cool', 2), colour('purple', 'cool', 3), colour('black', 'neutral', 4)];
const climb = (id: string, grade: number | null, over: Partial<SetterClimb> = {}): SetterClimb => ({
  id, setId: 's', wallId: 'a', colorId: 'red', grade, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});
const slots = (wallId: string, n: number): SetterClimb[] => Array.from({ length: n }, (_, i) => climb(`${wallId}-${i}`, null, { wallId, colorId: null }));
const liveOf = (wallId: string, n: number): SetterClimb[] => Array.from({ length: n }, (_, i) => climb(`${wallId}-live${i}`, 3, { wallId, live: true }));
const wall = (id: string, over: Partial<DayWall> = {}): DayWall => ({
  id, name: `Wall ${id}`, structure: 'Zones', wallOrder: 1, stretchSize: 4, targets: null, stretches: [], set: null, otherPending: null,
  live: [], ageDays: null, rotationWeeks: 6, ...over,
});
const pending = (id: string, climbs: SetterClimb[], over: Partial<DayWall> = {}): DayWall =>
  wall(id, { set: { id: `set-${id}`, status: 'pending', climbs }, live: liveOf(id, climbs.length), ...over });
const day = (walls: DayWall[], over: Partial<SetterDay> = {}): SetterDay => ({
  date: '2026-12-10', rev: '0', me: 'me', targets: TARGETS, maxGrade: 10, walls, colors: COLOURS, clashes: [], staff: [], names: {}, warnings: [], ...over,
});
const noRope = () => false;
const sum = (r: Record<number, number>) => Object.values(r).reduce((a, n) => a + n, 0);

describe('todayWalls', () => {
  it('keeps boulder walls with a pending set, and drops published, empty and rope walls', () => {
    const d = day([
      pending('a', slots('a', 4)),
      wall('b', { set: { id: 's', status: 'current', climbs: slots('b', 4) } }),
      wall('c'),
      pending('r', slots('r', 4)),
    ]);
    expect(todayWalls(d, (id) => id === 'r').map((w) => w.id)).toEqual(['a']);
  });
});

describe('whiteboard', () => {
  it('counts the curve\'s planned grades with nothing taken', () => {
    const d = day([pending('a', slots('a', 8)), pending('b', slots('b', 8))]);
    const wb = whiteboard(d, noRope);
    expect(sum(wb.left)).toBe(16);
    expect(wb.stillNeeded).toBe(16);
    expect(wb.over).toEqual({});
    expect(wb.overPlan).toBe(0);
  });

  it('lowers left when a planned slot is painted, and shows over once that grade is already met', () => {
    const base = whiteboard(day([pending('a', slots('a', 8))]), noRope);
    const planned = Number(Object.keys(base.left)[0]);
    const other = Object.keys(base.left).map(Number).find((g) => g !== planned)!;
    const paint = (grade: number, n: number) => {
      const cs = slots('a', 8).map((c, i) => (i < n ? { ...c, grade, colorId: 'red', stretch: 0, pos: i } : c));
      return whiteboard(day([pending('a', cs)]), noRope);
    };
    const one = paint(planned, 1);
    expect(one.left[planned] ?? 0).toBe(base.left[planned]! - 1);
    expect(one.stillNeeded).toBe(base.stillNeeded - 1);

    const extra = paint(other, base.left[other]! + 1);
    expect(extra.left[other]).toBeUndefined();
    expect(extra.over[other]).toBe(1);
    expect(extra.overPlan).toBe(1);
  });

  it('ignores climbs that are not taken, or have no grade', () => {
    const base = whiteboard(day([pending('a', slots('a', 8))]), noRope);
    const cs = slots('a', 8).map((c, i) => (i === 0 ? { ...c, grade: 3, stretch: null } : i === 1 ? { ...c, grade: null, stretch: 0, pos: 0 } : c));
    expect(whiteboard(day([pending('a', cs)]), noRope)).toEqual(base);
  });

  it('leaves stripped climbs out of the size', () => {
    const cs = [...slots('a', 8), climb('x', 3, { wallId: 'a', stripped: true })];
    expect(whiteboard(day([pending('a', cs)]), noRope).stillNeeded).toBe(8);
  });

  it('drops a published wall from today', () => {
    const d = day([pending('a', slots('a', 8)), wall('b', { set: { id: 's', status: 'current', climbs: slots('b', 8) } })]);
    expect(whiteboard(d, noRope).stillNeeded).toBe(8);
  });

  it('never counts a rope wall', () => {
    const d = day([pending('a', slots('a', 8)), pending('r', slots('r', 8))]);
    expect(whiteboard(d, (id) => id === 'r').stillNeeded).toBe(8);
  });

  it('gives all zeros without a curve', () => {
    const d = day([pending('a', slots('a', 8))], { targets: null });
    expect(whiteboard(d, noRope)).toEqual({ left: {}, over: {}, stillNeeded: 0, overPlan: 0 });
    expect(whiteboard(day([pending('a', slots('a', 8))], { targets: { '3': 0 } }), noRope)).toEqual({ left: {}, over: {}, stillNeeded: 0, overPlan: 0 });
  });
});

describe('suggestToday', () => {
  const d = day([
    wall('new', { live: liveOf('new', 6), ageDays: 10 }),
    wall('old', { live: liveOf('old', 6), ageDays: 60 }),
    wall('mid', { live: liveOf('mid', 6), ageDays: 30 }),
    wall('unknown', { live: liveOf('unknown', 6), ageDays: null }),
    wall('empty', { live: [], ageDays: 99 }),
    wall('rope', { live: liveOf('rope', 6), ageDays: 99 }),
  ]);
  const isRope = (id: string) => id === 'rope';
  it('takes the oldest walls until they hold at least 4 per setter', () => {
    expect(suggestToday(d, 2, isRope)).toEqual(['old', 'mid']);
    expect(suggestToday(d, 4, isRope)).toEqual(['old', 'mid', 'new']);
  });
  it('puts walls with no age last, and never picks ropes or empty walls', () => {
    expect(suggestToday(d, 100, isRope)).toEqual(['old', 'mid', 'new', 'unknown']);
  });
});

describe('readyToPublish', () => {
  const done = (id: string, over: Partial<SetterClimb> = {}) => climb(id, 3, { stretch: 0, pos: 0, colorId: 'red', status: SETTER_STATUS.COMPLETE, ...over });
  it('is true when every climb is placed, graded, coloured and finished', () => {
    expect(readyToPublish(pending('a', [done('1'), done('2', { pos: 1 })]))).toBe(true);
  });
  it('is false with one unfinished, unplaced, ungraded or uncoloured climb', () => {
    for (const bad of [{ status: SETTER_STATUS.NOT_SET }, { stretch: null }, { grade: null }, { colorId: null }])
      expect(readyToPublish(pending('a', [done('1'), done('2', bad)]))).toBe(false);
  });
  it('ignores stripped climbs, and needs a pending set with at least one climb', () => {
    expect(readyToPublish(pending('a', [done('1'), done('2', { stripped: true, status: 1, stretch: null })]))).toBe(true);
    expect(readyToPublish(pending('a', []))).toBe(false);
    expect(readyToPublish(pending('a', [done('1', { stripped: true })]))).toBe(false);
    expect(readyToPublish(wall('a', { set: { id: 's', status: 'current', climbs: [done('1')] } }))).toBe(false);
    expect(readyToPublish(wall('a'))).toBe(false);
  });
});

describe('wallState', () => {
  it('counts open stretches and finished climbs, and whether the stretch is mine', () => {
    const cs = [...slots('a', 6)].map((c, i) => (i < 2 ? { ...c, status: SETTER_STATUS.COMPLETE } : c));
    const w = pending('a', cs, { stretches: [{ n: 0, staffId: 'me' }, { n: 1, staffId: null }] });
    expect(wallState(w, 'me')).toEqual({ open: 1, mine: true, finished: 2, total: 6, ready: false });
    expect(wallState(w, 'you')).toMatchObject({ open: 1, mine: false });
  });
  it('counts a stretch nobody listed as open', () => {
    const w = pending('a', slots('a', 6));
    expect(wallState(w, 'me')).toEqual({ open: 2, mine: false, finished: 0, total: 6, ready: false });
  });
});
