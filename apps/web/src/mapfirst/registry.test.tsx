import { Suspense } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

vi.mock('./sheets/SettingsSheet', () => ({ SettingsSheet: () => <p>settings</p> }));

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
