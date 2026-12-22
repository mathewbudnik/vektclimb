// /setter: sign in with Google or an emailed code (whichever the server has on), then pick a gym. Only people a gym's admin has added get past this screen.
import { Link, Navigate, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError, googleSignIn, sendEmailCode, signInWithCode, useProviders } from '../session';
import { TestSignIn } from '../TestSignIn';
import { useSetterMe } from './api';
import { RemixIcon } from '../design/remixIcons';
import { fieldInput } from '../design/field';
import { Note, SetterShell, primary, secondary } from './SetterShell';

/** The app's one text field (design/field.ts); the label around it is semibold, the words in it are not. */
const field = `${fieldInput} font-normal`;

const TEST_ACCOUNTS = [
  { email: 'sam.setter@vekt.test', label: 'Sam (admin)' },
  { email: 'jo.setter@vekt.test', label: 'Jo (setter)' },
];

/** Test servers only: sign in as a test account, no code. */
function DevSignInForm() {
  const qc = useQueryClient();
  return (
    <div className="mx-auto max-w-[400px] px-4 py-8">
      <TestSignIn
        accounts={TEST_ACCOUNTS}
        autoFirst
        onSignedIn={() => qc.invalidateQueries({ queryKey: ['setter'] })}
        styles={{ button: primary, secondary, input: field, label: 'text-[15px] text-fg-muted', error: 'text-[15px] text-ink-vermilion-text' }}
      />
    </div>
  );
}

export function SignInForm({ next }: { next?: string }) {
  const providers = useProviders();
  if (providers.data?.devSignIn) return <DevSignInForm />;
  // Emailed codes are off on the live site (no email sender yet), so Google is the way in there.
  if (providers.data?.google && !providers.data.emailOtp) return <GoogleSignInForm next={next} />;
  return <CodeSignInForm />;
}

function GoogleSignInForm({ next }: { next?: string }) {
  return (
    <div className="mx-auto flex max-w-[400px] flex-col gap-4 px-4 py-8">
      <p className="text-[15px] text-fg-muted">For route setters. Your head setter adds you by email. Sign in with the Google account for that email.</p>
      <button type="button" className={primary} onClick={() => void googleSignIn(next ?? '/setter')}>
        Continue with Google
      </button>
    </div>
  );
}

function CodeSignInForm() {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await sendEmailCode(email.trim());
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? 'Too many tries. Wait a minute and try again.' : 'That email didn’t work. Check it and try again.');
    } finally {
      setBusy(false);
    }
  };
  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInWithCode(email.trim(), code.trim());
      await qc.invalidateQueries({ queryKey: ['setter'] });
    } catch {
      setError('That code didn’t match. Check the latest email and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-[400px] flex-col gap-4 px-4 py-8">
      <p className="text-[15px] text-fg-muted">For route setters. Your head setter adds you by email.</p>
      {!sent ? (
        <form onSubmit={send} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-[15px] font-semibold">
            Email
            <input className={field} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button type="submit" className={primary} disabled={busy || !email.includes('@')}>
            Email me a code
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="flex flex-col gap-3">
          <p className="text-[15px]">We sent a 6-digit code to {email}.</p>
          <label className="flex flex-col gap-1 text-[15px] font-semibold">
            Code
            <input
              className={field}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <button type="submit" className={primary} disabled={busy || code.length !== 6}>
            Sign in
          </button>
          <button type="button" className={secondary} onClick={() => setSent(false)}>
            Use another email
          </button>
        </form>
      )}
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </div>
  );
}

export function SetterHome() {
  const me = useSetterMe();
  const { next } = useSearch({ strict: false }) as { next?: string };
  if (me.isPending) return <SetterShell title="VEKT Setter"><Note>Loading…</Note></SetterShell>;
  if (me.isError) return <SetterShell title="VEKT Setter"><Note>Couldn’t reach VEKT. Check your connection and reload.</Note></SetterShell>;
  if (!me.data) return <SetterShell title="Sign in"><SignInForm next={next} /></SetterShell>;
  // Signed in with a code or a test account here: on to the page that was asked for (href, with its search, wins over to).
  if (next) return <Navigate to="/setter" href={next} replace />;
  const gyms = me.data.gyms;
  if (gyms.length === 1) return <Navigate to="/setter/$gym" params={{ gym: gyms[0]!.slug }} replace />;
  return (
    <SetterShell title="Gyms">
      {gyms.length === 0 ? (
        <Note>{me.data.email} isn’t on a gym’s setting team yet. Ask your head setter to add you.</Note>
      ) : (
        <ul className="mx-4 overflow-hidden rounded-[14px] bg-white/[0.06] lg:mx-8 [&>*+*]:border-t [&>*+*]:border-white/[0.08]">
          {gyms.map((g) => (
            <li key={g.slug}>
              <Link to="/setter/$gym" params={{ gym: g.slug }} className="flex h-[54px] items-center gap-3 px-4 text-[16px] font-semibold active:bg-white/[0.05]">
                <span className="flex-1">{g.name}</span>
                <span className="text-[15px] font-normal text-fg-muted">{g.role === 'admin' ? 'Admin' : 'Setter'}</span>
                <RemixIcon name="arrowRightS" className="size-5 text-fg-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SetterShell>
  );
}
