import { PLAYABLE_GYMS, isGymSlug, type GymSlug } from '@vekt/shared';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BrandMark } from '../design/BrandMark';
import { Frame } from '../design/Frame';
import { gymFromUrl, useGym } from '../gym/GymContext';
import { readGym, writeWelcomed } from '../gym/storage';
import { useGameOn } from '../gym/useGameOn';
import { Icon, type IconName } from '../design/icons';
import { LegalLinks } from '../legal/Legal';
import { TestSignIn, type TestAccount } from '../TestSignIn';
import { isNative } from '../native/platform';
import { NATIVE_GOOGLE_READY, visibleProviders } from '../native/social';
import {
  ApiError,
  googleSignIn,
  nativeSocialSignIn,
  postHomeGym,
  previewSignIn,
  saveProfile,
  sendEmailCode,
  signInWithCode,
  useMe,
  useProviders,
  useRefreshMe,
} from '../session';

// Kaya linking isn't open (KAYA_IMPORT_ENABLED is off), so onboarding doesn't offer it: no promise it can't keep.
type After = 'howto-1' | 'howto-2' | 'howto-3';
type Step = 'gym' | 'signin' | 'profile' | After;
const STEPS: Step[] = ['signin', 'profile', 'howto-1', 'howto-2', 'howto-3'];
/** The steps this visit goes through: the gym step leads only when no gym was remembered. */
const StepsContext = createContext<Step[]>(STEPS);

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
    body: 'Your sends earn XP in a weekly division: finish near the top to move up a floor. Join a crew to hold whole walls together. Bounties pay extra XP on marked walls.',
    icon: 'divisions',
  },
};

/** With the game off the last two panels say what the app still does: no walls, divisions, crews or XP. */
export const howto = (game: boolean): Record<After, { head: string; body: string; icon: IconName }> =>
  game
    ? HOWTO
    : {
        ...HOWTO,
        'howto-2': {
          head: 'See your progress',
          body: 'Every climb you log is kept. Your grades and sessions are on You.',
          icon: 'map',
        },
        'howto-3': {
          head: 'Climb with friends',
          body: 'Follow friends to see their sessions in your feed. You can keep any of your own sessions private.',
          icon: 'crew',
        },
      };

/** The sign-in step's line: the walls part belongs to the territory game. */
export const signInLede = (game: boolean) => (game ? 'Sign in to log climbs and hold walls.' : 'Sign in to log climbs and keep your sessions.');

/** The profile step's line about the name and birth year. */
export const profileLede = (game: boolean) =>
  `${game ? 'Your name shows on walls you hold.' : 'Your name shows on your profile and sessions.'} We keep your birth year only, to check you’re 18 or older.`;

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
  const order = useContext(StepsContext);
  const n = order.indexOf(step) + 1;
  return (
    <div className="flex min-h-full flex-col justify-start gap-6 px-4 pt-4 lg:max-w-[720px] lg:justify-center lg:px-8 lg:py-10">
      <div className="flex items-center gap-3">
        <div data-onboarding-progress aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-hair lg:max-w-[320px]">
          <div className="h-full rounded-full bg-bar transition-[width] duration-300" style={{ width: `${(n / order.length) * 100}%` }} />
        </div>
        <p className="shrink-0 text-[14px] text-fg-muted tabular-nums">
          Step {n} of {order.length}
        </p>
      </div>
      {icon && (
        <div aria-hidden className="flex size-20 items-center justify-center rounded-2xl bg-indigo/10 text-yours">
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

/** The step's main action, pinned above the safe area on a phone. */
function ActionBar({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`sticky bottom-0 mt-auto bg-bg pt-3 pb-[max(env(safe-area-inset-bottom),1rem)] lg:static lg:mt-0 lg:p-0 ${className}`}>{children}</div>
  );
}

function GymStep({ onPicked }: { onPicked: () => void }) {
  const { setGym } = useGym();
  const me = useMe();
  const choose = (slug: GymSlug) => {
    setGym(slug);
    if (me.data) void postHomeGym(slug).catch(() => {});
    onPicked();
  };
  return (
    <Panel step="gym" head="Your gym" lede="Which gym do you climb at?">
      <ul className="flex max-w-[420px] flex-col gap-2 pb-[max(env(safe-area-inset-bottom),1rem)]">
        {PLAYABLE_GYMS.map((g) => (
          <li key={g.slug}>
            <button type="button" onClick={() => choose(g.slug)} className="vekt-press flex min-h-12 w-full items-center rounded-lg border border-hair-strong px-4 text-left text-[17px] font-semibold">
              {g.name}
            </button>
          </li>
        ))}
      </ul>
    </Panel>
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

/** Apple's logo for "Continue with Apple" (HIG: black button, white logo and text). */
function AppleLogo() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-current">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

const appleButton =
  'vekt-press flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-black text-[17px] font-semibold text-white ring-1 ring-white/25 disabled:opacity-50 lg:w-auto lg:self-start lg:px-8';
const outlineButton =
  'vekt-press min-h-12 w-full rounded-full border border-hair-strong text-[17px] font-semibold disabled:opacity-50 lg:w-auto lg:self-start lg:px-8';

const TOO_MANY = 'Too many tries. Wait ten minutes.';
const FAILED = 'Couldn’t sign in. Try again.';

/** Message for a failed send or sign-in; `signingIn` maps a refused code to its own line. */
function codeError(err: unknown, signingIn: boolean): string {
  const status = err instanceof ApiError ? err.status : 0;
  if (status === 429) return TOO_MANY;
  if (signingIn && (status === 400 || status === 401 || status === 403)) return 'That code didn’t work. Check it or send a new one.';
  return FAILED;
}

/** The emailed 6-digit code: an email field, then the code field. */
function EmailCode({ onSignedIn }: { onSignedIn: () => Promise<unknown> }) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string>();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const errId = useId();

  async function run(task: () => Promise<void>, signingIn: boolean) {
    setBusy(true);
    setError(undefined);
    try {
      await task();
    } catch (err) {
      setError(codeError(err, signingIn));
    } finally {
      setBusy(false);
    }
  }

  const send = (e: FormEvent) => {
    e.preventDefault();
    const to = email.trim();
    void run(async () => {
      await sendEmailCode(to);
      setCode('');
      setSentTo(to);
    }, false);
  };

  const signIn = (e: FormEvent) => {
    e.preventDefault();
    if (!sentTo) return;
    void run(async () => {
      await signInWithCode(sentTo, code);
      await onSignedIn();
    }, true);
  };

  const restart = () => {
    setSentTo(undefined);
    setCode('');
    setError(undefined);
  };

  if (!sentTo)
    return (
      <form onSubmit={send} className="flex max-w-[420px] flex-col gap-3" aria-label="Sign in with an emailed code">
        <label className="flex flex-col gap-1">
          <span className={label}>Email</span>
          <input
            className={input}
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={errId}
          />
        </label>
        <FieldError id={errId}>{error}</FieldError>
        <ActionBar>
          <button type="submit" disabled={busy} className={primary}>
            Email me a code
          </button>
        </ActionBar>
      </form>
    );

  return (
    <form onSubmit={signIn} className="flex max-w-[420px] flex-col gap-3" aria-label="Enter your code">
      <p className="text-[17px] leading-[1.4]">We emailed a 6-digit code to {sentTo}.</p>
      <label className="flex flex-col gap-1">
        <span className={label}>Code</span>
        <input
          className={`${input} tracking-[0.3em] tabular-nums`}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          aria-describedby={errId}
        />
      </label>
      <FieldError id={errId}>{error}</FieldError>
      <button type="button" className={action} onClick={restart} disabled={busy}>
        Use a different email
      </button>
      <ActionBar>
        <button type="submit" disabled={busy || code.length !== 6} className={primary}>
          Sign in
        </button>
      </ActionBar>
    </form>
  );
}

/** Test servers only: climbers first, then the setter test staff (they climb too). */
const CLIMBER_TEST_ACCOUNTS: TestAccount[] = [
  { email: 'casey.climber@vekt.test', label: 'Casey (climber)' },
  { email: 'alex.climber@vekt.test', label: 'Alex (climber)' },
  { email: 'sam.setter@vekt.test', label: 'Sam (setter admin)' },
];
const TEST_STYLES = { button: primary, secondary: outlineButton, input, label, error: 'text-[15px] font-medium' };

function SignIn() {
  const gameOn = useGameOn();
  const providers = useProviders();
  const refresh = useRefreshMe();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [socialError, setSocialError] = useState<string>();
  const [socialBusy, setSocialBusy] = useState(false);
  const errId = useId();
  const socialErrId = useId();
  const native = isNative();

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

  async function social(provider: 'apple' | 'google') {
    setSocialBusy(true);
    setSocialError(undefined);
    try {
      await nativeSocialSignIn(provider);
      await refresh();
    } catch (err) {
      setSocialError(err instanceof ApiError && err.status === 429 ? TOO_MANY : FAILED);
    } finally {
      setSocialBusy(false);
    }
  }

  const p = providers.data;
  // The native Google sheet needs the iOS client ID built in; without it the button would only fail.
  const methods = p ? visibleProviders(p, native).filter((m) => !(native && m === 'google' && !NATIVE_GOOGLE_READY)) : [];
  const showApple = methods.includes('apple');
  const showGoogle = methods.includes('google');
  return (
    <Panel step="signin" head="Sign in" lede={signInLede(gameOn)}>
      {providers.isPending && <p className={label}>Checking sign-in</p>}
      {p?.devSignIn && <TestSignIn accounts={CLIMBER_TEST_ACCOUNTS} onSignedIn={refresh} styles={TEST_STYLES} />}
      {native && (showApple || showGoogle) && (
        <div className="flex max-w-[420px] flex-col gap-3 lg:max-w-none">
          {showApple && (
            <button type="button" className={appleButton} disabled={socialBusy} onClick={() => void social('apple')} aria-describedby={socialErrId}>
              <AppleLogo />
              Continue with Apple
            </button>
          )}
          {showGoogle && native && (
            <button type="button" className={outlineButton} disabled={socialBusy} onClick={() => void social('google')} aria-describedby={socialErrId}>
              Continue with Google
            </button>
          )}
          <FieldError id={socialErrId}>{socialError}</FieldError>
        </div>
      )}
      {showGoogle && !native && (
        <ActionBar>
          <button type="button" className={primary} onClick={() => void googleSignIn()}>
            Continue with Google
          </button>
        </ActionBar>
      )}
      {methods.includes('emailOtp') && (
        <div className={showApple || showGoogle ? 'border-t border-hair pt-4' : undefined}>
          <EmailCode onSignedIn={refresh} />
        </div>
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
          <ActionBar>
            <button type="submit" disabled={busy} className={primary}>
              Sign in
            </button>
          </ActionBar>
        </form>
      )}
      {p && methods.length === 0 && !p.preview && !p.devSignIn && (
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
  lede,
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
  const gameOn = useGameOn();
  lede ??= profileLede(gameOn);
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
      <form onSubmit={submit} className="flex max-w-[420px] flex-1 flex-col gap-3 lg:flex-none" aria-label="Profile">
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
                className="mt-0.5 size-5 shrink-0 accent-mark"
              />
              <span>
                I’m 18 or older and agree to the <LegalLinks />, including no tolerance for abusive names or content.
              </span>
            </label>
            <FieldError id={termsErr}>{errors.terms}</FieldError>
          </>
        )}
        {errors.form && <FieldError id={`${yearErr}-form`}>{errors.form}</FieldError>}
        <ActionBar>
          <button type="submit" disabled={busy} className={primary}>
            Save
          </button>
        </ActionBar>
      </form>
    </Panel>
  );
}

/** Gym (when none is remembered) → sign in → profile (18+) → three how-to panels → MAP. */
export function OnboardingScreen() {
  const me = useMe();
  // Opening onboarding directly counts as past the welcome poster, so its Close lands on the map.
  useEffect(writeWelcomed, []);
  const gameOn = useGameOn();
  const navigate = useNavigate();
  const { setGym } = useGym();
  const named = useRouterState({ select: (s) => gymFromUrl(s.location.pathname, s.location.search) });
  const [after, setAfter] = useState<After>('howto-1');
  // Fixed on arrival: the question is asked when nothing is remembered and the URL names no gym.
  const [askGym] = useState(() => named === null && readGym() === null);
  const [picked, setPicked] = useState(false);
  const [adopted, setAdopted] = useState(false);
  // The account already answered on another device: take its gym instead of asking.
  const known = isGymSlug(me.data?.homeGym) ? me.data.homeGym : null;
  useEffect(() => {
    if (!askGym || picked || adopted || !known) return;
    setGym(known);
    setAdopted(true);
  }, [askGym, picked, adopted, known, setGym]);
  const gymStep = askGym && !adopted && !(known && !picked);
  const steps = gymStep ? (['gym', ...STEPS] as Step[]) : STEPS;

  // The gym, sign-in and profile steps get a Close to the map (the layer covers the tab bar and a standalone PWA has no
  // browser back). Not the name-reset step (a rename is required first); the how-to steps have their own Skip.
  let closable = true;
  let body: ReactNode;
  if (me.isPending) {
    body = <p className={`${label} px-4 py-6 lg:px-8`}>Checking your session</p>;
  } else if (gymStep && !picked && !known) {
    body = <GymStep onPicked={() => setPicked(true)} />;
  } else if (!me.data) {
    body = <SignIn />;
  } else if (!me.data.profileComplete) {
    // displayName is '' until a moderated name exists, so a provider's real name is never prefilled.
    body = <ProfileStep initialName={me.data.displayName} askTerms={!me.data.termsAccepted} onDone={() => setAfter('howto-1')} />;
  } else if (me.data.nameReset) {
    closable = false;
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
    closable = false;
    const h = howto(gameOn)[after];
    const next = ({ 'howto-1': 'howto-2', 'howto-2': 'howto-3' } as const)[after as 'howto-1' | 'howto-2'];
    body = (
      <Panel step={after} head={h.head} lede={h.body} icon={h.icon}>
        {next ? (
          <ActionBar className="flex flex-col gap-1 lg:flex-row lg:items-center lg:gap-6">
            <button type="button" className={primary} onClick={() => setAfter(next)}>
              Next
            </button>
            <button type="button" className={`${action} max-lg:self-center`} onClick={() => void navigate({ to: '/' })}>
              Skip to the map
            </button>
          </ActionBar>
        ) : (
          <ActionBar>
            <button type="button" className={primary} onClick={() => void navigate({ to: '/' })}>
              Open the map
            </button>
          </ActionBar>
        )}
      </Panel>
    );
  }

  // A full-screen layer over the shell: it covers the tab bar; the Frame header carries the top safe area.
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-bg">
      <StepsContext.Provider value={steps}>
        <Frame title={<BrandMark className="h-9 rounded-lg">VEKT</BrandMark>} back={closable ? <CloseButton /> : undefined}>
          {body}
        </Frame>
      </StepsContext.Provider>
    </div>
  );
}

function CloseButton() {
  return (
    <Link to="/" aria-label="Close" className="vekt-press grid size-11 place-items-center">
      <Icon name="close" className="size-6" />
    </Link>
  );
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
