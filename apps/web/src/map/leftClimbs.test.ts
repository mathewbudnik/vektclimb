import { describe, expect, it } from 'vitest';
import type { GymClimb } from '@vekt/shared';
import { leftClimbs, narrowLeft, pinsById } from './leftClimbs';
import type { Pt } from './model';

const climb = (id: string, grade: number | null, spatialIndex = 0): GymClimb => ({
  id, wallId: 'w', setId: 's', grade: grade === null ? 'V?' : `V${grade}`, gradeNumeric: grade, holdColor: `#${id}`, holdColor2: null, spatialIndex, isFeature: false, faName: null, setAt: null, tags: [],
});
const ids = (list: ReturnType<typeof leftClimbs>) => list?.map((c) => c.id);

describe('leftClimbs', () => {
  const wall = [climb('c4', 4, 0), climb('b1', 1, 1), climb('c3', 3, 3), climb('c3b', 3, 2), climb('p6', 6, 4), climb('q', null, 5)];

  it('lists every graded climb on the piece, at any tier, easiest first, then left to right', () => {
    expect(ids(leftClimbs(wall, undefined))).toEqual(['b1', 'c3b', 'c3', 'c4', 'p6']);
  });

  it('carries the grade and the hold colour', () => {
    expect(leftClimbs([climb('b1', 1, 1)], undefined)).toEqual([{ id: 'b1', grade: 'V1', hex: '#b1' }]);
  });

  it('a climb with no setter grade ("V?") shows the climbers\' grade', () => {
    const consensus: GymClimb = { ...climb('k', 1, 6), grade: 'V?' };
    expect(leftClimbs([consensus], undefined)).toEqual([{ id: 'k', grade: 'V1', hex: '#k' }]);
  });

  it('takes sent climbs off; a cleared piece is an empty list, not null', () => {
    expect(ids(leftClimbs(wall, new Set(['c3', 'p6'])))).toEqual(['b1', 'c3b', 'c4']);
    expect(leftClimbs([climb('b1', 1, 1)], new Set(['b1']))).toEqual([]);
  });

  it('is null for a piece with no graded climbs', () => {
    expect(leftClimbs([climb('q', null, 0)], undefined)).toBeNull();
    expect(leftClimbs([], undefined)).toBeNull();
  });
});

describe('pinsById', () => {
  it('gives each chip its own climb\'s spot, whatever order the sort leaves the chips in', () => {
    // Spatial order (the order the wall's pins come in) differs from the chip order (easiest first).
    const wall = [climb('c4', 4, 0), climb('b1', 1, 1), climb('c3b', 3, 2), climb('c3', 3, 3)];
    const pins: Pt[] = [[10, 0], [20, 0], [30, 0], [40, 0]];
    const at = pinsById(wall, pins);
    expect(leftClimbs(wall, undefined)!.map((c) => [c.id, at.get(c.id)])).toEqual([
      ['b1', [20, 0]],
      ['c3b', [30, 0]],
      ['c3', [40, 0]],
      ['c4', [10, 0]],
    ]);
  });

  it('leaves out a climb with no pin rather than borrowing another\'s', () => {
    const at = pinsById([climb('a', 1, 0), climb('b', 1, 1)], [[5, 5]]);
    expect(at.get('a')).toEqual([5, 5]);
    expect(at.has('b')).toBe(false);
  });
});

describe('narrowLeft', () => {
  const list = [
    { id: 'a', grade: 'V1', hex: '#a' },
    { id: 'b', grade: 'V2', hex: '#b' },
  ];
  it('keeps every chip with no filter', () => {
    expect(narrowLeft(list, undefined)).toEqual(list);
  });
  it('keeps only the shown chips', () => {
    expect(narrowLeft(list, new Set(['b']))?.map((c) => c.id)).toEqual(['b']);
  });
  it('a wall the filter emptied is null, so it draws nothing, not the cleared check', () => {
    expect(narrowLeft(list, new Set(['z']))).toBeNull();
  });
  it('a wall already fully sent stays an empty list, which draws the check', () => {
    expect(narrowLeft([], new Set(['z']))).toEqual([]);
    expect(narrowLeft([], undefined)).toEqual([]);
  });
});

describe('narrowLeft with pins', () => {
  it('a kept chip keeps the pin of its own climb, as without the filter', () => {
    const wall = [climb('a', 1, 0), climb('b', 2, 1), climb('c', 3, 2)];
    const pins: Pt[] = [[0, 0], [10, 10], [20, 20]];
    const at = pinsById(wall, pins);
    const kept = narrowLeft(leftClimbs(wall, undefined)!, new Set(['c']))!;
    expect(kept.map((c) => [c.id, at.get(c.id)])).toEqual([['c', [20, 20]]]);
  });
});
