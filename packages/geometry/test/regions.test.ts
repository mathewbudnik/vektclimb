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
  it('groups at exactly the threshold', () => {
    expect(regionsFromGeometry([wall('a', 0), wall('b', 90)], 40)).toEqual([['a', 'b']]);
  });
  it('chains a-b-c', () => {
    expect(regionsFromGeometry([wall('a', 0), wall('b', 80), wall('c', 160)], 40)).toEqual([['a', 'b', 'c']]);
  });
  it('treats crossing segments as distance 0', () => {
    const x = [{ id: 'a', polyline: [[0, 0], [100, 100]] as Pt[] }, { id: 'b', polyline: [[0, 100], [100, 0]] as Pt[] }];
    expect(regionsFromGeometry(x, 0)).toEqual([['a', 'b']]);
  });
});
