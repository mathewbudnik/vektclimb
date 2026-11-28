// /privacy and /terms (readable signed out), and /agree: the one-time screen for a player who hasn't agreed to the current version.
import { Link, Navigate, useRouter } from '@tanstack/react-router';
import { TERMS_VERSION } from '@vekt/shared';
import { useState } from 'react';
import { Frame } from '../design/Frame';
import { BackButton } from '../screens/Settings';
import { acceptTerms, useMe, useRefreshMe } from '../session';
import { PRIVACY, TERMS, type LegalDoc } from './copy';

/** "28 November 2026" from the version date. */
const versionDate = new Date(`${TERMS_VERSION}T12:00:00Z`).toLocaleDateString('en-US', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <Frame title={doc.title} back={<BackButton />}>
      <article className="flex flex-col gap-6 px-4 py-6 lg:max-w-[720px] lg:px-8 lg:py-10">
        <header className="flex flex-col gap-2">
          <p className="text-[14px] text-fg-muted">Updated {versionDate}</p>
          <p className="text-[17px] leading-[1.5] lg:text-[18px]">{doc.intro}</p>
        </header>
        {doc.sections.map((s) => (
          <section key={s.head} className="flex flex-col gap-2 border-t border-hair-strong pt-3">
            <h2 className="text-[17px] font-semibold">{s.head}</h2>
            {s.body.map((p) => (
              <p key={p} className="max-w-[62ch] text-[16px] leading-[1.5]">
                {p}
              </p>
            ))}
          </section>
        ))}
      </article>
    </Frame>
  );
}

export const PrivacyScreen = () => <LegalPage doc={PRIVACY} />;
export const TermsScreen = () => <LegalPage doc={TERMS} />;

/** Links to both pages, for the sign-in screen, the profile step and Settings. */
export function LegalLinks({ className = '' }: { className?: string }) {
  return (
    <span className={className}>
      <Link to="/terms" className="font-semibold underline underline-offset-4">
        Terms
      </Link>{' '}
      and{' '}
      <Link to="/privacy" className="font-semibold underline underline-offset-4">
        Privacy Policy
      </Link>
    </span>
  );
}

export function AgreeScreen() {
  const me = useMe();
  const refresh = useRefreshMe();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Signed out: sign in first (onboarding asks for agreement there). Already agreed, or no profile yet: nothing to do here.
  if (me.isSuccess && !me.data) return <Navigate to="/onboarding" replace />;
  if (me.data && (me.data.termsAccepted || !me.data.profileComplete)) return <Navigate to="/" replace />;

  async function agree() {
    setBusy(true);
    setError('');
    try {
      await acceptTerms();
      await refresh();
      await router.navigate({ to: '/', replace: true });
    } catch {
      setError('Couldn’t save. Try again.');
      setBusy(false);
    }
  }

  return (
    <Frame title="VEKT">
      <div className="flex min-h-full flex-col justify-end gap-6 px-4 py-6 lg:max-w-[720px] lg:justify-center lg:px-8 lg:py-10">
        <h2 className="text-[44px] leading-[1] font-bold tracking-[-0.02em] lg:text-[72px]">New terms</h2>
        <p className="max-w-[38ch] text-[17px] leading-[1.4] lg:text-[20px]">
          VEKT now has <LegalLinks />. The short version: you’re 18 or older, you log honestly, and there’s no tolerance
          for abuse. We don’t sell your data or show ads.
        </p>
        <button type="button" disabled={busy || !me.data} onClick={() => void agree()} className="vekt-cta min-h-12 w-full text-[17px] lg:w-auto lg:self-start lg:px-8">
          Agree and continue
        </button>
        <p role="alert" className="min-h-5 text-[15px] font-medium">
          {error}
        </p>
      </div>
    </Frame>
  );
}
