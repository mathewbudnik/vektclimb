import { createMemoryHistory, createRootRoute, createRouter, isRedirect } from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';
import { setterRoutes } from './routes';

describe('setter routes', () => {
  // Tests run without a window, where the router leaves redirects to the server; so the route's beforeLoad is called
  // here and the redirect it throws is built into the address the browser would go to.
  it('sends an old /fix/$date link (stored notices, old app builds) to that day’s board', async () => {
    const root = createRootRoute();
    const routes = setterRoutes(root);
    const router = createRouter({ routeTree: root.addChildren(routes), history: createMemoryHistory({ initialEntries: ['/setter'] }) });
    const fix = routes.find((r) => (r.options as { path?: string }).path === '/setter/$gym/fix/$date')!;
    const beforeLoad = (fix.options as { beforeLoad: (ctx: unknown) => unknown }).beforeLoad;
    let thrown: unknown;
    try {
      beforeLoad({ params: { gym: 'sst', date: '2026-12-22' } });
    } catch (e) {
      thrown = e;
    }
    expect(isRedirect(thrown)).toBe(true);
    const to = (thrown as { options: Parameters<typeof router.buildLocation>[0] & { replace?: boolean } }).options;
    expect(router.buildLocation(to).pathname).toBe('/setter/sst/day/2026-12-22');
    expect(to.replace).toBe(true);
  });
});
