import { describe, expect, it } from 'vitest';
import { wallFromSearch, withoutWallParam } from './wallParam';

describe('wallFromSearch', () => {
  it('reads a wall id', () => expect(wallFromSearch({ wall: 'w1', gym: 'sst' })).toBe('w1'));
  it('ignores an empty, non-string or missing wall', () => {
    expect(wallFromSearch({ wall: '' })).toBeNull();
    expect(wallFromSearch({ wall: 3 })).toBeNull();
    expect(wallFromSearch(null)).toBeNull();
  });
});

describe('withoutWallParam', () => {
  it('drops wall and keeps the rest', () => expect(withoutWallParam({ gym: 'sst', wall: 'w1', x: '1' })).toEqual({ gym: 'sst', x: '1' }));
});
