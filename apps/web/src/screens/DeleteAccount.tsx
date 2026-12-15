// Settings → Delete account: what goes, the 30 days to change your mind, an export first, then the red button.
import { Link, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { Frame } from '../design/Frame';
import { isNative } from '../native/platform';
import { releaseNativePush } from '../native/push';
import { deleteAccount } from '../safety/api';
import { useMe, useRefreshMe } from '../session';
import { BackButton, Download, action } from './Settings';
import { Lede } from './Stage';

export const GOES = ['Your name', 'Your sends', 'Your crew membership', 'Your reactions', 'Your recap cards'];

function DeleteForm() {
  const router = useRouter();
  const refresh = useRefreshMe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    setBusy(true);
    setError('');
    try {
      // In the app, this phone stops getting pushes first (while still signed in), so the next player on it starts with push off.
      if (isNative()) await releaseNativePush().catch(() => {});
      await deleteAccount();
      await refresh(); // the session is gone, so /api/me now answers signed out
      await router.navigate({ to: '/' });
    } catch {
      setError('Couldn’t delete. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className="flex max-w-[480px] flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h2 className="text-[17px] font-semibold">What goes</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-[17px] leading-[1.4]">
          {GOES.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      </section>
      <p className="text-[17px] leading-[1.4] font-medium">You have 30 days to change your mind by signing back in.</p>
      <Download label="Export first" blurb={false} />
      <button
        type="button"
        disabled={busy}
        onClick={() => void remove()}
        className="vekt-press min-h-12 self-start rounded-lg bg-red px-5 text-[17px] font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg disabled:opacity-50"
      >
        Delete my account
      </button>
      <p role="alert" className="min-h-5 text-[15px] font-medium">
        {error}
      </p>
    </div>
  );
}

export function DeleteAccountScreen() {
  const me = useMe();
  let body;
  if (me.isPending) body = <p className="text-[14px] text-fg-muted" aria-busy="true">Loading</p>;
  else if (!me.data || me.data.birthYear == null)
    body = (
      <div className="flex flex-col gap-4">
        <Lede>Sign in to delete your account.</Lede>
        <Link to="/onboarding" className={action}>
          Sign in
        </Link>
      </div>
    );
  else body = <DeleteForm />;

  return (
    <Frame title="Delete account" back={<BackButton />}>
      <div className="absolute inset-0 overflow-y-auto px-4 py-6 lg:px-8 lg:py-10">{body}</div>
    </Frame>
  );
}
