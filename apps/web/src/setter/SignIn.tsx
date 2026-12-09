// /setter: sign in with an emailed code, then pick a gym. Only people a gym's admin has added get past this screen.
import { Link, Navigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { pill } from '../design/pill';
import { ApiError, devSignIn, sendEmailCode, signInWithCode, useProviders } from '../session';
import { useSetterMe } from './api';
import { Note, SetterShell, primary } from './SetterShell';

const field = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-3 text-[16px] outline-none focus:border-fg';

const TEST_ACCOUNTS = [
  { email: 'sam.setter@vekt.test', label: 'Sam (admin)' },
  { email: 'jo.setter@vekt.test', label: 'Jo (setter)' },
];

/** Local test servers only: sign in by email, no code. */
function DevSignInForm() {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Test server: sign straight in as the first test account (the admin); the buttons below switch accounts.
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current) return;
    auto.current = true;
    void go(TEST_ACCOUNTS[0]!.email);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const go = async (address: string) => {
    setBusy(true);
    setError(null);
    try {
      await devSignIn(address.trim());
      await qc.invalidateQueries({ queryKey: ['setter'] });
    } catch {
      setError('That email didn’t work. Check it and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-[400px] flex-col gap-4 px-4 py-8">
      <p className="text-[15px] text-fg-muted">Test server: no code needed.</p>
      <div className="flex flex-col gap-2">
        {TEST_ACCOUNTS.map((a) => (
          <button key={a.email} type="button" className={primary} disabled={busy} onClick={() => go(a.email)}>
            Sign in as {a.label}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void go(email);
        }}
        className="flex flex-col gap-3"
      >
        <label className="flex flex-col gap-1 text-[15px] font-semibold">
          Or another email
          <input className={field} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <button type="submit" className={pill} disabled={busy || !email.includes('@')}>
          Sign in
        </button>
      </form>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </div>
  );
}

function SignInForm() {
  const providers = useProviders();
  if (providers.data?.devSignIn) return <DevSignInForm />;
  return <CodeSignInForm />;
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
            <li key={g.slug}>
              <Link to="/setter/$gym" params={{ gym: g.slug }} className="flex min-h-14 items-center justify-between px-4 text-[17px] font-semibold lg:px-8">
                {g.name}
                <span className="text-[13px] font-normal text-fg-muted">{g.role === 'admin' ? 'Admin' : 'Setter'}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SetterShell>
  );
}
