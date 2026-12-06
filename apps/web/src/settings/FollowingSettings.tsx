// Settings, Following (spec 2026-12-04-feed, calls 4, 11, 13): who you follow, each with Unfollow.
// Names come as the server sends them: a hidden-name climber outside your crew is already "A climber".
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { unfollow } from '../feed/api';
import { useFollowing } from '../feed/useFeed';

/** A hairline pill: the secondary button. */
const pill = 'vekt-press inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-hair px-4 text-[15px] font-semibold disabled:opacity-40';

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
      <button type="button" onClick={() => void following.refetch()} className={`${pill} self-start`}>
        Couldn’t load. Try again
      </button>
    );
  else if (following.data.people.length === 0) body = <p className="text-[15px] text-fg-muted">You don't follow anyone yet</p>;
  else
    body = (
      <ul aria-label="People you follow" className="flex flex-col">
        {following.data.people.map((p) => (
          <li key={p.userId} className="flex min-h-14 items-center justify-between gap-4 border-t border-hair first:border-t-0">
            <span className="truncate text-[15px] font-semibold">{p.name}</span>
            <button type="button" aria-label={`Unfollow ${p.name}`} disabled={busy === p.userId} onClick={() => void drop(p.userId)} className={pill}>
              Unfollow
            </button>
          </li>
        ))}
      </ul>
    );

  return (
    <div data-settings-following className="flex flex-col">
      {body}
      <p role="alert" className="min-h-5 text-[13px]">
        {error}
      </p>
    </div>
  );
}
