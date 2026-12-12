import { describe, expect, it } from 'vitest';
import { gymSprayHref, parseShow } from './gymPages';

const { router } = await import('../router');
const routeIds = (path: string) => router.matchRoutes(path, {}).map((m) => m.routeId);

describe('gym spray pages', () => {
  it('are their own routes, never a wall called "gym"', () => {
    for (const page of ['climbs', 'lists', 'leaderboard']) {
      const ids = routeIds(`/spray/gym/sst/${page}`);
      expect(ids).toContain(`/spray/gym/$slug/${page}`);
      expect(ids).not.toContain('/spray/$wallId');
    }
  });
  it('address each page, and an unknown show reads as Liked', () => {
    expect(gymSprayHref('sst', 'mine')).toBe('/spray/gym/sst/climbs?show=mine');
    expect(gymSprayHref('sst', 'lists')).toBe('/spray/gym/sst/lists');
    expect(parseShow('saved')).toBe('saved');
    expect(parseShow('x')).toBe('liked');
    expect(parseShow(undefined)).toBe('liked');
  });
});
