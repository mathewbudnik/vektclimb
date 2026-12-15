import { describe, expect, it } from 'vitest';
import type { SetterClimb, SetterColor, SetterDay } from '@vekt/shared';
import { countsOf, gradeColumns, lowerBlocked, planPayload, prefillOf, planSlots, spread, toDistribution, warningWalls } from './plan';

type DayWall = SetterDay['walls'][number];
const wall = (over: Partial<DayWall> & { id: string }): DayWall => ({
  name: `Comp Wall ${over.id}`,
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
const colour = (id: string, name: string): SetterColor => ({ id, name, hex: '#000', hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'neutral' });
const day = (walls: DayWall[]): SetterDay => ({
  date: '2026-12-10',
  rev: '0',
  me: 'j',
  targets: null,
  maxGrade: 10,
  walls,
  colors: [colour('o', 'Orange'), colour('g', 'Green')],
  clashes: [],
  staff: [{ id: 'j', email: 'j@x.test', name: 'Jared', role: 'setter', joined: true }],
  names: { j: 'Jared' },
  warnings: [],
});
const climb = (id: string, colorId: string, grade: number | null, over: Partial<SetterClimb> = {}): SetterClimb => ({
  id, setId: 's', wallId: 'a', colorId, grade, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});

describe('planSlots', () => {
  const d = day([
    wall({ id: 'a', live: [{ id: 'la', colorId: 'o', grade: 5 }] }),
    wall({ id: 'b', name: 'Comp Wall 15', live: [{ id: 'lb', colorId: 'g', grade: 3 }] }),
  ]);

  it('gives one pseudo-slot per planned count, carrying the wall facts', () => {
    const slots = planSlots(d, { a: [{ colorId: 'o', counts: { '5': 2, none: 1 } }] }).filter((s) => !s.live);
    expect(slots.map((s) => s.id).sort()).toEqual(['plan:a:o:5:0', 'plan:a:o:5:1', 'plan:a:o:none:0']);
    expect(slots[0]).toMatchObject({ wallId: 'a', wallName: 'Comp Wall a', structure: 'Comp Wall', wallOrder: 1, colorId: 'o', stretch: null, pos: null, staffId: null, live: false });
    expect(slots.find((s) => s.id === 'plan:a:o:none:0')!.grade).toBeNull();
  });

  it('keeps the live climbs of a wall that is not in the plan, and drops those of a planned wall', () => {
    const slots = planSlots(d, { a: [{ colorId: 'o', counts: { '5': 1 } }] });
    expect(slots.filter((s) => s.live).map((s) => s.id)).toEqual(['lb']);
    expect(slots.find((s) => s.id === 'lb')).toMatchObject({ wallId: 'b', wallName: 'Comp Wall 15', structure: 'Comp Wall', live: true, grade: 3 });
    expect(slots.some((s) => s.id === 'la')).toBe(false);
  });

  it('an empty plan is every wall as it is now', () => {
    expect(planSlots(d, {}).map((s) => s.id).sort()).toEqual(['la', 'lb']);
  });
});

describe('prefillOf', () => {
  const other = { setDate: 1, climbs: [climb('p1', 'g', 6)] };
  const live = [{ id: 'l', colorId: 'o', grade: 5 }];
  it('uses the pending set on another date over the live climbs', () => expect(prefillOf(wall({ id: 'a', otherPending: other, live }))).toEqual({ g: { '6': 1 } }));
  it('uses this date\u2019s set first', () => expect(prefillOf(wall({ id: 'a', set: { id: 's', status: 'pending', climbs: [climb('1', 'o', 2)] }, otherPending: other, live }))).toEqual({ o: { '2': 1 } }));
  it('falls back to the live climbs', () => expect(prefillOf(wall({ id: 'a', live }))).toEqual({ o: { '5': 1 } }));
});

describe('spread', () => {
  it('adds the counts per grade across walls and colours', () => {
    expect(
      spread({
        a: [{ colorId: 'o', counts: { '5': 2, '3': 1 } }, { colorId: 'g', counts: { '5': 1, none: 1 } }],
        b: [{ colorId: 'o', counts: { '5': 1 } }],
      }),
    ).toEqual({ '5': 4, '3': 1, none: 1 });
  });
  it('is empty with no plan', () => expect(spread({})).toEqual({}));
});

describe('countsOf and toDistribution', () => {
  it('counts a wall’s climbs by colour and grade, skipping stripped and unpainted ones', () => {
    const counts = countsOf([climb('1', 'o', 5), climb('2', 'o', 5), climb('3', 'o', null), climb('4', 'g', 12), climb('5', 'g', 1, { stripped: true }), { ...climb('6', 'o', 2), colorId: null }]);
    expect(counts).toEqual({ o: { '5': 2, none: 1 }, g: { '12': 1 } });
  });
  it('turns counts into a distribution without empty cells', () => {
    expect(toDistribution({ o: { '5': 2, '3': 0 }, g: { '1': 0 } })).toEqual([{ colorId: 'o', counts: { '5': 2 } }]);
  });
});

describe('lowerBlocked', () => {
  const d = day([
    wall({
      id: 'a',
      set: { id: 's', status: 'pending', climbs: [climb('1', 'o', 5, { setterIds: ['j'] }), climb('2', 'g', 4)] },
    }),
  ]);
  it('names who took what when a plan lowers a taken slot', () => {
    expect(lowerBlocked(d, { a: [{ colorId: 'g', counts: { '4': 1 } }] })).toEqual(['Jared already took an orange V5 on Comp Wall a.']);
  });
  it('treats a dropped wall as lowering every slot on it', () => {
    expect(lowerBlocked(d, {})).toEqual(['Jared already took an orange V5 on Comp Wall a.']);
  });
  it('is quiet when only free slots go', () => {
    expect(lowerBlocked(d, { a: [{ colorId: 'o', counts: { '5': 1 } }] })).toEqual([]);
  });
});

describe('planPayload', () => {
  const pending = (id: string) => wall({ id, set: { id: `s${id}`, status: 'pending', climbs: [climb('1', 'o', 5)] } });
  const d = day([pending('a'), pending('b'), wall({ id: 'c', set: { id: 'sc', status: 'current', climbs: [climb('2', 'o', 4)] } }), wall({ id: 'e' })]);
  it('sends the walls with climbs in them', () => {
    expect(planPayload(d, { a: { o: { '5': 2 } }, e: { g: { '3': 1 } } }).plan).toEqual({ a: [{ colorId: 'o', counts: { '5': 2 } }], e: [{ colorId: 'g', counts: { '3': 1 } }] });
  });
  it('leaves out a cleared wall and removes its pending set, same as unticking', () => {
    const cleared = planPayload(d, { a: { o: { '5': 0 } }, b: { o: { '5': 1 } } });
    expect(cleared.plan).toEqual({ b: [{ colorId: 'o', counts: { '5': 1 } }] });
    expect(cleared.removed).toEqual(['a']);
    expect(planPayload(d, {}).removed).toEqual(['a', 'b']);
  });
  it('never sends a wall whose set today is already current, and never removes it', () => {
    const r = planPayload(d, { c: { o: { '4': 1 } } });
    expect(r.plan).toEqual({});
    expect(r.removed).not.toContain('c');
  });
  it('does not list an empty new wall as removed', () => expect(planPayload(d, { e: {} }).removed).toEqual(['a', 'b']));
});

describe('lowerBlocked through a pending set on another date', () => {
  const other = { setDate: 1, climbs: [climb('1', 'o', 5, { setterIds: ['j'] })] };
  const d = day([wall({ id: 'a', otherPending: other })]);
  it('names the climb when the planned wall lowers it', () => {
    expect(lowerBlocked(d, { a: [{ colorId: 'g', counts: { '2': 1 } }] })).toEqual(['Jared already took an orange V5 on Comp Wall a.']);
  });
  it('is quiet when the wall is not planned, since Save leaves that set alone', () => expect(lowerBlocked(d, {})).toEqual([]));
});

describe('gradeColumns', () => {
  it('runs V0 to V10 then "none" when the highest grade is 10 or less', () => {
    expect(gradeColumns(10, {})).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'none']);
    expect(gradeColumns(7, {})).toHaveLength(12);
  });
  it('runs up to a higher highest grade', () => {
    expect(gradeColumns(13, {}).slice(-4)).toEqual(['11', '12', '13', 'none']);
  });
  it('adds a column for any higher grade the counts already hold, in order', () => {
    expect(gradeColumns(10, { o: { '15': 1, '3': 2 }, g: { '12': 1, none: 1 } }).slice(-3)).toEqual(['12', '15', 'none']);
    expect(gradeColumns(12, { o: { '12': 1 } }).filter((c) => c === '12')).toHaveLength(1);
  });
});

describe('warningWalls', () => {
  const wallOfSlot = new Map([['s1', 'w17'], ['s2', 'w17'], ['s3', 'w18']]);
  const names: Record<string, string> = { w17: 'Comp Wall 17', w18: 'Comp Wall 18' };
  const nameOf = (id: string) => names[id];
  it('names the wall a next-door warning is on', () => {
    expect(warningWalls({ slotIds: ['s1', 's2'], text: 'Your yellow V3 is next to an unclaimed yellow V4: same colour' }, wallOfSlot, nameOf)).toBe('Comp Wall 17');
  });
  it('names both walls when the pair spans two', () => {
    expect(warningWalls({ slotIds: ['s2', 's3'], text: 'Your blue V3 is next to Sam’s blue V5: same colour' }, wallOfSlot, nameOf)).toBe('Comp Wall 17 and Comp Wall 18');
  });
  it('adds nothing when the text already names the wall', () => {
    expect(warningWalls({ slotIds: ['s1', 's2'], text: 'Two yellow V3s on Comp Wall 17' }, wallOfSlot, nameOf)).toBeNull();
  });
  it('adds nothing for a slot with no known wall', () => {
    expect(warningWalls({ slotIds: ['zz'], text: 'Something' }, wallOfSlot, nameOf)).toBeNull();
  });
});
