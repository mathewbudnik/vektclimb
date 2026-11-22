import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG as cfg, pickFeatures, detectReset } from '../src/index';
import type { Climb } from '../src/index';

const climb = (id: string, grade: number, spatialIndex: number): Climb => ({
  id, wallId: 'A', setId: 's1', grade, spatialIndex, holdColor: 'red', styleTags: [],
});

describe('pickFeatures', () => {
  it('hardest in tier; tie -> closest to median index (then lower id)', () => {
    // CORE: grades [3,4,4,3] at idx [0,1,5,9]; median idx = 3, both V4s are 2 away -> lower id wins
    const f = pickFeatures([climb('a', 3, 0), climb('d', 4, 1), climb('b', 4, 5), climb('c', 3, 9)], cfg);
    expect(f).toEqual({ CORE: 'b' });
  });
  it('tie broken by distance to median when distances differ', () => {
    const f = pickFeatures([climb('a', 4, 0), climb('b', 4, 4), climb('c', 4, 5), climb('d', 3, 6)], cfg);
    expect(f.CORE).toBe('b'); // median idx 4.5; b and c both 0.5 away -> lower id b
    const g = pickFeatures([climb('a', 4, 0), climb('b', 4, 9), climb('c', 4, 5), climb('d', 3, 6)], cfg);
    expect(g.CORE).toBe('c'); // median 5.5; c is closest
  });
  it('omits tiers with fewer than 3 climbs', () => {
    const f = pickFeatures([climb('a', 3, 0), climb('b', 3, 1), climb('c', 3, 2), climb('p1', 5, 0), climb('p2', 6, 1)], cfg);
    expect(f).toEqual({ CORE: expect.any(String) });
    expect(f.PRIME).toBeUndefined();
  });
});

describe('detectReset', () => {
  const prev = Array.from({ length: 14 }, (_, i) => `c${i}`);
  it('7 of 14 removed -> reset', () => expect(detectReset(prev, prev.slice(7), cfg)).toBe(true));
  it('3 removed -> no reset', () => expect(detectReset(prev, prev.slice(3), cfg)).toBe(false));
  it('additions do not count', () => expect(detectReset(prev, [...prev, 'n1', 'n2'], cfg)).toBe(false));
  it('empty prev -> false', () => expect(detectReset([], ['x'], cfg)).toBe(false));
});
