import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setDepth } from '../design/depth';
import { ME_KEY } from '../session';
import { GymFirstRun } from './GymFirstRun';

/** The question as the shell draws it at `path`, for a signed-in climber with no gym yet, map-first on. */
async function askAt(path: string): Promise<string> {
  const root = createRootRoute({ component: () => <GymFirstRun /> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: [path] }) });
  await router.load();
  const qc = new QueryClient();
  qc.setQueryData([...ME_KEY, 'sst'], { id: 'u1', displayName: 'Ann', profileComplete: true, homeGym: null });
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe('the home gym question (map-first)', () => {
  beforeEach(() => {
    const store = new Map<string, string>([['vekt.mapfirst', '1']]);
    const localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    vi.stubGlobal('localStorage', localStorage);
    vi.stubGlobal('window', { location: { search: '' }, localStorage });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks on the bare map', async () => {
    expect(await askAt('/')).toContain('Which gym do you climb at?');
  });

  it('waits while a sheet is open over the map', async () => {
    expect(await askAt('/climb/c1')).not.toContain('Which gym do you climb at?');
    expect(await askAt('/settings')).not.toContain('Which gym do you climb at?');
  });

  it('waits while a menu or card is up (the depth that dims the map)', async () => {
    const menu = {};
    setDepth(menu, 0.5);
    try {
      expect(await askAt('/')).not.toContain('Which gym do you climb at?');
    } finally {
      setDepth(menu, 0);
    }
  });
});
