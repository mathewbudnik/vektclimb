// Settings, with the map-first switch on: the setter tools entry and Sign out move here from You (build step 10).
import { useState } from 'react';
import { SetterToolsEntry } from '../profile/SetterToolsEntry';
import { signOut, useRefreshMe } from '../session';
import { mapFirstOn } from '../map/mapFirst';

export function MapFirstAccount() {
  const refresh = useRefreshMe();
  const [busy, setBusy] = useState(false);
  if (!mapFirstOn()) return null;
  return (
    <section data-settings-account className="flex flex-col border-t-8 border-tile px-4 py-4 lg:px-8">
      <h2 className="pb-1 text-[15px] font-semibold">Account</h2>
      <SetterToolsEntry />
      <button
        type="button"
        disabled={busy}
        className="vekt-press flex min-h-14 w-full items-center border-t border-hair text-left text-[15px] disabled:opacity-50"
        onClick={async () => {
          setBusy(true);
          try {
            await signOut();
          } finally {
            await refresh();
            setBusy(false);
          }
        }}
      >
        Sign out
      </button>
    </section>
  );
}
