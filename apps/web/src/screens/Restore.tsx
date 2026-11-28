// A deleted account signed back in: restore it, or keep it deleted (signs out). The shell sends every
// screen here while /api/me says deletedAt is set.
import { Navigate, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { Frame } from '../design/Frame';
import { restoreAccount } from '../safety/api';
import { ApiError, signOut, useMe, useRefreshMe } from '../session';
import { action } from './Settings';

export function RestoreScreen() {
  const me = useMe();
  const router = useRouter();
  const refresh = useRefreshMe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (me.isPending) return null;
  if (me.data?.deletedAt == null) return <Navigate to="/" replace />;

  async function run(step: () => Promise<unknown>, failed: (err: unknown) => string) {
    setBusy(true);
    setError('');
    try {
      await step();
      await refresh();
      await router.navigate({ to: '/', replace: true });
    } catch (err) {
      setError(failed(err));
      setBusy(false);
    }
  }

  const restore = () =>
    run(restoreAccount, (err) =>
      err instanceof ApiError && err.code === 'gone' ? 'The 30 days are up, so this account can’t be restored.' : 'Couldn’t restore. Try again.',
    );
  const keepDeleted = () => run(signOut, () => 'Couldn’t sign out. Try again.');

  return (
    <Frame title="Restore">
      <div className="absolute inset-0 overflow-y-auto px-4 py-6 lg:px-8 lg:py-10">
        <div className="flex max-w-[480px] flex-col gap-4">
          <h2 className="text-[24px] leading-[1.2] font-bold">Restore your account?</h2>
          <p className="text-[17px] leading-[1.4]">You deleted it. Restore it to bring back your name, sends and crew.</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void restore()}
            className="vekt-press min-h-12 self-start rounded-lg bg-fg px-5 text-[17px] font-bold text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg disabled:opacity-50"
          >
            Restore
          </button>
          <button type="button" disabled={busy} onClick={() => void keepDeleted()} className={action}>
            Keep it deleted
          </button>
          <p role="alert" className="min-h-5 text-[15px] font-medium">
            {error}
          </p>
        </div>
      </div>
    </Frame>
  );
}
