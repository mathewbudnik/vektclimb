// Settings, Following (spec 2026-12-04-feed, calls 4, 11, 13): who you follow, each with Unfollow.
// Names come as the server sends them: a hidden-name climber outside your crew is already "A climber".
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { unfollow } from '../feed/api';
import { useFollowing } from '../feed/useFeed';

const action = 'vekt-press inline-flex min-h-11 items-center self-start text-[16px] font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-50';

export function FollowingSettings() {
  const qc = useQueryClient();
  const following = useFollowing();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function drop(userId: string) {
    setBusy(userId);
    setError('');
    try {
      await unfollow(userId);
      await qc.invalidateQueries({ queryKey: ['feed'] }); // the list and every feed view
    } catch {
      setError('Couldn’t unfollow. Try again.');
    } finally {
      setBusy(null);
    }
  }

  let body;
  if (following.isPending) body = <p className="text-[15px] text-fg-muted" aria-busy="true">Loading</p>;
  else if (following.isError)
    body = (
      <button type="button" onClick={() => void following.refetch()} className={action}>
        Couldn’t load. Try again
      </button>
    );
  else if (following.data.people.length === 0) body = <p className="text-[15px] text-fg-muted">You don't follow anyone yet</p>;
  else
    body = (
      <ul aria-label="People you follow" className="flex flex-col">
        {following.data.people.map((p) => (
          <li key={p.userId} className="flex min-h-12 items-center justify-between gap-4 border-t border-hair">
            <span className="truncate text-[16px]">{p.name}</span>
            <button type="button" aria-label={`Unfollow ${p.name}`} disabled={busy === p.userId} onClick={() => void drop(p.userId)} className={`${action} self-center`}>
              Unfollow
            </button>
          </li>
        ))}
      </ul>
    );

  return (
    <div data-settings-following className="flex flex-col gap-1">
      {body}
      <p role="alert" className="min-h-5 text-[15px] font-medium">
        {error}
      </p>
    </div>
  );
}
