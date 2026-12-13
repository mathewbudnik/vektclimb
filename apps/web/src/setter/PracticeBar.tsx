// The line under the top bar of every staff screen while the gym in the address is a practice copy (plan row 1.20):
// it says so, and holds "Copy the real gym again". It reads the address, not the screen's data, so it also shows
// while a screen is loading or has failed.
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useState } from 'react';
import { isPracticeSlug, realGymSlug } from '@vekt/shared';
import { pill } from '../design/pill';
import { call, useRefreshSetter } from './api';
import { primary } from './SetterShell';

/** The practice copy a staff address is in ("/setter/sst-practice/wall/…" → "sst-practice"), or null. */
export function practiceGymOf(pathname: string): string | null {
  const slug = /^\/setter\/([^/]+)/.exec(pathname)?.[1];
  return slug && isPracticeSlug(slug) ? slug : null;
}

export function PracticeBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const refresh = useRefreshSetter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const slug = practiceGymOf(pathname);
  if (!slug) return null;

  const copyAgain = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await call('POST', `/gyms/${realGymSlug(slug)}/practice/reset`, {});
      // Every wall and climb in the copy is new, so the screen that was open no longer exists: back to the map.
      await navigate({ to: '/setter/$gym', params: { gym: slug } });
      await refresh();
      setAsking(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-practice-bar className="flex shrink-0 flex-col gap-2 border-b border-hair bg-indigo/10 px-4 py-2 text-[15px] lg:px-6" role="status">
      <div className="flex items-center justify-between gap-3">
        <p>
          <span className="font-semibold">Practice.</span> Nothing here reaches climbers.
        </p>
        {!asking && (
          <button type="button" className="min-h-11 shrink-0 font-semibold underline underline-offset-4" onClick={() => setAsking(true)}>
            Copy the real gym again
          </button>
        )}
      </div>
      {asking && (
        <div className="flex flex-col gap-2 pb-1">
          <p>This replaces everything in the practice copy, for the whole crew, with the real gym as it is now.</p>
          {failed && <p className="text-ink-vermilion-text" role="alert">That didn’t go through. Try again.</p>}
          <div className="flex gap-2">
            <button type="button" className={primary} disabled={busy} onClick={() => void copyAgain()}>
              {busy ? 'Copying…' : 'Copy again'}
            </button>
            <button type="button" className={pill} disabled={busy} onClick={() => setAsking(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
