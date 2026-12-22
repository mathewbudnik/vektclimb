import { Suspense } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

const loaded = vi.hoisted(() => new Set<string>());
vi.mock('./sheets/SettingsSheet', () => ({ SettingsSheet: () => <p>settings</p> }));
vi.mock('./sheets/FeedSheet', () => (loaded.add('feed'), { FeedSheet: () => null }));
vi.mock('./sheets/InboxSheet', () => (loaded.add('inbox'), { InboxSheet: () => null }));
vi.mock('./sheets/ProjectsSheet', () => (loaded.add('projects'), { ProjectsSheet: () => null }));
vi.mock('./sheets/SessionSheet', () => (loaded.add('session'), { SessionSheet: () => null }));
vi.mock('../parked', async (orig) => ({ PARKED: { ...(await orig<typeof import('../parked')>()).PARKED, feed: true } }));

// 2026-12-19: a sheet's first open sat still for a third of a second, because React.lazy waits a turn even for a loaded
// chunk, and React holds what follows that wait back for 300 ms.
it('a sheet whose chunk is in renders in the same turn it is opened', async () => {
  const { SettingsSheet, preloadSheets } = await import('./registry');
  const draw = () => renderToStaticMarkup(<Suspense fallback="waiting"><SettingsSheet onClose={() => {}} /></Suspense>);
  expect(draw()).toContain('waiting');
  preloadSheets();
  await vi.waitFor(() => expect(draw()).toBe('<p>settings</p>'));
});

// A sheet's chunk that failed to load (signal gone) must not stay failed: React.lazy keeps a rejected load for good.
it('a sheet whose chunk failed to load loads again on the next open', async () => {
  const { sheet } = await import('./registry');
  let calls = 0;
  const { Sheet } = sheet(() => (++calls === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(() => <p>sheet</p>)));
  const draw = () => {
    try {
      return renderToStaticMarkup(<Suspense fallback="waiting"><Sheet /></Suspense>);
    } catch {
      return 'failed';
    }
  };
  draw();
  await vi.waitFor(() => expect(draw()).toBe('<p>sheet</p>'));
});

// A first visit on mobile data warms only what that visitor can open: not the parked feed, and the signed-in sheets
// only once someone is signed in.
it('the idle warm-up skips the parked feed, and the signed-in sheets until someone signs in', async () => {
  const { SettingsSheet, preloadSheets, preloadSignedInSheets } = await import('./registry');
  preloadSheets();
  await vi.waitFor(() => expect(renderToStaticMarkup(<SettingsSheet onClose={() => {}} />)).toBe('<p>settings</p>'));
  expect([...loaded]).toEqual([]);
  preloadSignedInSheets();
  await vi.waitFor(() => expect([...loaded].sort()).toEqual(['inbox', 'projects', 'session']));
});
