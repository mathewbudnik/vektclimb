import type { GymClimb, GymWall } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { climbTitle, logRows } from './LogList';

const wall = (id: string, name: string) => ({ id, name }) as GymWall;
const climb = (id: string, wallId: string, spatialIndex: number, isFeature = false) => ({ id, wallId, spatialIndex, isFeature, grade: 'V3', holdColor: '#389867' }) as GymClimb;

describe('logRows', () => {
  it('lists walls in name order (2 before 10) and each wall left to right, counting places from the left', () => {
    const walls = [wall('b', 'Arch 10'), wall('a', 'Arch 2')];
    const byWall = new Map([
      ['a', [climb('a2', 'a', 5), climb('a1', 'a', 1)]],
      ['b', [climb('b1', 'b', 0)]],
    ]);
    expect(logRows(walls, byWall).map((r) => [r.climb.id, r.place])).toEqual([
      ['a1', 1],
      ['a2', 2],
      ['b1', 1],
    ]);
  });

  it('leaves features out', () => {
    expect(logRows([wall('a', 'A')], new Map([['a', [climb('f', 'a', 0, true), climb('c', 'a', 1)]]])).map((r) => r.climb.id)).toEqual(['c']);
  });
});

describe('climbTitle', () => {
  it('says the colour then the grade', () => {
    expect(climbTitle({ grade: 'V6', holdColor: '#389867' })).toBe('Green V6');
  });
});
