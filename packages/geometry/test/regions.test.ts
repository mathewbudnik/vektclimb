import { describe, it, expect } from 'vitest';
import { regionsFromGeometry, type Pt } from '../src/index';

describe('regionsFromGeometry', () => {
  const wall = (id: string, x: number) => ({ id, polyline: [[x, 0], [x + 50, 0]] as Pt[] });
  it('groups near walls', () => {
    expect(regionsFromGeometry([wall('a', 0), wall('b', 80), wall('c', 330)], 40)).toEqual([['a', 'b'], ['c']]);
  });
  it('single wall', () => {
    expect(regionsFromGeometry([wall('a', 0)], 40)).toEqual([['a']]);
  });
});
