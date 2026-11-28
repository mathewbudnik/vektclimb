import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { Icon, type IconName } from '../design/icons';
import { LegalLinks } from '../legal/Legal';
import { ApiError, googleSignIn, previewSignIn, saveProfile, useMe, useProviders, useRefreshMe } from '../session';

// Kaya linking isn't open (KAYA_IMPORT_ENABLED is off), so onboarding doesn't offer it: no promise it can't keep.
type After = 'howto-1' | 'howto-2' | 'howto-3';
type Step = 'signin' | 'profile' | After;
const ORDER: Step[] = ['signin', 'profile', 'howto-1', 'howto-2', 'howto-3'];

/** The game in three plain panels (playtest 27 Nov #8): what you do, what it wins, who you play with. */
const HOWTO: Record<After, { head: string; body: string; icon: IconName }> = {
  'howto-1': {
    head: 'Log your sends',
    body: 'Tap a wall on the map, then tap each climb you sent: once for a send, twice for a flash. One Log saves the session.',
    icon: 'send',
  },
  'howto-2': {
    head: 'Take walls',
    body: 'Your sends score on the wall. Score the most this month and the wall is yours, in your colour. Swords mean someone is one send from taking it.',
    icon: 'map',
  },
  'howto-3': {
    head: 'Play every week',
    body: 'Your sends earn veks in a weekly division: finish near the top to move up a floor. Join a crew to hold whole sections together. Bounties pay extra XP on marked walls.',
    icon: 'divisions',
  },
};

const input =
  'h-12 w-full rounded-none border-0 border-b border-fg bg-transparent px-0 text-[17px] text-fg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg';
/** The step's one main action: the tactile primary button, full width on a phone. */
const primary = 'vekt-cta min-h-12 w-full text-[17px] lg:w-auto lg:self-start lg:px-8';
/** A quiet second action: underlined text, 44 px tall. */
const action =
  'vekt-press inline-flex min-h-11 items-center self-start text-[17px] font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-50';
const label = 'text-[14px] text-fg-muted';

/** Step counter, headline and plain copy, then the step's controls. */
function Panel({ step, head, children, lede, icon }: { step: Step; head: string; lede: ReactNode; children?: ReactNode; icon?: IconName }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), [step]);
  const n = ORDER.indexOf(step) + 1;
  return (
    <div className="flex min-h-full flex-col justify-end gap-6 px-4 py-6 lg:max-w-[720px] lg:justify-center lg:px-8 lg:py-10">
      <div className="flex items-center gap-3">
        <div data-onboarding-progress aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-hair lg:max-w-[320px]">
          <div className="h-full rounded-full bg-indigo transition-[width] duration-300" style={{ width: `${(n / ORDER.length) * 100}%` }} />
        </div>
        <p className="shrink-0 text-[14px] text-fg-muted tabular-nums">
          Step {n} of {ORDER.length}
        </p>
      </div>
      {icon && (
        <div aria-hidden className="flex size-20 items-center justify-center rounded-2xl bg-indigo/10 text-indigo">
          <Icon name={icon} className="size-11" fillOpacity={0.3} />
        </div>
      )}
      <h2 ref={ref} tabIndex={-1} className="text-[44px] leading-[1] font-bold tracking-[-0.02em] outline-none lg:text-[72px]">
        {head}
      </h2>
      <p className="max-w-[38ch] text-[17px] leading-[1.4] lg:text-[20px]">{lede}</p>
      {children}
    </div>
  );
}

function FieldError({ id, children }: { id: string; children?: string }) {
  return (
    <p id={id} role="alert" className="min-h-5 text-[15px] font-medium">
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
    <Panel step="signin" head="Sign in" lede="Sign in to log climbs and hold walls.">
      {providers.isPending && <p className={label}>Checking sign-in</p>}
      {p?.google && (
        <button type="button" className={primary} onClick={() => void googleSignIn()}>
          Continue with Google
        </button>
      )}
      {p?.preview && (
        <form onSubmit={submit} className="flex max-w-[420px] flex-col gap-3 border-t border-hair pt-4" aria-label="Preview sign-in">
          <p className={label}>Preview sign-in, for testers with a key.</p>
          <label className="flex flex-col gap-1">
            <span className={label}>Key</span>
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
            <span className={label}>Name</span>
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
          <button type="submit" disabled={busy} className={primary}>
            Sign in
          </button>
        </form>
      )}
      {p && !p.google && !p.preview && (
        <p className={label}>Sign-in isn’t open yet.</p>
      )}
      {providers.isError && <p className={label}>Couldn’t reach sign-in. Reload to try again.</p>}
      <p className={label}>
        Read VEKT’s <LegalLinks />.
      </p>
    </Panel>
  );
}

function ProfileStep({
  initialName,
  initialYear,
  lede = 'Your name shows on walls you hold. We keep your birth year only, to check you’re 18 or older.',
  askTerms = false,
  onDone,
}: {
  initialName: string;
  initialYear?: number | null;
  lede?: string;
  /** Show the required agree checkbox: the player hasn't agreed to the current terms yet. */
  askTerms?: boolean;
  onDone: () => void;
}) {
  const refresh = useRefreshMe();
  const [name, setName] = useState(initialName);
  const [year, setYear] = useState(initialYear == null ? '' : String(initialYear));
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<{ displayName?: string; birthYear?: string; terms?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const nameErr = useId();
  const yearErr = useId();
  const termsErr = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const y = Number(year);
    if (!/^\d{4}$/.test(year)) return setErrors({ birthYear: 'Enter a four-digit year.' });
    if (askTerms && !agreed) return setErrors({ terms: 'Agree to the Terms and Privacy Policy to continue.' });
    setBusy(true);
    setErrors({});
    try {
      await saveProfile(name, y, askTerms ? true : undefined);
      await refresh();
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.field === 'birthYear') {
        setErrors({ birthYear: err.code === 'too_young' ? 'VEKT is for climbers 18 and up.' : 'Enter a real four-digit year.' });
      } else if (err instanceof ApiError && err.field === 'displayName') {
        setErrors({ displayName: NAME_RULE });
      } else if (err instanceof ApiError && err.code === 'suspended') {
        setErrors({ displayName: 'You can’t change your name right now.' });
      } else {
        setErrors({ form: 'Couldn’t save. Try again.' });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel step="profile" head="Profile" lede={lede}>
      <form onSubmit={submit} className="flex max-w-[420px] flex-col gap-3" aria-label="Profile">
        <label className="flex flex-col gap-1">
          <span className={label}>Display name</span>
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
          <span className={label}>Birth year</span>
          <input
            className={input}
            inputMode="numeric"
            autoComplete="bday-year"
            placeholder="e.g. 1994"
            required
            maxLength={4}
            value={year}
            onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
            aria-invalid={Boolean(errors.birthYear)}
            aria-describedby={yearErr}
          />
        </label>
        <FieldError id={yearErr}>{errors.birthYear}</FieldError>
        {askTerms && (
          <>
            <label className="flex min-h-11 items-start gap-3 text-[16px] leading-[1.4]">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                aria-invalid={Boolean(errors.terms)}
                aria-describedby={termsErr}
                className="mt-0.5 size-5 shrink-0 accent-indigo"
              />
              <span>
                I’m 18 or older and agree to the <LegalLinks />, including no tolerance for abusive names or content.
              </span>
            </label>
            <FieldError id={termsErr}>{errors.terms}</FieldError>
          </>
        )}
        {errors.form && <FieldError id={`${yearErr}-form`}>{errors.form}</FieldError>}
        <button type="submit" disabled={busy} className={primary}>
          Save
        </button>
      </form>
    </Panel>
  );
}

/** Sign in → profile (18+) → three how-to panels → MAP. */
export function OnboardingScreen() {
  const me = useMe();
  const navigate = useNavigate();
  const [after, setAfter] = useState<After>('howto-1');

  let body: ReactNode;
  if (me.isPending) {
    body = <p className={`${label} px-4 py-6 lg:px-8`}>Checking your session</p>;
  } else if (!me.data) {
    body = <SignIn />;
  } else if (!me.data.profileComplete) {
    // displayName is '' until a moderated name exists, so a provider's real name is never prefilled.
    body = <ProfileStep initialName={me.data.displayName} askTerms={!me.data.termsAccepted} onDone={() => setAfter('howto-1')} />;
  } else if (me.data.nameReset) {
    // The owner removed the name: start blank, keep the birth year, and go back to the map after.
    body = (
      <ProfileStep
        key="name-reset"
        initialName=""
        initialYear={me.data.birthYear}
        lede="Pick a new name."
        onDone={() => void navigate({ to: '/', replace: true })}
      />
    );
  } else {
    const h = HOWTO[after];
    const next = ({ 'howto-1': 'howto-2', 'howto-2': 'howto-3' } as const)[after as 'howto-1' | 'howto-2'];
    body = (
      <Panel step={after} head={h.head} lede={h.body} icon={h.icon}>
        {next ? (
          <div className="flex flex-col gap-1 lg:flex-row lg:items-center lg:gap-6">
            <button type="button" className={primary} onClick={() => setAfter(next)}>
              Next
            </button>
            <button type="button" className={`${action} max-lg:self-center`} onClick={() => void navigate({ to: '/' })}>
              Skip to the map
            </button>
          </div>
        ) : (
          <button type="button" className={primary} onClick={() => void navigate({ to: '/' })}>
            Open the map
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
    <Frame title="Kaya">
      <div className="flex min-h-full flex-col justify-end gap-4 px-4 py-6 lg:justify-center lg:px-8 lg:py-10">
        <p className="max-w-[34ch] text-[17px] leading-[1.4] lg:text-[20px]">
          Linking Kaya isn’t open yet. Your VEKT logs count on their own.
        </p>
        <Link to="/" className={action}>
          Open the map
        </Link>
      </div>
    </Frame>
  );
}
