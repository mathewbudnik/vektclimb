// Preview of the Settings sheet opened at an address, for stills: /lab/preview/account2?path=/settings/delete[&bg=1].
// The host's sheetOf('/settings/delete') is map2's half of that contract; this mounts the sheet in a memory router of
// its own at `path`, so the sheet's half (it reads the pathname itself) can be seen on this branch. The capture script
// mocks the API and serves the map still for bg=1 (docs/prototypes/glass-2026-12-14/scripts/w2-account2-capture.mjs).
import { RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { useEffect, useState } from 'react';
import { SettingsSheet } from '../../mapfirst/sheets/SettingsSheet';

/** The sheet, and a stand-in for the host's Escape (mapfirst/SheetHost.tsx): it closes unless a pushed page used the key. */
function Sheet() {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[data-menu-scrim], [data-zone-card]')) return;
      setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div data-account-closed={!open || undefined}>
      <AnimatePresence>{open && <SettingsSheet key="settings" onClose={() => setOpen(false)} />}</AnimatePresence>
    </div>
  );
}

export default function Account2Preview() {
  const q = new URLSearchParams(window.location.search);
  const [router] = useState(() => {
    const root = createRootRoute({ component: Sheet });
    // Every address matches, so the memory router has no not-found to report.
    const any = createRoute({ getParentRoute: () => root, path: '$' });
    return createRouter({ routeTree: root.addChildren([any]), history: createMemoryHistory({ initialEntries: [q.get('path') ?? '/settings/delete'] }) });
  });
  return (
    <div data-account2-preview className="fixed inset-0 overflow-hidden bg-[#121214] text-[#F2F2F3]">
      {q.get('bg') === '1' && <div aria-hidden className="absolute inset-0 bg-cover bg-top" style={{ backgroundImage: 'url(/__account2-bg.png)' }} />}
      <RouterProvider router={router} />
    </div>
  );
}
