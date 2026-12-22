// Signing out, in one place: the settings sheet's Sign out row and the quiet Sign out on the screens a player can't
// otherwise leave (the name-reset step; the new-terms page can use SignOutText too). Releasing this device's pushes
// happens in session.signOut; the account's email is forgotten here, so every way out clears the same things.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { useGym } from '../gym/GymContext';
import { ME_KEY, signOut, useRefreshMe } from '../session';
import { ACCOUNT_EMAIL_KEY } from './hooks';

/**
 * Posts the sign-out, then refreshes who is signed in; true when that is nobody. A failed post is still checked: the app
 * drops its token after any answered sign-out, a 5xx too, so the player may be signed out all the same.
 */
export async function signOutFlow(post: () => Promise<unknown>, refresh: () => Promise<unknown>, signedOut: () => boolean): Promise<boolean> {
  try {
    await post();
  } catch {
    await refresh();
    return signedOut();
  }
  await refresh();
  return true;
}

/** Signs out and forgets the account's email; true when nobody is signed in after. */
export async function signOutAndForget(qc: QueryClient, refresh: () => Promise<unknown>, slug: string): Promise<boolean> {
  const out = await signOutFlow(signOut, refresh, () => qc.getQueryData([...ME_KEY, slug]) === null);
  if (out) qc.removeQueries({ queryKey: ACCOUNT_EMAIL_KEY });
  return out;
}

/** `run` signs out, then calls `onSignedOut`; a failed sign-out that left the player signed in sets `failed` instead. */
export function useSignOut(onSignedOut: () => void) {
  const qc = useQueryClient();
  const refresh = useRefreshMe();
  const { slug } = useGym();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const out = await signOutAndForget(qc, refresh, slug);
    setBusy(false);
    if (!out) return setFailed(true);
    onSignedOut();
  };
  return { busy, failed, run };
}

/** A quiet Sign out in words (not a second pill) under a screen's one action. Lands on the map, signed out. */
export function SignOutText({ className = '' }: { className?: string }) {
  const router = useRouter();
  const { busy, failed, run } = useSignOut(() => void router.navigate({ to: '/', replace: true }));
  return (
    <div className={`flex flex-col items-center ${className}`}>
      <button
        type="button"
        data-sign-out
        disabled={busy}
        onClick={() => void run()}
        className="vekt-press flex min-h-11 items-center px-4 text-[15px] font-semibold text-white/70 disabled:opacity-50"
      >
        {busy ? 'Signing out' : 'Sign out'}
      </button>
      {failed && (
        <p role="alert" className="text-[15px] font-medium">
          Couldn’t sign out. Try again.
        </p>
      )}
    </div>
  );
}
