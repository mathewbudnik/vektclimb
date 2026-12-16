import { describe, expect, it } from 'vitest';
import type { SetterClimb, SetterColor, SetterDay } from '@vekt/shared';
import { boardHex, finishedIn, initialsOf, sectionsOf, slotFor, spotsOf, toGiveBack, trayColors } from './mapSpots';

type DayWall = SetterDay['walls'][number];
const LINE: [number, number][] = [[0, 0], [160, 0]];

const climb = (id: string, colorId: string | null, grade: number | null, over: Partial<SetterClimb> = {}): SetterClimb => ({
  id, setId: 's', wallId: 'a', colorId, grade, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});
const held = (id: string, colorId: string, by: string, stretch: number, pos: number, over: Partial<SetterClimb> = {}) => climb(id, colorId, 3, { claimedBy: by, stretch, pos, ...over });
const pool = (n: number) => Array.from({ length: n }, (_, i) => climb(`p${i}`, 'g', i));
const wall = (climbs: SetterClimb[], stretches: DayWall['stretches'], over: Partial<DayWall> = {}): DayWall => ({
  id: 'a', name: 'Zone 7', structure: 'Zones', wallOrder: 1, stretchSize: 4, targets: null, stretches, set: { id: 's', status: 'pending', climbs }, otherPending: null,
  live: [], ageDays: null, rotationWeeks: 6, ...over,
});
const colour = (id: string, name: string, family: SetterColor['family'], sort = 0): SetterColor => ({ id, name, hex: '#123456', hex2: null, gradeStart: null, gradeEnd: null, sort, family });

describe('initialsOf', () => {
  it('takes first and last name, and two letters of a one-word name', () => {
    expect(initialsOf('Juliana Reyes')).toBe('JR');
    expect(initialsOf('mary van der berg')).toBe('MB');
    expect(initialsOf('Juliana')).toBe('Ju');
    expect(initialsOf('  ')).toBe('?');
  });
});

describe('spotsOf', () => {
  it('lays one spot per slot along the line in wall order, a partial last stretch included', () => {
    const w = wall(pool(6), [{ n: 0, staffId: 'me' }, { n: 1, staffId: null }]);
    const s = spotsOf(w, LINE);
    expect(s.map((x) => [x.stretch, x.pos])).toEqual([[0, 0], [0, 1], [0, 2], [0, 3], [1, 0], [1, 1]]);
    expect(s[0]!.holder).toBe('me');
    expect(s[4]!.holder).toBeNull();
    expect(s.every((x) => x.climb === null)).toBe(true); // pool slots are not placed: no grade shows
    // evenly spaced: 2 stretches of 4 places over 160 units
    expect(s.map((x) => x.at[0])).toEqual([10, 30, 50, 70, 90, 110]);
  });
  it('puts a placed climb in its own place and keeps one placed past the plan', () => {
    const w = wall([...pool(3), held('m', 'r', 'me', 0, 2), held('late', 'b', 'jo', 2, 0)], [{ n: 0, staffId: 'me' }, { n: 1, staffId: null }, { n: 2, staffId: 'jo' }]);
    const s = spotsOf(w, LINE);
    expect(s.find((x) => x.climb?.id === 'm')).toMatchObject({ stretch: 0, pos: 2 });
    expect(s.find((x) => x.climb?.id === 'late')).toMatchObject({ stretch: 2, pos: 0, holder: 'jo' });
  });
  it('leaves stripped climbs out and has nothing without a set', () => {
    expect(spotsOf(wall([climb('x', 'r', 1, { stripped: true })], []), LINE)).toEqual([]);
    expect(spotsOf(wall([], [], { set: null }), LINE)).toEqual([]);
  });
});

describe('colours', () => {
  it('draws yellow as lemon and orange as deep orange, others as the gym has them', () => {
    expect(boardHex({ name: 'Yellow', hex: '#F2D13A' })).toBe('#F7E23B');
    expect(boardHex({ name: 'Orange', hex: '#FD9827' })).toBe('#F2620F');
    expect(boardHex({ name: 'Blue', hex: '#3B7CF0' })).toBe('#3B7CF0');
  });
  it('orders the tray warm, then cool, then the neutrals', () => {
    const t = trayColors([colour('w', 'White', 'neutral', 9), colour('b', 'Blue', 'cool', 3), colour('r', 'Red', 'warm', 4), colour('k', 'Black', 'neutral', 7), colour('y', 'Yellow', 'warm', 0)]);
    expect(t.warm.map((c) => c.name)).toEqual(['Yellow', 'Red']);
    expect(t.rest.map((c) => c.name)).toEqual(['Blue', 'Black', 'White']);
  });
});

describe('sectionsOf', () => {
  it('gives one section per stretch, in wall order, with its holder and its first and last spot', () => {
    const w = wall([...pool(7), held('m', 'r', 'me', 0, 1)], [{ n: 0, staffId: 'me' }, { n: 1, staffId: null }]);
    const secs = sectionsOf(w, spotsOf(w, LINE));
    expect(secs.map((s) => [s.n, s.holder, [s.from.stretch, s.from.pos], [s.to.stretch, s.to.pos]])).toEqual([
      [0, 'me', [0, 0], [0, 3]],
      [1, null, [1, 0], [1, 3]],
    ]);
  });
  it('leaves out a stretch with no spot in it', () => {
    const w = wall(pool(4), [{ n: 0, staffId: 'jo' }, { n: 1, staffId: 'me' }]);
    expect(sectionsOf(w, spotsOf(w, LINE)).map((s) => [s.n, s.holder])).toEqual([[0, 'jo']]);
  });
});

describe('slotFor', () => {
  it('takes the pool slot planned at the painted grade', () => {
    const w = wall([climb('a', 'g', 2), climb('b', 'g', 5), climb('c', 'g', 5), held('m', 'r', 'me', 0, 0, { grade: 5 })], [{ n: 0, staffId: 'me' }]);
    expect(slotFor(w, 5)?.id).toBe('b');
  });
  it('falls back to the easiest slot left, and to nothing when the pool is empty', () => {
    const w = wall([climb('a', 'g', 4), climb('b', 'g', 1)], []);
    expect(slotFor(w, 9)?.id).toBe('b');
    expect(slotFor(w, null)?.id).toBe('b');
    expect(slotFor(wall([held('m', 'r', 'me', 0, 0)], []), 3)).toBeUndefined();
  });
});

describe('giving a section back', () => {
  const me = (stretches: DayWall['stretches'], climbs: SetterClimb[], over: Partial<DayWall> = {}) => wall(climbs, stretches, over);
  it('knows a stretch with a finished boulder in it', () => {
    const w = me([{ n: 0, staffId: 'me' }, { n: 1, staffId: 'me' }], [held('a', 'r', 'me', 0, 0, { status: 5 }), held('b', 'r', 'me', 1, 0)]);
    expect(finishedIn(w, 0)).toBe(true);
    expect(finishedIn(w, 1)).toBe(false);
  });
  it('gives back every other section you hold today that has nothing finished, on any wall', () => {
    const a = me([{ n: 0, staffId: 'me' }, { n: 1, staffId: 'me' }, { n: 2, staffId: 'jo' }], [held('x', 'r', 'me', 1, 0, { status: 5 }), ...pool(8)]);
    const b = me([{ n: 0, staffId: 'me' }], pool(4), { id: 'b', set: { id: 'sb', status: 'pending', climbs: pool(4) } });
    const done = me([{ n: 0, staffId: 'me' }], pool(4), { id: 'c', set: { id: 'sc', status: 'current', climbs: pool(4) } });
    const day = { walls: [a, b, done] } as unknown as SetterDay;
    expect(toGiveBack(day, 'me', { wallId: 'b', n: 0 })).toEqual([{ setId: 's', n: 0 }]);
    expect(toGiveBack(day, 'me', { wallId: 'a', n: 2 })).toEqual([{ setId: 's', n: 0 }, { setId: 'sb', n: 0 }]);
  });
});
