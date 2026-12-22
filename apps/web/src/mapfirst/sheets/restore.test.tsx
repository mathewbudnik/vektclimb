import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { DEFAULT_GYM, type Me } from '@vekt/shared';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { startLayers, syncLayers } from '../../map/backLayers';
import { ME_KEY } from '../../session';
import { SheetPages, type SheetPage } from '../../you/SheetPages';
import { ClimbSheet } from '../../climbsheet/ClimbSheet';
import { LogQueueProvider } from '../../log/useLogQueue';
import { ProjectsSheet } from './ProjectsSheet';

const ME = { id: 'u-me', displayName: 'Mathew', profileComplete: true, crewId: null } as Me;

/**
 * `sheet` drawn at `path` after pages were pushed over it (each with its own entry) and a climb opened off the top one,
 * then Back: the sheet is drawn again on the entry under the climb. `replace`: the climb took the top entry's place (the
 * host's openClimb over a sheet), else it was pushed.
 */
async function backFromClimb(path: string, pages: unknown[], sheet: ReactNode, replace = false): Promise<string> {
  const history = createMemoryHistory({ initialEntries: ['/'] });
  history.push(path);
  syncLayers(history, startLayers(history, path), pages.length, path, pages);
  if (replace) history.replace('/climb/c1');
  else history.push('/climb/c1');
  history.back();
  const router = createRouter({ routeTree: createRootRoute({ component: () => sheet }), history });
  await router.load();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData([...ME_KEY, DEFAULT_GYM], ME);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe('a sheet drawn again on one of its page entries', () => {
  it('the You sheet opens on the page under the climb, with Back', async () => {
    const pages: SheetPage[] = [{ kind: 'sessions' }, { kind: 'session', id: 's1' }];
    const html = await backFromClimb('/you', pages, <SheetPages name="you" first={{ kind: 'profile' }} startDetent="full" onClose={() => {}} />);
    expect(html).toContain('data-sheet-page="3"');
    expect(html).toMatch(/data-sheet-page="3"(?![^>]*data-page-under)/);
    const replaced = await backFromClimb('/you', pages, <SheetPages name="you" first={{ kind: 'profile' }} startDetent="full" onClose={() => {}} />, true);
    expect(replaced).toMatch(/data-sheet-page="2"(?![^>]*data-page-under)/);
    expect(replaced).not.toContain('data-sheet-page="3"');
  });

  it('Projects opens on the list the climb was opened from', async () => {
    const html = await backFromClimb('/projects', ['L1'], <ProjectsSheet onClose={() => {}} />);
    expect(html).toContain('data-projects-sheet="list"');
  });

  it('a climb opens on the page another climb was opened from', async () => {
    const html = await backFromClimb('/climb/c0', [{ kind: 'others' }], <LogQueueProvider><ClimbSheet climbId="c0" onClose={() => {}} onOpenClimb={() => {}} /></LogQueueProvider>);
    expect(html).toContain('On this wall');
    const fresh = await backFromClimb('/climb/c0', [], <LogQueueProvider><ClimbSheet climbId="c0" onClose={() => {}} onOpenClimb={() => {}} /></LogQueueProvider>);
    expect(fresh).not.toContain('On this wall');
  });
});
