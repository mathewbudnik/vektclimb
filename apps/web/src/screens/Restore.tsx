// A deleted account signed back in: restore it, or keep it deleted (signs out). The shell sends every
// screen here while /api/me says deletedAt is set. A plain page with no Back: every way out goes through a choice.
import { Navigate, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { mapFirstOn } from '../map/mapFirst';
import { PARKED } from '../parked';
import { restoreAccount } from '../safety/api';
import { PlainPage } from '../settings/PlainPage';
import { FillButton } from '../settings/rows';
import { ApiError, signOut, useMe, useRefreshMe } from '../session';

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
  // Map-first: crews are parked (parked.ts), so the crew is named only to someone who was in one (deleting keeps the
  // crew row until the purge, so /api/me still has it). One string each, so the sentence is one text node as before.
  const line =
    mapFirstOn() && PARKED.crews && me.data.crewId == null
      ? 'You deleted it. Restore it to bring back your name and sends.'
      : 'You deleted it. Restore it to bring back your name, sends and crew.';

  return (
    <PlainPage title="Restore your account?" back={false}>
      <p className="type-body max-w-[42ch]">{line}</p>
      <div className="flex max-w-[420px] flex-col gap-3 pt-2">
        <FillButton disabled={busy} onTap={() => void restore()} name="restore" className="w-full">
          Restore
        </FillButton>
        <FillButton plain disabled={busy} onTap={() => void keepDeleted()} name="keep-deleted" className="w-full">
          Keep it deleted
        </FillButton>
        <p role="alert" className="min-h-5 px-1 text-[15px] font-medium">
          {error}
        </p>
      </div>
    </PlainPage>
  );
}
