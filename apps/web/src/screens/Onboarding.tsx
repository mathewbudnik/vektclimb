import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { ApiError, googleSignIn, previewSignIn, saveProfile, useMe, useProviders, useRefreshMe } from '../session';

type After = 'kaya' | 'howto-1' | 'howto-2' | 'howto-3';
type Step = 'signin' | 'profile' | After;
const ORDER: Step[] = ['signin', 'profile', 'kaya', 'howto-1', 'howto-2', 'howto-3'];

const HOWTO: Record<'howto-1' | 'howto-2' | 'howto-3', { head: string; body: string }> = {
  'howto-1': {
    head: 'LOG',
    body: 'Tap a wall on the MAP. Tap each climb you sent: once for a send, twice for a flash. Hit LOG once for the session.',
  },
  'howto-2': {
    head: 'HELD',
    body: 'Sends in your tier push your share of a wall. Top share holds it: HELD. Someone close behind: CONTESTED. Gone quiet: FADING.',
  },
  'howto-3': {
    head: 'NEW SET',
    body: 'When a wall is reset, control banks into permanent XP and a Set Banner. Your tier starts as BASE, provisional, until your climbs place you.',
  },
};

const input =
  'vekt-mono h-12 w-full border border-fg bg-bg px-3 text-[16px] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg';
const primary =
  'vekt-press vekt-display inline-flex h-12 items-center justify-center bg-fg px-5 text-[17px] tracking-[0.04em] text-bg disabled:opacity-50';
const secondary =
  'vekt-press vekt-display inline-flex h-12 items-center justify-center border border-fg px-5 text-[17px] tracking-[0.04em]';

/** Step counter, headline and plain copy, then the step's controls. */
function Panel({ step, head, children, lede }: { step: Step; head: string; lede: ReactNode; children?: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), [step]);
  const n = ORDER.indexOf(step) + 1;
  return (
    <div className="flex min-h-full flex-col justify-end gap-6 px-4 py-6 lg:max-w-[720px] lg:justify-center lg:px-8 lg:py-10">
      <p className="vekt-mono text-[12px] tracking-[0.08em] text-fg-muted">
        {String(n).padStart(2, '0')} // {String(ORDER.length).padStart(2, '0')}
      </p>
      <h2 ref={ref} tabIndex={-1} className="vekt-display text-[44px] uppercase outline-none lg:text-[72px]">
        {head}
      </h2>
      <p className="max-w-[38ch] text-[17px] leading-[1.4] lg:text-[20px]">{lede}</p>
      {children}
    </div>
  );
}

function FieldError({ id, children }: { id: string; children?: string }) {
  return (
    <p id={id} role="alert" className={`vekt-mono min-h-5 text-[12px] ${children ? 'border-l-2 border-vermilion pl-2' : ''}`}>
      {children}
    </p>
  );
}

const PREVIEW_ERRORS: Record<number, string> = {
  403: 'That key doesn’t match.',
  404: 'Preview sign-in is off.',
  429: 'Too many tries. Wait ten minutes.',
};
const NAME_RULE = '2–24 characters: letters, numbers, spaces, . _ -. Keep it clean.';

function SignIn() {
  const providers = useProviders();
  const refresh = useRefreshMe();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const errId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await previewSignIn(key, name);
      await refresh();
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setError(status === 400 ? NAME_RULE : (PREVIEW_ERRORS[status] ?? 'Sign-in failed. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  const p = providers.data;
  return (
    <Panel step="signin" head="SIGN IN" lede="Sign in to LOG climbs and hold walls.">
      {providers.isPending && <p className="vekt-mono text-[12px] text-fg-muted">CHECKING SIGN-IN</p>}
      {p?.google && (
        <button type="button" className={`${primary} self-start`} onClick={() => void googleSignIn()}>
          CONTINUE WITH GOOGLE
        </button>
      )}
      {p?.preview && (
        <form onSubmit={submit} className="flex max-w-[420px] flex-col gap-3 border-t border-hair pt-4" aria-label="Preview sign-in">
          <p className="vekt-mono text-[11px] tracking-[0.06em] text-fg-muted">PREVIEW // TESTERS WITH A KEY</p>
          <label className="flex flex-col gap-1">
            <span className="vekt-mono text-[11px] tracking-[0.06em]">KEY</span>
            <input
              className={input}
              type="password"
              autoComplete="off"
              required
              value={key}
              onChange={(e) => setKey(e.target.value)}
              aria-describedby={errId}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="vekt-mono text-[11px] tracking-[0.06em]">NAME</span>
            <input
              className={input}
              autoComplete="nickname"
              required
              minLength={2}
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-describedby={errId}
            />
          </label>
          <FieldError id={errId}>{error}</FieldError>
          <button type="submit" disabled={busy} className={`${primary} self-start`}>
            SIGN IN
          </button>
        </form>
      )}
      {p && !p.google && !p.preview && (
        <p className="vekt-mono text-[12px] tracking-[0.06em] text-fg-muted">SIGN-IN ISN’T OPEN YET</p>
      )}
      {providers.isError && <p className="vekt-mono text-[12px] text-fg-muted">SIGNAL LOST // RELOAD TO RETRY</p>}
    </Panel>
  );
}

function ProfileStep({ initialName, onDone }: { initialName: string; onDone: () => void }) {
  const refresh = useRefreshMe();
  const [name, setName] = useState(initialName);
  const [year, setYear] = useState('');
  const [errors, setErrors] = useState<{ displayName?: string; birthYear?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const nameErr = useId();
  const yearErr = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const y = Number(year);
    if (!/^\d{4}$/.test(year)) return setErrors({ birthYear: 'Enter a four-digit year.' });
    setBusy(true);
    setErrors({});
    try {
      await saveProfile(name, y);
      await refresh();
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.field === 'birthYear') {
        setErrors({ birthYear: err.code === 'too_young' ? 'VEKT is for climbers 13 and up.' : 'Enter a real four-digit year.' });
      } else if (err instanceof ApiError && err.field === 'displayName') {
        setErrors({ displayName: NAME_RULE });
      } else {
        setErrors({ form: 'Couldn’t save. Try again.' });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      step="profile"
      head="PROFILE"
      lede="Your name shows on walls you hold. We keep your birth year only, to check you’re 13 or older."
    >
      <form onSubmit={submit} className="flex max-w-[420px] flex-col gap-3" aria-label="Profile">
        <label className="flex flex-col gap-1">
          <span className="vekt-mono text-[11px] tracking-[0.06em]">DISPLAY NAME</span>
          <input
            className={input}
            autoComplete="nickname"
            required
            minLength={2}
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={Boolean(errors.displayName)}
            aria-describedby={nameErr}
          />
        </label>
        <FieldError id={nameErr}>{errors.displayName}</FieldError>
        <label className="flex flex-col gap-1">
          <span className="vekt-mono text-[11px] tracking-[0.06em]">BIRTH YEAR</span>
          <input
            className={input}
            inputMode="numeric"
            autoComplete="bday-year"
            placeholder="YYYY"
            required
            maxLength={4}
            value={year}
            onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
            aria-invalid={Boolean(errors.birthYear)}
            aria-describedby={yearErr}
          />
        </label>
        <FieldError id={yearErr}>{errors.birthYear ?? errors.form}</FieldError>
        <button type="submit" disabled={busy} className={`${primary} self-start`}>
          SAVE
        </button>
      </form>
    </Panel>
  );
}

/** Sign in → profile (13+) → optional Kaya link → three how-to panels → MAP. */
export function OnboardingScreen() {
  const me = useMe();
  const navigate = useNavigate();
  const [after, setAfter] = useState<After>('kaya');

  let body: ReactNode;
  if (me.isPending) {
    body = <p className="vekt-mono px-4 py-6 text-[12px] tracking-[0.06em] text-fg-muted lg:px-8">CHECKING SESSION</p>;
  } else if (!me.data) {
    body = <SignIn />;
  } else if (!me.data.profileComplete) {
    // displayName is '' until a moderated name exists, so a provider's real name is never prefilled.
    body = <ProfileStep initialName={me.data.displayName} onDone={() => setAfter('kaya')} />;
  } else if (after === 'kaya') {
    body = (
      <Panel
        step="kaya"
        head="KAYA"
        lede="Link your Kaya account and your past sends count toward placing your tier. Optional; you can do it later from PROFILE."
      >
        <div className="flex flex-wrap gap-3">
          <Link to="/link-kaya" className={primary}>
            LINK KAYA
          </Link>
          <button type="button" className={secondary} onClick={() => setAfter('howto-1')}>
            SKIP
          </button>
        </div>
      </Panel>
    );
  } else {
    const h = HOWTO[after];
    const next = ({ 'howto-1': 'howto-2', 'howto-2': 'howto-3' } as const)[after as 'howto-1' | 'howto-2'];
    body = (
      <Panel step={after} head={h.head} lede={h.body}>
        {next ? (
          <button type="button" className={`${primary} self-start`} onClick={() => setAfter(next)}>
            NEXT
          </button>
        ) : (
          <button type="button" className={`${primary} self-start`} onClick={() => void navigate({ to: '/' })}>
            OPEN MAP
          </button>
        )}
      </Panel>
    );
  }

  return <Frame title="VEKT">{body}</Frame>;
}

/** Placeholder until Kaya linking ships. */
export function LinkKayaScreen() {
  return (
    <Frame title="KAYA">
      <div className="flex min-h-full flex-col justify-end gap-4 px-4 py-6 lg:justify-center lg:px-8 lg:py-10">
        <p className="vekt-mono text-[12px] tracking-[0.08em] text-fg-muted">KAYA LINK // NOT OPEN YET</p>
        <p className="max-w-[34ch] text-[17px] leading-[1.4] lg:text-[20px]">
          Linking Kaya isn’t open yet. Your VEKT logs count on their own.
        </p>
        <Link to="/" className={`${primary} self-start`}>
          OPEN MAP
        </Link>
      </div>
    </Frame>
  );
}
