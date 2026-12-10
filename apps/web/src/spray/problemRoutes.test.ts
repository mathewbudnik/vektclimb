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
});
