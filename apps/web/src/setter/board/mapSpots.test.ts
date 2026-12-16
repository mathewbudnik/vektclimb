import { describe, expect, it } from 'vitest';
import type { SetterClimb, SetterColor, SetterDay } from '@vekt/shared';
import { SETTER_TONES, boardHex, initialsOf, nextOpenStretch, spotsOf, swapPlan, toneOf, trayColors, warmLine, warmPairs } from './mapSpots';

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
const COLORS = [colour('r', 'Red', 'warm'), colour('o', 'Orange', 'warm'), colour('b', 'Blue', 'cool'), colour('k', 'Black', 'neutral')];
const family = (id: string | null) => COLORS.find((c) => c.id === id)?.family;
const nameOf = (id: string | null) => COLORS.find((c) => c.id === id)?.name ?? 'unpainted';

describe('initialsOf', () => {
  it('takes first and last name, and two letters of a one-word name', () => {
    expect(initialsOf('Juliana Reyes')).toBe('JR');
    expect(initialsOf('mary van der berg')).toBe('MB');
    expect(initialsOf('Juliana')).toBe('Ju');
    expect(initialsOf('  ')).toBe('?');
  });
});

describe('toneOf', () => {
  it('uses the kept number, wrapping past the palette, and a steady tone without one', () => {
    expect(toneOf({ id: 'x', mark: 0 })).toBe(SETTER_TONES[0]);
    expect(toneOf({ id: 'x', mark: SETTER_TONES.length + 2 })).toBe(SETTER_TONES[2]);
    expect(toneOf({ id: 'abc' })).toBe(toneOf({ id: 'abc', mark: null }));
    expect(SETTER_TONES).toContain(toneOf({ id: 'abc' }));
  });
  it('keeps ten tones apart from each other', () => {
    expect(new Set(SETTER_TONES).size).toBe(10);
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

describe('nextOpenStretch', () => {
  it('is the lowest stretch nobody holds, and null once every spot is taken', () => {
    expect(nextOpenStretch(wall(pool(9), [{ n: 0, staffId: 'a' }, { n: 1, staffId: null }, { n: 2, staffId: null }]))).toBe(1);
    expect(nextOpenStretch(wall(pool(9), [{ n: 0, staffId: 'a' }, { n: 1, staffId: 'b' }, { n: 2, staffId: 'c' }]))).toBeNull();
    expect(nextOpenStretch(wall(pool(5), []))).toBe(0);
  });
});

describe('warmPairs', () => {
  it('flags warm next to warm across two setters, and never black', () => {
    const w = wall([held('a', 'r', 'me', 0, 2), held('b', 'o', 'me', 0, 3), held('c', 'r', 'jo', 1, 0), held('d', 'k', 'jo', 1, 1), held('e', 'r', 'jo', 1, 2)], [{ n: 0, staffId: 'me' }, { n: 1, staffId: 'jo' }]);
    const pairs = warmPairs(spotsOf(w, LINE), family);
    expect(pairs.map(([a, b]) => [a.climb!.id, b.climb!.id])).toEqual([['a', 'b'], ['b', 'c']]);
    expect(warmLine(pairs[0]![0], pairs[0]![1], nameOf)).toBe('Orange next to red: both warm');
  });
  it('skips an empty spot between two warm ones', () => {
    const w = wall([...pool(1), held('a', 'r', 'me', 0, 0), held('b', 'o', 'me', 0, 2)], [{ n: 0, staffId: 'me' }]);
    expect(warmPairs(spotsOf(w, LINE), family)).toEqual([]);
  });
});

describe('swapPlan', () => {
  const mine = held('a', 'r', 'me', 0, 0);
  const spot = (over: Partial<Parameters<typeof swapPlan>[1]>) => ({ wallId: 'a', stretch: 0, pos: 1, climb: null, holder: 'me', at: [0, 0] as [number, number], ...over });
  it('swaps places with your boulder in the same stretch (a move), never with an empty spot', () => {
    expect(swapPlan(mine, spot({ climb: held('b', 'o', 'me', 0, 1) }), 'me')).toEqual({ kind: 'move', pos: 1 });
    expect(swapPlan(mine, spot({ pos: 3 }), 'me')).toBeNull();
  });
  it('swaps grade and colour with your boulder in another stretch or zone', () => {
    const other = held('b', 'o', 'me', 2, 0, { wallId: 'z' });
    expect(swapPlan(mine, spot({ wallId: 'z', stretch: 2, pos: 0, climb: other }), 'me')).toEqual({ kind: 'swap', with: other });
  });
  it('does nothing with someone else’s spot, your empty spot in another stretch, or itself', () => {
    expect(swapPlan(mine, spot({ holder: 'jo' }), 'me')).toBeNull();
    expect(swapPlan(mine, spot({ stretch: 1 }), 'me')).toBeNull();
    expect(swapPlan(mine, spot({ pos: 0, climb: mine }), 'me')).toBeNull();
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
