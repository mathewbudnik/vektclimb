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

describe('withWallParam', () => {
  it('adds the open wall and keeps every other param', async () => {
    const { withWallParam } = await import('./wallParam');
    expect(withWallParam({ gym: 'sst', view: 'crew' }, 'w1')).toEqual({ gym: 'sst', view: 'crew', wall: 'w1' });
    expect(withWallParam({ wall: 'old' }, 'w2')).toEqual({ wall: 'w2' });
  });
});

describe('the Log zone param', () => {
  it('keeps the zone only on the Log screen', async () => {
    const { homeSearch, zoneFromSearch } = await import('./wallParam');
    expect(homeSearch({ log: true, zone: 'r1' })).toEqual({ log: true, zone: 'r1' });
    expect(homeSearch({ zone: 'r1' })).toEqual({});
    expect(zoneFromSearch({ zone: '' })).toBeNull();
  });
});
