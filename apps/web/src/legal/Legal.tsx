// /privacy and /terms (readable signed out), and /agree: the one-time screen for a player who hasn't agreed to the current version.
// Plain dark pages (settings/PlainPage.tsx); the settings sheet shows the same text inside itself (LegalBody).
import { Link, Navigate, useRouter } from '@tanstack/react-router';
import { TERMS_VERSION } from '@vekt/shared';
import { useState } from 'react';
import { haptics } from '../design/haptics';
import { mapFirstOn } from '../map/mapFirst';
import { PlainPage } from '../settings/PlainPage';
import { FillButton } from '../settings/rows';
import { acceptTerms, useMe, useRefreshMe } from '../session';
import { PRIVACY, TERMS, type LegalDoc } from './copy';

/** "28 November 2026" from the version date. */
export const versionDate = new Date(`${TERMS_VERSION}T12:00:00Z`).toLocaleDateString('en-US', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** The document's text: the date, the intro, then each section. `inSheet` sets the heads one level down (the sheet has its own h2). */
export function LegalBody({ doc, inSheet = false }: { doc: LegalDoc; inSheet?: boolean }) {
  const Head = inSheet ? 'h3' : 'h2';
  return (
    <article className={`flex flex-col gap-6 ${inSheet ? 'px-5 pt-3 pb-6' : ''}`}>
      <header className="flex flex-col gap-2">
        <p className="type-caption text-[#8E8D95]">Updated {versionDate}</p>
        <p className="text-[17px] leading-[1.5]">{doc.intro}</p>
      </header>
      {doc.sections.map((s) => (
        <section key={s.head} className="flex flex-col gap-2">
          <Head className="text-[17px] font-semibold">{s.head}</Head>
          {s.body.map((p) => (
            <p key={p} className="max-w-[62ch] text-[16px] leading-[1.5] text-[#D9D8DE]">
              {p}
            </p>
          ))}
        </section>
      ))}
    </article>
  );
}

function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <PlainPage title={doc.title}>
      <LegalBody doc={doc} />
    </PlainPage>
  );
}

export const PrivacyScreen = () => <LegalPage doc={PRIVACY} />;
export const TermsScreen = () => <LegalPage doc={TERMS} />;

/**
 * Links to both pages, for the sign-in screen, the profile step and the new-terms gate. With the map-first switch on
 * there is no underlined text: the links are white semibold words in dimmer text.
 */
export function LegalLinks({ className = '' }: { className?: string }) {
  const link = mapFirstOn() ? 'font-semibold text-white no-underline' : 'font-semibold underline underline-offset-4';
  return (
    <span className={className}>
      <Link to="/terms" className={link}>
        Terms
      </Link>{' '}
      and{' '}
      <Link to="/privacy" className={link}>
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
      haptics.selectionChanged();
      await refresh();
      await router.navigate({ to: '/', replace: true });
    } catch {
      setError('Couldn’t save. Try again.');
      setBusy(false);
    }
  }

  // A gate, not a page you opened: no Back (it would only come back here).
  return (
    <PlainPage title="New terms" back={false}>
      <p className={`max-w-[38ch] text-[17px] leading-[1.45] ${mapFirstOn() ? 'text-[#D9D8DE]' : ''}`}>
        VEKT now has <LegalLinks />. The short version: you’re 18 or older, you log honestly, and there’s no tolerance for abuse. We don’t sell your
        data or show ads.
      </p>
      <FillButton disabled={busy || !me.data} onTap={() => void agree()} name="agree" className="w-full lg:w-auto lg:self-start">
        Agree and continue
      </FillButton>
      <p role="alert" className="min-h-5 text-[15px] font-medium">
        {error}
      </p>
    </PlainPage>
  );
}
