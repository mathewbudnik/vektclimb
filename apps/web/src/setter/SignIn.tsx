// /setter: sign in with Google or an emailed code (whichever the server has on), then pick a gym. Only people a gym's admin has added get past this screen.
import { Link, Navigate, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { pill } from '../design/pill';
import { ApiError, googleSignIn, sendEmailCode, signInWithCode, useProviders } from '../session';
import { TestSignIn } from '../TestSignIn';
import { realGymSlug, type SetterMe } from '@vekt/shared';
import { call, useSetterMe } from './api';
import { Note, SetterShell, primary } from './SetterShell';

const field = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-3 text-[16px] outline-none focus:border-fg';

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
        styles={{ button: primary, secondary: pill, input: field, label: 'text-[15px] text-fg-muted', error: 'text-[15px] text-ink-vermilion-text' }}
      />
    </div>
  );
}

export function SignInForm() {
  const providers = useProviders();
  if (providers.data?.devSignIn) return <DevSignInForm />;
  // Emailed codes are off on the live site (no email sender yet), so Google is the way in there.
  if (providers.data?.google && !providers.data.emailOtp) return <GoogleSignInForm />;
  return <CodeSignInForm />;
}

function GoogleSignInForm() {
  return (
    <div className="mx-auto flex max-w-[400px] flex-col gap-4 px-4 py-8">
      <p className="text-[15px] text-fg-muted">For route setters. Your head setter adds you by email. Sign in with the Google account for that email.</p>
      <button type="button" className={primary} onClick={() => void googleSignIn('/setter')}>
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
          <button type="button" className={pill} onClick={() => setSent(false)}>
            Use another email
          </button>
        </form>
      )}
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </div>
  );
}

type GymEntry = SetterMe['gyms'][number];
const card = 'flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left text-[17px] font-semibold lg:px-8';
const roleOf = (g: GymEntry) => <span className="shrink-0 text-[13px] font-normal text-fg-muted">{g.role === 'admin' ? 'Admin' : 'Setter'}</span>;

function GymCard({ gym }: { gym: GymEntry }) {
  return (
    <Link to="/setter/$gym" params={{ gym: gym.slug }} className={card}>
      {gym.name}
      {roleOf(gym)}
    </Link>
  );
}

/** A gym's practice copy: its own card. The copy is made the first time anyone on the team opens it. */
function PracticeCard({ gym }: { gym: GymEntry }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const open = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await call('POST', `/gyms/${realGymSlug(gym.slug)}/practice`, {});
      await navigate({ to: '/setter/$gym', params: { gym: gym.slug } });
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  return (
    <button type="button" data-practice-card className={`${card} py-2`} disabled={busy} onClick={() => void open()}>
      <span className="flex min-w-0 flex-col">
        {gym.name}
        <span className="text-[13px] font-normal text-fg-muted" role={failed ? 'alert' : undefined}>
          {failed ? 'That didn’t open. Tap to try again.' : busy ? 'Opening…' : 'Try anything. Nothing here reaches climbers.'}
        </span>
      </span>
      {roleOf(gym)}
    </button>
  );
}

export function SetterHome() {
  const me = useSetterMe();
  if (me.isPending) return <SetterShell title="VEKT Setter"><Note>Loading…</Note></SetterShell>;
  if (me.isError) return <SetterShell title="VEKT Setter"><Note>Couldn’t reach VEKT. Check your connection and reload.</Note></SetterShell>;
  if (!me.data) return <SetterShell title="Sign in"><SignInForm /></SetterShell>;
  const gyms = me.data.gyms;
  if (gyms.length === 1) return <Navigate to="/setter/$gym" params={{ gym: gyms[0]!.slug }} replace />;
  return (
    <SetterShell title="Gyms">
      {gyms.length === 0 ? (
        <Note>{me.data.email} isn’t on a gym’s setting team yet. Ask your head setter to add you.</Note>
      ) : (
        <ul className="divide-y divide-hair">
          {gyms.map((g) => (
            <li key={g.slug}>{g.practice ? <PracticeCard gym={g} /> : <GymCard gym={g} />}</li>
          ))}
        </ul>
      )}
    </SetterShell>
  );
}
