import { describe, expect, it } from 'vitest';
import type { GymClimb, GymPayload } from '@vekt/shared';
import { spreadLeftMarks, type LeftMark } from './ClimbsLeft';
import { leftClimbs } from './leftClimbs';
import type { Box } from './model';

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

describe('spreadLeftMarks', () => {
  const mark = (wallId: string, x: number, y: number, n: number): LeftMark => ({ wallId, at: [x, y], climbs: Array.from({ length: n }, (_, i) => ({ id: `${wallId}${i}`, grade: 'V1', hex: '#000000' })) });
  const boxOf = (m: LeftMark): Box => {
    const n = m.climbs.length;
    const cols = n <= 3 ? n : n === 4 ? 2 : 3;
    const rows = Math.ceil(n / cols);
    const w = cols * 21 + (cols - 1) * 1.5;
    const h = rows * 13 + (rows - 1) * 1.5;
    return [m.at[0] - w / 2, m.at[1] - h / 2, m.at[0] + w / 2, m.at[1] + h / 2];
  };
  const touch = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

  it('leaves a lone block where its piece is', () => {
    expect(spreadLeftMarks([mark('a', 200, 300, 2)], [], 390)[0]!.at).toEqual([200, 300]);
  });

  it('moves a block off another block and off a bounty badge', () => {
    const badge: Box = [189, 289, 211, 311];
    const out = spreadLeftMarks([mark('a', 200, 300, 3), mark('b', 205, 302, 3)], [badge], 390);
    const [a, b] = out.map(boxOf);
    expect(touch(a!, b!)).toBe(false);
    expect(touch(a!, badge)).toBe(false);
    expect(touch(b!, badge)).toBe(false);
  });

  it('keeps a block at the screen edge on screen', () => {
    const [left, right] = spreadLeftMarks([mark('a', 2, 300, 3), mark('b', 388, 500, 3)], [], 390).map(boxOf);
    expect(left![0]).toBeGreaterThanOrEqual(0);
    expect(right![2]).toBeLessThanOrEqual(390);
  });
});
