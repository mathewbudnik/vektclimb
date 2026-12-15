// Preview of the account sheets for stills: /lab/preview/account?s=settings|inbox[&bg=1].
// The sheets read the real hooks, so the capture script mocks the API (docs/prototypes/glass-2026-12-14/scripts/account-shots.mjs).
// With bg=1 the page behind is /__account-bg.png, a still of the real map that the script serves, so the glass has
// something to sit over; without it the page is plain.
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { InboxSheet } from '../../mapfirst/sheets/InboxSheet';
import { SettingsSheet } from '../../mapfirst/sheets/SettingsSheet';

export default function AccountPreview() {
  const q = new URLSearchParams(window.location.search);
  const which = q.get('s') === 'inbox' ? 'inbox' : 'settings';
  const [open, setOpen] = useState(true);
  return (
    <div data-account-preview data-account-closed={!open || undefined} className="fixed inset-0 overflow-hidden bg-[#121214] text-[#F2F2F3]">
      {q.get('bg') === '1' && <div aria-hidden className="absolute inset-0 bg-cover bg-top" style={{ backgroundImage: 'url(/__account-bg.png)' }} />}
      <AnimatePresence>
        {open && (which === 'inbox' ? <InboxSheet key="inbox" onClose={() => setOpen(false)} /> : <SettingsSheet key="settings" onClose={() => setOpen(false)} />)}
      </AnimatePresence>
    </div>
  );
}
