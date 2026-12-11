import { describe, expect, it } from 'vitest';

const { router } = await import('../router');
const routeIds = (path: string) => router.matchRoutes(path, {}).map((m) => m.routeId);

describe('spray problem routes', () => {
  it('/spray/problem/abc opens the problem, not a wall called "problem"', () => {
    const ids = routeIds('/spray/problem/abc');
    expect(ids).toContain('/spray/problem/$problemId');
    expect(ids).not.toContain('/spray/$wallId');
  });
  it('edit and new have their own routes', () => {
    expect(routeIds('/spray/problem/abc/edit')).toContain('/spray/problem/$problemId/edit');
    expect(routeIds('/spray/w1/new')).toContain('/spray/$wallId/new');
  });
  it('a wall and its hold editor are unchanged', () => {
    expect(routeIds('/spray/w1')).toContain('/spray/$wallId');
    expect(routeIds('/spray/w1/holds')).toContain('/spray/$wallId/holds');
  });
  it('the problem route keeps a list search param of at most 520 characters', () => {
    const route = router.routesById['/spray/problem/$problemId'] as unknown as { options: { validateSearch: (s: Record<string, unknown>) => unknown } };
    const search = (q: Record<string, unknown>) => route.options.validateSearch(q);
    expect(search({ list: 'photo=p1&sort=new' })).toEqual({ list: 'photo=p1&sort=new' });
    expect(search({})).toEqual({});
    expect(search({ list: 'x'.repeat(521) })).toEqual({});
    expect(search({ list: 7 })).toEqual({});
  });
  it('Past versions and an old photo have their own routes (S6)', () => {
    expect(routeIds('/spray/w1/past')).toContain('/spray/$wallId/past');
    expect(routeIds('/spray/w1/past/p1')).toContain('/spray/$wallId/past/$photoId');
    expect(routeIds('/spray/w1/past')).not.toContain('/spray/$wallId/holds');
  });
  it('a list and a wall’s Saved page have their own routes (S7)', () => {
    const list = routeIds('/spray/list/abc');
    expect(list).toContain('/spray/list/$listId');
    expect(list).not.toContain('/spray/$wallId');
    const saved = routeIds('/spray/w1/saved');
    expect(saved).toContain('/spray/$wallId/saved');
    expect(saved).not.toContain('/spray/$wallId');
  });
});
