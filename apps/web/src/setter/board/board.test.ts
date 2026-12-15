import { describe, expect, it } from 'vitest';
import type { SetterClimb, SetterColor, SetterDay, Warning } from '@vekt/shared';
import { canTakeStretch, settersOn, dottedSlots, firstOpenPlace, groupWarnings, handsOf, isNote, placed, poolOf, pickStretch, poolOrder, reasonLine, slotsOf, styleWarnings, warningCount, wouldWarn } from './board';

type DayWall = SetterDay['walls'][number];

const colour = (id: string, name: string, family: SetterColor['family']): SetterColor => ({ id, name, hex: '#000000', hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family });
const climb = (id: string, colorId: string, grade: number | null, over: Partial<SetterClimb> = {}): SetterClimb => ({
  id, setId: 's', wallId: 'a', colorId, grade, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});
const held = (id: string, colorId: string, grade: number | null, by: string, stretch: number, pos: number, over: Partial<SetterClimb> = {}) =>
  climb(id, colorId, grade, { claimedBy: by, stretch, pos, setterIds: [by], ...over });

const wall = (over: Partial<DayWall> & Pick<DayWall, 'id'>): DayWall => ({
  name: `Comp Wall ${over.id}`, structure: 'Comp Wall', wallOrder: 1, stretchSize: 4, targets: null, stretches: [], set: null, otherPending: null, live: [], ageDays: null, rotationWeeks: 8, ...over,
});
const pending = (climbs: SetterClimb[]): DayWall['set'] => ({ id: 's', status: 'pending', climbs });
const day = (walls: DayWall[], over: Partial<SetterDay> = {}): SetterDay => ({
  date: '2026-12-10', rev: '0', me: 'me', targets: null, maxGrade: 10, walls,
  colors: [colour('r', 'Red', 'warm'), colour('g', 'Green', 'cool'), colour('k', 'Black', 'neutral')],
  clashes: [['r', 'g']],
  staff: [
    { id: 'z', email: 'z@x.test', name: 'Zach', role: 'setter', joined: true },
    { id: 'me', email: 'm@x.test', name: 'Mat', role: 'setter', joined: true },
    { id: 'j', email: 'j@x.test', name: 'Jared', role: 'setter', joined: true },
  ],
  names: { z: 'Zach', me: 'Mat', j: 'Jared' },
  warnings: [],
  ...over,
});

describe('settersOn', () => {
  it('names who holds each stretch, left to right, once each, with you as You', () => {
    const w = wall({ id: 'a', stretches: [{ n: 1, staffId: 'z' }, { n: 0, staffId: 'me' }, { n: 2, staffId: 'z' }] });
    expect(settersOn(w, 'me', { z: 'Juliana Reyes', me: 'Mat' })).toBe('You, Juliana');
  });
  it('says Open when nobody holds a stretch yet, and folds a crowd into +N', () => {
    expect(settersOn(wall({ id: 'a', stretches: [{ n: 0, staffId: null }] }), 'me', {})).toBe('Open');
    const crowd = wall({ id: 'b', stretches: ['a', 'b', 'c', 'd'].map((id, n) => ({ n, staffId: id })) });
    expect(settersOn(crowd, 'me', { a: 'Ann', b: 'Bo', c: 'Cy', d: 'Di' })).toBe('Ann, Bo +2');
  });
});

describe('poolOf', () => {
  it('lists unclaimed, unstripped slots by grade, no grade last', () => {
    const w = wall({ id: 'a', set: pending([climb('c', 'r', null), climb('b', 'g', 5), climb('a', 'r', 2), climb('x', 'k', 1, { stripped: true }), held('h', 'r', 4, 'z', 0, 0)]) });
    expect(poolOf(w).map((c) => c.id)).toEqual(['a', 'b', 'c']);
  });
  it('is empty for a wall with no set', () => expect(poolOf(wall({ id: 'a' }))).toEqual([]));
});

describe('placed', () => {
  const w = wall({ id: 'a', set: pending([held('p0', 'r', 4, 'z', 0, 0), held('p2', 'g', 6, 'z', 0, 2), held('q1', 'k', 3, 'me', 1, 1), climb('pool', 'r', 1)]) });
  it('is as long as the stretch, with a climb in each filled place', () => {
    const row = placed(w, 0);
    expect(row).toHaveLength(4);
    expect(row.map((c) => c?.id ?? null)).toEqual(['p0', null, 'p2', null]);
  });
  it('leaves another stretch out', () => expect(placed(w, 1).map((c) => c?.id ?? null)).toEqual([null, 'q1', null, null]));
  it('is all empty for a stretch nobody has placed in', () => expect(placed(w, 5)).toEqual([null, null, null, null]));
});

describe('slotsOf', () => {
  it('maps climbs to check slots the way the worker does, and live climbs of a wall with no set', () => {
    const d = day([
      wall({ id: 'a', set: pending([held('p', 'r', 4, 'z', 0, 3, { tags: ['holds-crimp'] }), climb('q', 'g', null), climb('s', 'k', 2, { stripped: true })]) }),
      wall({ id: 'b', live: [{ id: 'l', colorId: 'k', grade: 7 }] }),
    ]);
    const slots = slotsOf(d);
    expect(slots.map((s) => s.id)).toEqual(['p', 'q', 'l']);
    expect(slots[0]).toMatchObject({ wallId: 'a', wallName: 'Comp Wall a', structure: 'Comp Wall', wallOrder: 1, colorId: 'r', grade: 4, tags: ['holds-crimp'], staffId: 'z', stretch: 0, pos: 3, live: false });
    expect(slots[1]).toMatchObject({ staffId: null, stretch: null, pos: null, grade: null });
    expect(slots[2]).toMatchObject({ live: true, staffId: null, stretch: null, tags: [] });
  });
});

describe('handsOf', () => {
  const w = wall({
    id: 'a',
    stretches: [{ n: 0, staffId: 'z' }, { n: 1, staffId: 'me' }, { n: 2, staffId: null }],
    set: pending([
      held('z0', 'r', 2, 'z', 0, 0), held('z1', 'g', 4, 'z', 0, 1), held('z2', 'k', 6, 'z', 0, 2), held('z3', 'r', 8, 'z', 0, 3),
      held('m0', 'g', 3, 'me', 1, 0), held('m1', 'k', null, 'me', 1, 1),
      climb('free', 'r', 5),
    ]),
  });
  const hands = handsOf(day([w]));
  it('lists every setter with their stretches and the grades placed, left to right', () => {
    expect(hands.map((h) => h.name)).toEqual(['Zach', 'Mat', 'Jared']);
    expect(hands[0]!.stretches).toMatchObject([{ wallName: 'Comp Wall a', n: 0, grades: [2, 4, 6, 8], full: true, warned: false }]);
    expect(hands[1]!.stretches).toMatchObject([{ wallName: 'Comp Wall a', n: 1, grades: [3, null], full: false, warned: false }]);
    expect(hands[2]!.stretches).toEqual([]);
  });
  it('marks a hand warned when a hand warning names one of its slots', () => {
    const warned = handsOf(day([w], { warnings: [{ kind: 'hand-repeat', slotIds: ['m0', 'm1'], staffIds: ['me'], text: 'x' }, { kind: 'duplicate', slotIds: ['z0'], staffIds: ['z'], text: 'y' }] }));
    expect(warned[0]!.stretches[0]!.warned).toBe(false);
    expect(warned[1]!.stretches[0]!.warned).toBe(true);
  });
  it('skips a wall that is already live', () => {
    const live = wall({ id: 'b', stretches: [{ n: 0, staffId: 'z' }], set: { id: 's2', status: 'current', climbs: [] } });
    expect(handsOf(day([live]))[0]!.stretches).toEqual([]);
  });
});

describe('wouldWarn', () => {
  it('placing green V3 beside a neighbour’s red V4 with a clash pair gives one clash-neighbour', () => {
    const d = day([
      wall({ id: 'a', stretches: [{ n: 0, staffId: 'z' }, { n: 1, staffId: 'me' }], set: pending([held('red4', 'r', 4, 'z', 0, 3), climb('green3', 'g', 3)]) }),
    ]);
    const got = wouldWarn(d, 'green3', 1, 0);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ kind: 'clash-neighbour', slotIds: ['red4', 'green3'] });
  });
  it('placing into an empty board gives none', () => {
    const d = day([wall({ id: 'a', stretches: [{ n: 0, staffId: 'me' }], set: pending([climb('green3', 'g', 3)]) })]);
    expect(wouldWarn(d, 'green3', 0, 0)).toEqual([]);
  });
  it('does not report a warning the board already has', () => {
    const d = day([
      wall({ id: 'a', stretches: [{ n: 0, staffId: 'z' }, { n: 1, staffId: 'me' }], set: pending([held('red4', 'r', 4, 'z', 0, 3), held('green3', 'g', 3, 'z', 1, 0), climb('black1', 'k', 1)]) }),
    ]);
    expect(wouldWarn(d, 'black1', 1, 2)).toEqual([]);
  });
  it('when I hold two stretches, a pick in the second is checked against my own first stretch, and the text says "Your"', () => {
    const d = day([
      wall({ id: 'a', stretches: [{ n: 0, staffId: 'me' }, { n: 1, staffId: 'me' }], set: pending([held('red4', 'r', 4, 'me', 0, 3), climb('green3', 'g', 3)]) }),
    ]);
    const got = wouldWarn(d, 'green3', 1, 0);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ kind: 'clash-neighbour', staffIds: ['me'], text: 'Your red V4 is next to your green V3: hard to tell apart' });
  });
  it('placed with a style, says when it makes a third V5 sharing that style; the same pick without a style or with another style does not', () => {
    const d = day([
      wall({
        id: 'a',
        stretches: [{ n: 0, staffId: 'z' }, { n: 1, staffId: 'me' }],
        set: pending([held('c1', 'r', 5, 'z', 0, 0, { tags: ['holds-crimp'] }), held('c2', 'g', 5, 'z', 0, 2, { tags: ['holds-crimp'] }), climb('k5', 'k', 5)]),
      }),
    ]);
    const crimp = wouldWarn(d, 'k5', 1, 0, 'holds-crimp').filter((x) => x.kind === 'style-cluster');
    expect(crimp).toHaveLength(1);
    expect(crimp[0]!.slotIds.sort()).toEqual(['c1', 'c2', 'k5']);
    expect(wouldWarn(d, 'k5', 1, 0).filter((x) => x.kind === 'style-cluster')).toEqual([]);
    expect(styleWarnings(d, 'k5', 1, 0, ['holds-crimp', 'holds-sloper'])).toEqual({ 'holds-crimp': 'Three V5s are all crimp (Comp Wall a)' });
  });
  it('is empty for an unknown or already placed climb', () => {
    const d = day([wall({ id: 'a', stretches: [{ n: 0, staffId: 'me' }], set: pending([held('p', 'g', 3, 'me', 0, 0)]) })]);
    expect(wouldWarn(d, 'nope', 0, 1)).toEqual([]);
    expect(wouldWarn(d, 'p', 0, 1)).toEqual([]);
  });
});

describe('picking by distance (round 4)', () => {
  // Zach holds a red V5 in the first place; the pool has another red V5 and I hold stretches 1 and 4 (places 4 and 16 on)
  const d = day([
    wall({
      id: 'a',
      stretches: [{ n: 0, staffId: 'z' }, { n: 1, staffId: 'me' }, { n: 4, staffId: 'me' }],
      set: pending([held('zred5', 'r', 5, 'z', 0, 0), climb('red5', 'r', 5), climb('green5', 'g', 5), climb('black2', 'k', 2), climb('green7', 'g', 7)]),
    }),
  ]);
  it('a pick near the same colour and grade says so, though the plan already had the pair', () => {
    expect(wouldWarn(d, 'red5', 1, 2).map((x) => [x.kind, x.text])).toEqual([['duplicate', 'Two red V5s on Comp Wall a']]);
  });
  it('the same pick 15 or more places away raises nothing', () => {
    expect(wouldWarn(d, 'red5', 4, 0)).toEqual([]);
  });
  it('a twin still in the pool has no place yet, so it does not stop a pick from fitting', () => {
    const twins = day([wall({ id: 'a', stretches: [{ n: 0, staffId: 'me' }], set: pending([climb('red5a', 'r', 5), climb('red5b', 'r', 5), climb('black2', 'k', 2)]) })]);
    expect(wouldWarn(twins, 'red5a', 0, 0)).toEqual([]);
    expect(poolOrder(twins, twins.walls[0]!, 0, 0)).toEqual(['red5a', 'red5b', 'black2']); // taking the black V2 would leave only V5s
  });
  it('a pick beside the same grade is a note, worded from the picker\'s side', () => {
    const d2 = day([wall({ id: 'a', stretches: [{ n: 0, staffId: 'z' }, { n: 1, staffId: 'me' }], set: pending([held('zred5', 'r', 5, 'z', 0, 3), climb('black5', 'k', 5)]) })]);
    const got = wouldWarn(d2, 'black5', 1, 0);
    expect(got.map((x) => x.kind)).toEqual(['grade-neighbour']);
    expect(reasonLine(d2, got[0]!, 'black5')).toBe('Next to Zach’s V5');
    expect(reasonLine(d2, { kind: 'hand-repeat', slotIds: ['black5'], staffIds: [], text: 'as written' }, 'black5')).toBe('as written');
  });
  it('orders the pool for a place: what fits first, then notes, then warnings, each easiest first', () => {
    // place 4 is next to Zach's red V5 in place 3
    const d3 = day([
      wall({
        id: 'a',
        stretches: [{ n: 0, staffId: 'z' }, { n: 1, staffId: 'me' }],
        set: pending([held('zred5', 'r', 5, 'z', 0, 3), climb('green1', 'g', 1), climb('black5', 'k', 5), climb('black2', 'k', 2), climb('black7', 'k', 7)]),
      }),
    ]);
    expect(poolOrder(d3, d3.walls[0]!, 1, 0)).toEqual(['black2', 'black7', 'black5', 'green1']);
  });
});

describe('handsOf dots (round 4)', () => {
  it('carries each climb\'s colour for its dot, and whether a note names the stretch', () => {
    const w = wall({ id: 'a', stretches: [{ n: 0, staffId: 'me' }], set: pending([held('m0', 'r', 2, 'me', 0, 0), held('m1', 'zz', null, 'me', 0, 1)]) });
    const mine = (warnings: Warning[]) => handsOf(day([w], { warnings })).find((h) => h.staffId === 'me')!.stretches[0]!;
    expect(mine([]).dots.map((x) => [x.grade, x.color?.name])).toEqual([[2, 'Red'], [null, undefined]]);
    expect(mine([]).noted).toBe(false);
    expect(mine([{ kind: 'grade-neighbour', slotIds: ['m0', 'x'], staffIds: [], text: 't' }])).toMatchObject({ noted: true, warned: false });
  });
});

describe('groupWarnings', () => {
  const w = (kind: Warning['kind'], ...slotIds: string[]): Warning => ({ kind, slotIds, staffIds: [], text: kind });
  const all = [w('duplicate', 'a', 'b'), w('clash-neighbour', 'c', 'd'), w('style-cluster', 'e'), w('hand-repeat', 'f'), w('same-colour-neighbour', 'g', 'h'), w('family-neighbour', 'i', 'j'), w('hand-bunched', 'k'), w('bad-remainder', 'l')];
  it('splits the kinds into next to each other, hands and across the set, keeping order', () => {
    const g = groupWarnings(all);
    expect(g.next.map((x) => x.kind)).toEqual(['clash-neighbour', 'same-colour-neighbour', 'family-neighbour']);
    expect(g.hands.map((x) => x.kind)).toEqual(['hand-repeat', 'hand-bunched']);
    expect(g.across.map((x) => x.kind)).toEqual(['duplicate', 'style-cluster', 'bad-remainder']);
  });
  it('files the round 4 notes: same grade next door under next to each other, a far duplicate across the set', () => {
    const g = groupWarnings([w('grade-neighbour', 'a', 'b'), w('duplicate-far', 'c', 'd')]);
    expect(g.next.map((x) => x.kind)).toEqual(['grade-neighbour']);
    expect(g.across.map((x) => x.kind)).toEqual(['duplicate-far']);
  });
  it('leaves the mild kinds out of the count', () => {
    expect(warningCount(groupWarnings([w('grade-neighbour', 'a', 'b'), w('duplicate-far', 'c', 'd'), w('style-cluster', 'e')]))).toBe('');
    expect(warningCount(groupWarnings([...all, w('grade-neighbour', 'm', 'n'), w('duplicate-far', 'o', 'p')]))).toBe('5 warnings · 2 across the set');
    expect([isNote(w('grade-neighbour')), isNote(w('duplicate'))]).toEqual([true, false]);
  });
  it('marks the chips of a same-grade neighbour', () => {
    expect([...dottedSlots(groupWarnings([w('grade-neighbour', 'a', 'b'), w('duplicate-far', 'c', 'd')]))].sort()).toEqual(['a', 'b']);
  });
  it('counts only the first two groups, then the rest "across the set"', () => {
    expect(warningCount(groupWarnings(all))).toBe('5 warnings · 2 across the set');
    expect(warningCount(groupWarnings([w('duplicate', 'a')]))).toBe('1 across the set');
    expect(warningCount(groupWarnings([w('hand-repeat', 'a')]))).toBe('1 warning');
    expect(warningCount(groupWarnings([]))).toBe('');
  });
  it('dots only slots of neighbour and hand warnings', () => {
    expect([...dottedSlots(groupWarnings(all))].sort()).toEqual(['c', 'd', 'f', 'g', 'h', 'i', 'j', 'k']);
  });
});

describe('firstOpenPlace', () => {
  it('is the first empty place in the lowest stretch I hold on the wall', () => {
    const w = wall({
      id: 'a',
      stretches: [{ n: 0, staffId: 'z' }, { n: 1, staffId: 'me' }, { n: 2, staffId: 'me' }],
      set: pending([held('a0', 'r', 3, 'me', 1, 0), held('a1', 'g', 4, 'me', 1, 1), climb('pool', 'k', 2)]),
    });
    expect(firstOpenPlace(w, 'me')).toEqual({ stretch: 1, pos: 2 });
  });
  it('skips my full stretch for the next one', () => {
    const full = [0, 1, 2, 3].map((p) => held(`f${p}`, 'r', p, 'me', 0, p));
    const w = wall({ id: 'a', stretches: [{ n: 0, staffId: 'me' }, { n: 1, staffId: 'me' }], set: pending(full) });
    expect(firstOpenPlace(w, 'me')).toEqual({ stretch: 1, pos: 0 });
  });
  it('is null when I hold no stretch here, or only full ones', () => {
    expect(firstOpenPlace(wall({ id: 'a', stretches: [{ n: 0, staffId: 'z' }], set: pending([]) }), 'me')).toBeNull();
    const full = [0, 1, 2, 3].map((p) => held(`f${p}`, 'r', p, 'me', 0, p));
    expect(firstOpenPlace(wall({ id: 'a', stretches: [{ n: 0, staffId: 'me' }], set: pending(full) }), 'me')).toBeNull();
  });
});

describe('pickStretch', () => {
  // 8 colours: 4 warm, 4 cool, one per grade V1..V8, warm and cool alternating by grade parity of pairs
  const palette = [
    colour('w1', 'Red', 'warm'), colour('w2', 'Orange', 'warm'), colour('w3', 'Pink', 'warm'), colour('w4', 'Yellow', 'warm'),
    colour('c1', 'Green', 'cool'), colour('c2', 'Blue', 'cool'), colour('c3', 'Teal', 'cool'), colour('c4', 'Purple', 'cool'),
  ];
  const familyOf = (d: SetterDay, id: string) => d.colors.find((c) => c.id === id)!.family;

  it('takes a stretch of different grades and colours with no warm pair side by side', () => {
    // the low and high ends are all warm: the pick still has to be arrangeable
    const climbs = [
      climb('v1', 'w1', 1), climb('v2', 'w2', 2), climb('v3', 'w3', 3), climb('v4', 'w4', 4),
      climb('v5', 'c1', 5), climb('v6', 'c2', 6), climb('v7', 'c3', 7), climb('v8', 'c4', 8),
    ];
    const w = wall({ id: 'a', stretchSize: 4, stretches: [{ n: 0, staffId: null }], set: pending(climbs) });
    const d = day([w], { colors: palette, clashes: [] });
    const ids = pickStretch(d, w, 0);
    const got = ids.map((id) => climbs.find((c) => c.id === id)!);
    expect(got).toHaveLength(4);
    expect(new Set(got.map((c) => c.grade)).size).toBe(4);
    expect(new Set(got.map((c) => c.colorId)).size).toBe(4);
    const fams = got.map((c) => familyOf(d, c.colorId!));
    for (let i = 1; i < fams.length; i++) expect(fams[i] === 'warm' && fams[i - 1] === 'warm').toBe(false);
  });
  it('spreads from both ends of the pool', () => {
    // 12 grades, so what is left in the pool stays wide
    const pal = palette.map((c) => c.id);
    const climbs = Array.from({ length: 12 }, (_, i) => climb(`v${i + 1}`, i % 2 === 0 ? pal[(i / 2) % 4]! : pal[4 + ((i - 1) / 2) % 4]!, i + 1));
    const w = wall({ id: 'a', stretchSize: 4, stretches: [{ n: 0, staffId: null }], set: pending(climbs) });
    const ids = pickStretch(day([w], { colors: palette, clashes: [] }), w, 0);
    expect(new Set(ids)).toEqual(new Set(['v1', 'v12', 'v2', 'v11']));
  });
  it('takes what there is when the pool is short', () => {
    const w = wall({ id: 'a', stretchSize: 4, stretches: [{ n: 0, staffId: null }], set: pending([climb('a1', 'w1', 2), climb('a2', 'c1', 5), climb('a3', 'c2', 7)]) });
    expect(pickStretch(day([w], { colors: palette, clashes: [] }), w, 0)).toHaveLength(3);
  });
  it('is empty for an empty pool', () => {
    const w = wall({ id: 'a', stretches: [{ n: 0, staffId: null }], set: pending([]) });
    expect(pickStretch(day([w], { colors: palette, clashes: [] }), w, 0)).toEqual([]);
  });
  it('never takes two of one grade while another grade is left', () => {
    const climbs = [climb('a', 'w1', 3), climb('b', 'c1', 3), climb('c', 'w2', 4), climb('d', 'c2', 5), climb('e', 'c3', 6)];
    const w = wall({ id: 'a', stretchSize: 4, stretches: [{ n: 0, staffId: null }], set: pending(climbs) });
    const ids = pickStretch(day([w], { colors: palette, clashes: [] }), w, 0);
    expect(ids).toHaveLength(4);
    expect(new Set(ids.map((id) => climbs.find((c) => c.id === id)!.grade)).size).toBe(4);
  });
  it('uses the wall’s stretch size and takes the two ends', () => {
    const climbs = [climb('n0', 'k', 1), climb('n1', 'c1', 2), climb('n2', 'c2', 3), climb('n3', 'c3', 4), climb('n4', 'c4', 5), climb('n5', 'w1', 6)];
    const w = wall({ id: 'a', stretchSize: 2, stretches: [{ n: 0, staffId: null }], set: pending(climbs) });
    expect(new Set(pickStretch(day([w], { colors: palette.concat(colour('k', 'Black', 'neutral')), clashes: [] }), w, 0))).toEqual(new Set(['n0', 'n5']));
  });
  it('picks a clean set over a clashing one when the pool has it', () => {
    // red V1 and green V8 (a clash pair) would sit side by side in a stretch of 2: the pick swaps green for blue V7
    const climbs = [climb('r1', 'w1', 1), climb('c2', 'c2', 2), climb('c7', 'c3', 7), climb('g8', 'g', 8)];
    const w = wall({ id: 'a', stretchSize: 2, stretches: [{ n: 0, staffId: null }], set: pending(climbs) });
    const d = day([w], { colors: [...palette, colour('g', 'Green', 'cool')], clashes: [['w1', 'g']] });
    const ids = pickStretch(d, w, 0);
    expect(new Set(ids)).toEqual(new Set(['r1', 'c7']));
  });
  it('keeps a clashing slot away from the neighbouring stretch’s last place', () => {
    const climbs = [held('red4', 'w1', 4, 'z', 0, 1), climb('g1', 'g', 1), climb('b2', 'c2', 2), climb('b3', 'c3', 3)];
    const w = wall({ id: 'a', stretchSize: 2, stretches: [{ n: 0, staffId: 'z' }, { n: 1, staffId: null }], set: pending(climbs) });
    const d = day([w], { colors: [...palette, colour('g', 'Green', 'cool')], clashes: [['w1', 'g']] });
    const ids = pickStretch(d, w, 1);
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe('g1');
  });
  it('lets neutral colours sit anywhere, between or beside warm ones', () => {
    const climbs = [climb('w1', 'w1', 1), climb('w2', 'w2', 2), climb('k1', 'k', 3), climb('k2', 'k2', 4)];
    const w = wall({ id: 'a', stretchSize: 4, stretches: [{ n: 0, staffId: null }], set: pending(climbs) });
    const d = day([w], { colors: [...palette, colour('k', 'Black', 'neutral'), colour('k2', 'White', 'neutral')], clashes: [] });
    const ids = pickStretch(d, w, 0);
    expect(ids).toHaveLength(4);
    const fams = ids.map((id) => familyOf(d, climbs.find((c) => c.id === id)!.colorId!));
    for (let i = 1; i < fams.length; i++) expect(fams[i] === 'warm' && fams[i - 1] === 'warm').toBe(false);
  });
  it('skips a repeated colour when another grade has a fresh one', () => {
    const climbs = [climb('a1', 'w1', 1), climb('a2', 'w1', 2), climb('a7', 'c2', 7), climb('a8', 'c1', 8)];
    const w = wall({ id: 'a', stretchSize: 3, stretches: [{ n: 0, staffId: null }], set: pending(climbs) });
    expect(new Set(pickStretch(day([w], { colors: palette, clashes: [] }), w, 0))).toEqual(new Set(['a1', 'a8', 'a7']));
  });
});

describe('canTakeStretch', () => {
  const w = wall({ id: 'a', stretches: [{ n: 0, staffId: null }, { n: 1, staffId: 'me' }, { n: 2, staffId: 'me' }, { n: 3, staffId: 'z' }], set: pending([climb('p', 'r', 3), held('m', 'g', 4, 'me', 2, 0)]) });
  it('is offered on an open stretch and on mine with nothing in it, for a boulder wall', () => {
    expect(canTakeStretch(w, 0, 'me', 'boulder')).toBe(true);
    expect(canTakeStretch(w, 1, 'me', 'boulder')).toBe(true);
  });
  it('is not offered on my stretch with climbs, someone else’s, an empty pool, or a rope wall', () => {
    expect(canTakeStretch(w, 2, 'me', 'boulder')).toBe(false);
    expect(canTakeStretch(w, 3, 'me', 'boulder')).toBe(false);
    expect(canTakeStretch(w, 0, 'me', 'rope')).toBe(false);
    expect(canTakeStretch(wall({ id: 'b', stretches: [{ n: 0, staffId: null }], set: pending([]) }), 0, 'me', 'boulder')).toBe(false);
  });
});
