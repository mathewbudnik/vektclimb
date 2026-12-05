import { describe, expect, it } from 'vitest';
import type { GymClimb, GymPayload } from '@vekt/shared';
import { leftClimbs, pinsById } from './leftClimbs';
import type { Pt } from './model';

const bands: GymPayload['gym']['config']['tierBands'] = [
  { tier: 'BASE', min: 0, max: 2 },
  { tier: 'CORE', min: 3, max: 4 },
  { tier: 'PRIME', min: 5, max: 7 },
  { tier: 'APEX', min: 8, max: null },
];
const climb = (id: string, grade: number | null, spatialIndex = 0): GymClimb => ({
  id, wallId: 'w', setId: 's', grade: grade === null ? 'V?' : `V${grade}`, gradeNumeric: grade, holdColor: `#${id}`, holdColor2: null, spatialIndex, isFeature: false, faName: null,
});
const ids = (list: ReturnType<typeof leftClimbs>) => list?.map((c) => c.id);

describe('leftClimbs', () => {
  const wall = [climb('c4', 4, 0), climb('b1', 1, 1), climb('c3', 3, 3), climb('c3b', 3, 2), climb('p6', 6, 4), climb('q', null, 5)];

  it('lists the bracket only, easiest first, then left to right', () => {
    expect(ids(leftClimbs(wall, 'CORE', bands, undefined, false))).toEqual(['c3b', 'c3', 'c4']);
  });

  it('carries the grade and the hold colour', () => {
    expect(leftClimbs(wall, 'BASE', bands, undefined, false)).toEqual([{ id: 'b1', grade: 'V1', hex: '#b1' }]);
  });

  it('a climb with no setter grade ("V?") shows the climbers\' grade that put it in the bracket', () => {
    const consensus: GymClimb = { ...climb('k', 1, 6), grade: 'V?' };
    expect(leftClimbs([consensus], 'BASE', bands, undefined, false)).toEqual([{ id: 'k', grade: 'V1', hex: '#k' }]);
  });

  it('takes sent climbs off; a cleared piece is an empty list, not null', () => {
    expect(ids(leftClimbs(wall, 'CORE', bands, new Set(['c3', 'p6']), false))).toEqual(['c3b', 'c4']);
    expect(leftClimbs(wall, 'BASE', bands, new Set(['b1']), false)).toEqual([]);
  });

  it('is null for a piece with nothing in the bracket', () => {
    expect(leftClimbs(wall, 'APEX', bands, undefined, false)).toBeNull();
    expect(leftClimbs([], 'CORE', bands, undefined, false)).toBeNull();
  });

  it('on your own bracket, a piece with nothing at it offers the hardest bracket below, as the wall sheet does', () => {
    expect(ids(leftClimbs(wall, 'APEX', bands, undefined, true))).toEqual(['p6']);
    // A piece that has your bracket keeps it.
    expect(ids(leftClimbs(wall, 'CORE', bands, undefined, true))).toEqual(['c3b', 'c3', 'c4']);
  });
});

describe('pinsById', () => {
  it('gives each chip its own climb\'s spot, whatever order the bracket and sort leave the chips in', () => {
    // Spatial order (the order the wall's pins come in) differs from the chip order (easiest first).
    const wall = [climb('c4', 4, 0), climb('b1', 1, 1), climb('c3b', 3, 2), climb('c3', 3, 3)];
    const pins: Pt[] = [[10, 0], [20, 0], [30, 0], [40, 0]];
    const at = pinsById(wall, pins);
    expect(leftClimbs(wall, 'CORE', bands, undefined, false)!.map((c) => [c.id, at.get(c.id)])).toEqual([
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
