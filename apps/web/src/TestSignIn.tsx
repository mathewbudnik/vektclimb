// Test servers only (providers.devSignIn): sign in as a test account with no email code. Local dev servers let any
// email in; the staging test site wants its passcode and @vekt.test emails, and the passcode is kept on this
// device so it is typed once.
import { useEffect, useRef, useState } from 'react';
import { ApiError, devSignIn } from './session';

export type TestAccount = { email: string; label: string };

const PASSCODE_KEY = 'vekt.testPasscode';

function readPasscode(): string | undefined {
  try {
    return localStorage.getItem(PASSCODE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function keepPasscode(passcode: string) {
  try {
    localStorage.setItem(PASSCODE_KEY, passcode);
  } catch {
    // Private mode: the passcode is asked again next visit.
  }
}

export function TestSignIn({
  accounts,
  onSignedIn,
  autoFirst = false,
  styles,
}: {
  accounts: TestAccount[];
  onSignedIn: () => Promise<unknown>;
  /** Sign straight in as the first account on mount (the setter screen's admin). */
  autoFirst?: boolean;
  styles: { button: string; secondary: string; input: string; label: string; error: string };
}) {
  const [email, setEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [needPasscode, setNeedPasscode] = useState(false);
  const [pending, setPending] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const go = async (address: string, code = readPasscode()) => {
    setBusy(true);
    setError(undefined);
    setPending(address);
    try {
      await devSignIn(address.trim(), code);
      if (code) keepPasscode(code);
      await onSignedIn();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'wrong_passcode') {
        setError(needPasscode || code ? 'That passcode didn’t work.' : undefined);
        setNeedPasscode(true);
      } else if (err instanceof ApiError && err.code === 'test_accounts_only') {
        setError('Only @vekt.test test accounts work here.');
      } else {
        setError('That email didn’t work. Check it and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const auto = useRef(false);
  useEffect(() => {
    if (!autoFirst || auto.current) return;
    auto.current = true;
    void go(accounts[0]!.email);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (needPasscode) {
    return (
      <form
        className="flex max-w-[420px] flex-col gap-3"
        aria-label="Test passcode"
        onSubmit={(e) => {
          e.preventDefault();
          void go(pending ?? accounts[0]!.email, passcode.trim());
        }}
      >
        <p className={styles.label}>Test site. Enter the passcode once; this phone remembers it.</p>
        <label className="flex flex-col gap-1">
          <span className={styles.label}>Passcode</span>
          <input className={styles.input} type="password" autoComplete="off" required value={passcode} onChange={(e) => setPasscode(e.target.value)} />
        </label>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" className={styles.button} disabled={busy || !passcode.trim()}>
          Continue
        </button>
      </form>
    );
  }

  return (
    <div className="flex max-w-[420px] flex-col gap-4" aria-label="Test sign-in">
      <p className={styles.label}>Test site: pick a test account. The first sign-in on a phone may ask for the test passcode.</p>
      <div className="flex flex-col gap-2">
        {accounts.map((a) => (
          <button key={a.email} type="button" className={styles.button} disabled={busy} onClick={() => void go(a.email)}>
            Sign in as {a.label}
          </button>
        ))}
      </div>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void go(email);
        }}
      >
        <label className="flex flex-col gap-1">
          <span className={styles.label}>Or another test email</span>
          <input className={styles.input} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <button type="submit" className={styles.secondary} disabled={busy || !email.includes('@')}>
          Sign in
        </button>
      </form>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
  );
}
