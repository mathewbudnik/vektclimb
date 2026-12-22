import { PLAYABLE_GYMS, isGymSlug, type GymSlug } from '@vekt/shared';
import { Link, useNavigate, useRouter, useRouterState } from '@tanstack/react-router';
import { AnimatePresence, motion } from 'motion/react';
import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { RemixIcon } from '../design/remixIcons';
import { gymFromUrl, useGym } from '../gym/GymContext';
import { readGym, writeWelcomed } from '../gym/storage';
import { useGameOn } from '../gym/useGameOn';
import { LegalLinks } from '../legal/Legal';
import { mapFirstOn } from '../map/mapFirst';
import { GlassLink, PlainPage } from '../settings/PlainPage';
import { TestSignIn, type TestAccount } from '../TestSignIn';
import { isNative } from '../native/platform';
import { NATIVE_GOOGLE_READY, visibleProviders } from '../native/social';
import { SignOutText } from '../settings/signOut';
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
import { PosterButton, PosterGlassButton, PosterGlassLink } from './Welcome';

// The steps in the welcome poster's look (halftone round 2, variant 1): a full-bleed halftone photo with the copy and the
// buttons on its wash at the bottom, the main action the bright pill and the others glass over the photo. The profile
// form is a plain dark page with its content at the top (playtest: the fields and Save must stay on a small phone).

// Kaya linking isn't open (KAYA_IMPORT_ENABLED is off), so onboarding doesn't offer it: no promise it can't keep.
type After = 'howto-1' | 'howto-2' | 'howto-3';
type Step = 'gym' | 'signin' | 'profile' | After;
const STEPS: Step[] = ['signin', 'profile', 'howto-1', 'howto-2', 'howto-3'];
/**
 * Map-first: sign in and the profile only, then back to the map. The how-to panels teach the old tap-to-log and the
 * parked divisions and crews; the welcome poster says how the flick logs.
 */
const MAP_FIRST_STEPS: Step[] = ['signin', 'profile'];

/**
 * Where a Sign in or Finish profile goes: onboarding, told which sheet to come back to (`next`) once it is done.
 * `account`: the climber said they have an account, so onboarding is sign-in only (see accountFlow).
 */
export const onboardingHref = (next?: string, account = false): string => {
  const params = [next ? `next=${encodeURIComponent(next)}` : null, account ? 'account=1' : null].filter(Boolean);
  return params.length > 0 ? `/onboarding?${params.join('&')}` : '/onboarding';
};

/**
 * `?account=1` ("I have an account" on the welcome poster): sign in and nothing else. No gym question before it (the
 * account's own gym is taken after), no step counter, no how-to panels after; the profile step shows only for an
 * account that never finished it. The router parses `1` as a number.
 */
export const accountFlow = (search: { account?: unknown }): boolean => search.account === 1 || search.account === '1';

/** Pages that are onboarding or one of its gates: coming back to one would loop, so they come back to the map. */
const NOT_BACK = new Set(['/onboarding', '/welcome', '/agree', '/restore']);

/** Where onboarding ends: `next` when it is an address in this app, else the map. */
export function returnTo(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/')) return '/';
  const base = 'https://vekt.invalid';
  let u: URL;
  try {
    u = new URL(next, base);
  } catch {
    return '/';
  }
  // '//host' and '/\host' parse to another origin.
  if (u.origin !== base || NOT_BACK.has(u.pathname.replace(/\/+$/, ''))) return '/';
  return `${u.pathname}${u.search}${u.hash}`;
}
/** The steps this visit goes through: the gym step leads only when no gym was remembered. */
const StepsContext = createContext<Step[]>(STEPS);
/** True on a photo step: the copy sits at the bottom on the photo's wash. */
const PosterContext = createContext(true);
/** False in the sign-in-only flow: one screen needs no "Step n of N". */
const CounterContext = createContext(true);

/** The halftone pictures in public/halftone (see its README), all generated; none is a real climber or route. */
type Photo = 'hand-crimp' | 'hand-sloper' | 'hand-edge' | 'hand-reach' | 'gym-reach' | 'climb-overhang' | 'climb-arete';

/** The game in three plain panels (playtest 27 Nov #8): what you do, what it wins, who you play with. */
const HOWTO: Record<After, { head: string; body: string; photo: Photo }> = {
  'howto-1': {
    head: 'Log your sends',
    body: 'Tap a wall on the map, then tap each climb you sent: once for a send, twice for a flash. One Log saves the session.',
    photo: 'gym-reach',
  },
  'howto-2': {
    head: 'Take walls',
    body: 'Your sends score on the wall. Score the most this month and the wall is yours, in your color. Swords mean someone is one send from taking it.',
    photo: 'climb-overhang',
  },
  'howto-3': {
    head: 'Play every week',
    body: 'Your sends earn XP in a weekly division: finish near the top to move up a floor. Join a crew to hold whole walls together. Bounties pay extra XP on marked walls.',
    photo: 'climb-arete',
  },
};

/** With the game off the last two panels say what the app still does: no walls, divisions, crews or XP. */
export const howto = (game: boolean): Record<After, { head: string; body: string; photo: Photo }> =>
  game
    ? HOWTO
    : {
        ...HOWTO,
        'howto-2': {
          head: 'See your progress',
          body: 'Every climb you log is kept. Your grades and sessions are on You.',
          photo: 'hand-edge',
        },
        'howto-3': {
          head: 'Climb with friends',
          body: 'Follow friends to see their sessions in your feed. You can keep any of your own sessions private.',
          photo: 'hand-reach',
        },
      };

/** The sign-in step's line: the walls part belongs to the territory game. */
export const signInLede = (game: boolean) => (game ? 'Sign in to log climbs and hold walls.' : 'Sign in to log climbs and keep your sessions.');

/** The profile step's line about the name and birth year. */
export const profileLede = (game: boolean) =>
  `${game ? 'Your name shows on walls you hold.' : 'Your name shows on your profile and sessions.'} We keep your birth year only, to check you’re 18 or older.`;

/** A field: a dark well that reads on the photo's wash and on the plain page alike. */
const input =
  'h-12 w-full rounded-[14px] border border-white/[0.16] bg-[rgb(10_6_30/0.38)] px-4 text-[17px] text-white outline-none backdrop-blur-md placeholder:text-white/45 focus-visible:border-white/70 aria-[invalid=true]:border-[#FFB4AB]';
const label = 'type-label text-white/80';
/** A small paragraph: a status line, the legal links. */
const note = 'text-[15px] leading-[1.4] text-white/80';
/** A second action on glass: a full-width pill. */
const glassPill = 'w-full';

/** Step counter, headline and plain copy, then the step's controls; on a photo step the group sits on the wash. */
function Panel({ step, head, children, lede }: { step: Step; head: string; lede: ReactNode; children?: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), [step]);
  // The gym question is asked only while no gym is remembered, so a reload drops it; it stays out of the count so the
  // numbers never change under the climber (tester run 49925311766: "Step 2 of 3" became "Step 1 of 2" on reload).
  const order: Step[] = useContext(StepsContext).filter((s) => s !== 'gym');
  const poster = useContext(PosterContext);
  const counter = useContext(CounterContext) && step !== 'gym';
  const n = order.indexOf(step) + 1;
  return (
    <div className={`flex flex-1 flex-col ${poster ? 'justify-end' : 'justify-start lg:justify-center'}`}>
      <div className={`relative isolate flex flex-col gap-4 ${poster ? 'lg:pb-6' : 'flex-1 lg:flex-none'}`}>
        {/* The wash rises behind the copy, so white text never sits on bare dots (public/halftone/README.md). */}
        {poster && <div aria-hidden className="pointer-events-none absolute -inset-x-[100vw] -top-28 bottom-0 -z-10 bg-[linear-gradient(transparent,var(--poster-wash)_112px)]" />}
        {counter && (
          <div className="flex items-center gap-3">
            <div data-onboarding-progress aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20 lg:max-w-[320px]">
              <div className="h-full rounded-full bg-white transition-[width] duration-300" style={{ width: `${(n / order.length) * 100}%` }} />
            </div>
            <p className="type-caption shrink-0 text-white/80 tabular-nums">
              Step {n} of {order.length}
            </p>
          </div>
        )}
        <h2 ref={ref} tabIndex={-1} className="type-title text-[28px] outline-none lg:text-[40px]">
          {head}
        </h2>
        <p className="max-w-[38ch] text-[16px] leading-[1.4] lg:text-[18px]">{lede}</p>
        {children}
      </div>
    </div>
  );
}

/** The step's main action. On the plain page it is pinned above the safe area on a phone. */
function ActionBar({ children, className = '' }: { children: ReactNode; className?: string }) {
  const poster = useContext(PosterContext);
  return (
    <div
      className={
        poster
          ? `pt-2 pb-[max(env(safe-area-inset-bottom),14px)] lg:pb-0 ${className}`
          : `sticky bottom-0 mt-auto bg-[linear-gradient(transparent,var(--bg)_14px)] pt-4 pb-[max(env(safe-area-inset-bottom),1rem)] lg:static lg:mt-0 lg:bg-none lg:p-0 ${className}`
      }
    >
      {children}
    </div>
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
      <ul className="flex max-w-[420px] flex-col gap-2 pt-2 pb-[max(env(safe-area-inset-bottom),14px)] lg:pb-0">
        {PLAYABLE_GYMS.map((g) => (
          <li key={g.slug}>
            <PosterGlassButton onTap={() => choose(g.slug)} className={glassPill}>
              {g.name}
            </PosterGlassButton>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function FieldError({ id, children }: { id: string; children?: string }) {
  return (
    <p id={id} role="alert" className="min-h-5 text-[15px] font-medium text-[#FFB4AB]">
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

/** Apple's logo for "Continue with Apple" (HIG: black button, white logo and text); the brand mark, not one of our icons. */
function AppleLogo() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-current">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

const appleButton =
  'vekt-press flex h-[50px] w-full items-center justify-center gap-2 rounded-full bg-black text-[16px] font-semibold text-white ring-1 ring-white/25 disabled:opacity-50';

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
      <form onSubmit={send} className="flex max-w-[420px] flex-col gap-2" aria-label="Sign in with an emailed code">
        <label className="flex flex-col gap-1.5">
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
          <PosterGlassButton type="submit" disabled={busy} className={glassPill}>
            Email me a code
          </PosterGlassButton>
        </ActionBar>
      </form>
    );

  return (
    <form onSubmit={signIn} className="flex max-w-[420px] flex-col gap-2" aria-label="Enter your code">
      <p className="text-[16px] leading-[1.4]">We emailed a 6-digit code to {sentTo}.</p>
      <label className="flex flex-col gap-1.5">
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
      <ActionBar className="flex flex-col gap-2">
        <PosterButton type="submit" disabled={busy || code.length !== 6} className="w-full">
          Sign in
        </PosterButton>
        <PosterGlassButton onTap={restart} disabled={busy} className="!h-11 self-center !text-[15px]">
          Use a different email
        </PosterGlassButton>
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
const TEST_STYLES = {
  button: 'vekt-poster-bright vekt-press inline-flex h-[50px] w-full items-center justify-center rounded-full text-[16px] font-semibold disabled:opacity-50',
  secondary: 'vekt-glass-photo vekt-press inline-flex h-[50px] w-full items-center justify-center rounded-full text-[16px] font-semibold disabled:opacity-50',
  input,
  label,
  error: 'text-[15px] font-medium text-[#FFB4AB]',
};

/** `back`: where onboarding ends (map-first); Google's round trip comes back to onboarding with it, and with `account`. */
function SignIn({ back, account }: { back: string; account: boolean }) {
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
      {providers.isPending && <p className={note}>Checking sign-in</p>}
      {p?.devSignIn && <TestSignIn accounts={CLIMBER_TEST_ACCOUNTS} onSignedIn={refresh} styles={TEST_STYLES} />}
      {native && (showApple || showGoogle) && (
        <div className="flex max-w-[420px] flex-col gap-2">
          {showApple && (
            <button type="button" className={appleButton} disabled={socialBusy} onClick={() => void social('apple')} aria-describedby={socialErrId}>
              <AppleLogo />
              Continue with Apple
            </button>
          )}
          {showGoogle && native && (
            <PosterGlassButton className={glassPill} disabled={socialBusy} onTap={() => void social('google')} describedBy={socialErrId}>
              Continue with Google
            </PosterGlassButton>
          )}
          <FieldError id={socialErrId}>{socialError}</FieldError>
        </div>
      )}
      {showGoogle && !native && (
        <div className="max-w-[420px]">
          <PosterButton onTap={() => void googleSignIn(onboardingHref(back === '/' ? undefined : back, account))} className="w-full">
            Continue with Google
          </PosterButton>
        </div>
      )}
      {methods.includes('emailOtp') && (
        <div className={showApple || showGoogle ? 'max-w-[420px] border-t border-white/15 pt-4' : undefined}>
          <EmailCode onSignedIn={refresh} />
        </div>
      )}
      {p?.preview && (
        <form onSubmit={submit} className="flex max-w-[420px] flex-col gap-2 border-t border-white/15 pt-4" aria-label="Preview sign-in">
          <p className={note}>Preview sign-in, for testers with a key.</p>
          <label className="flex flex-col gap-1.5">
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
          <label className="flex flex-col gap-1.5">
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
            <PosterButton type="submit" disabled={busy} className="w-full">
              Sign in
            </PosterButton>
          </ActionBar>
        </form>
      )}
      {p && methods.length === 0 && !p.preview && !p.devSignIn && <p className={note}>Sign-in isn’t open yet.</p>}
      {providers.isError && <p className={note}>Couldn’t reach sign-in. Reload to try again.</p>}
      <p className={`${note} pb-[max(env(safe-area-inset-bottom),14px)] lg:pb-0 [&_a]:font-semibold [&_a]:text-white`}>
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
  signOut = false,
  onDone,
}: {
  initialName: string;
  initialYear?: number | null;
  lede?: string;
  /** A quiet Sign out under Save: the name-reset step has no Close, so this is its way out. */
  signOut?: boolean;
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
      <form onSubmit={submit} className="flex max-w-[420px] flex-1 flex-col gap-2 lg:flex-none" aria-label="Profile">
        <label className="flex flex-col gap-1.5">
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
        <label className="flex flex-col gap-1.5">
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
            {/* Map-first: the sentence a little dimmer than its two links, which have no underline (legal/Legal.tsx). */}
            <label className={`flex min-h-11 items-start gap-3 text-[15px] leading-[1.4] [&_a]:font-semibold [&_a]:text-white ${mapFirstOn() ? 'text-white/80' : ''}`}>
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                aria-invalid={Boolean(errors.terms)}
                aria-describedby={termsErr}
                className="mt-0.5 size-5 shrink-0 accent-[var(--select)]"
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
          <PosterButton type="submit" disabled={busy} className="w-full lg:w-auto lg:px-10">
            Save
          </PosterButton>
          {signOut && <SignOutText className="mt-1 lg:items-start" />}
        </ActionBar>
      </form>
    </Panel>
  );
}

/** The step's photo, full-bleed behind it; a new step's photo fades in over the last one. */
function Backdrop({ photo }: { photo: Photo | null }) {
  return (
    <AnimatePresence initial={false}>
      {photo && (
        <motion.div
          key={photo}
          aria-hidden
          className="vekt-photo vekt-photo-poster absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        >
          <i style={{ backgroundImage: `url(/halftone/${photo}-dark.jpg)` }} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Gym (when none is remembered) → sign in → profile (18+) → three how-to panels → MAP. Map-first: gym → sign in →
 * profile → back to the map, or to the sheet named by `?next=` (the one whose Sign in or Finish profile was tapped).
 * `?account=1`: sign in → (profile, if never finished) → back.
 */
export function OnboardingScreen() {
  const me = useMe();
  // Opening onboarding directly counts as past the welcome poster, so its Close lands on the map.
  useEffect(writeWelcomed, []);
  const gameOn = useGameOn();
  const navigate = useNavigate();
  const { setGym } = useGym();
  const named = useRouterState({ select: (s) => gymFromUrl(s.location.pathname, s.location.search) });
  const [mapFirst] = useState(mapFirstOn);
  const next = useRouterState({ select: (s) => (s.location.search as { next?: unknown }).next });
  const back = mapFirst ? returnTo(next) : '/';
  const account = useRouterState({ select: (s) => accountFlow(s.location.search as { account?: unknown }) });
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
  // Sign-in only: no gym question before signing in; after, the account's gym is taken, and asked only if it has none.
  const gymStep = askGym && !adopted && !(known && !picked) && !(account && !me.data);
  const order = mapFirst ? MAP_FIRST_STEPS : STEPS;
  const steps = gymStep ? (['gym', ...order] as Step[]) : order;

  // The gym, sign-in and profile steps get a Close to the map (the layer covers the tab bar and a standalone PWA has no
  // browser back). Not the name-reset step (a rename is required first); the how-to steps have their own Skip.
  let closable = true;
  // The photo behind the step; null is the plain page (the profile form).
  let photo: Photo | null = 'hand-crimp';
  let body: ReactNode;
  if (me.isPending) {
    body = <p className={`${note} mt-auto pb-[max(env(safe-area-inset-bottom),14px)]`}>Checking your session</p>;
  } else if (gymStep && !picked && !known) {
    photo = 'hand-sloper';
    body = <GymStep onPicked={() => setPicked(true)} />;
  } else if (!me.data) {
    body = <SignIn back={back} account={account} />;
  } else if (!me.data.profileComplete) {
    photo = null;
    // displayName is '' until a moderated name exists, so a provider's real name is never prefilled.
    body = <ProfileStep initialName={me.data.displayName} askTerms={!me.data.termsAccepted} onDone={() => setAfter('howto-1')} />;
  } else if (me.data.nameReset) {
    closable = false;
    photo = null;
    // The owner removed the name: start blank, keep the birth year, and go back to the map after.
    body = (
      <ProfileStep
        key="name-reset"
        initialName=""
        initialYear={me.data.birthYear}
        lede="Pick a new name."
        signOut
        onDone={() => void navigate({ to: '/', replace: true })}
      />
    );
  } else if (mapFirst || account) {
    // Signed in with a profile: done (sign-in only skips the how-to panels). Replace, so Back from the sheet does not land on onboarding again.
    closable = false;
    photo = null;
    body = <GoTo href={back} />;
  } else {
    closable = false;
    const h = howto(gameOn)[after];
    photo = h.photo;
    const next = ({ 'howto-1': 'howto-2', 'howto-2': 'howto-3' } as const)[after as 'howto-1' | 'howto-2'];
    body = (
      <Panel step={after} head={h.head} lede={h.body}>
        {next ? (
          <ActionBar className="flex gap-2 lg:max-w-[420px]">
            <PosterGlassButton className="flex-1 !px-3 !text-[15px]" onTap={() => void navigate({ to: '/' })}>
              Skip to the map
            </PosterGlassButton>
            <PosterButton onTap={() => setAfter(next)} className="flex-1 !px-3 !text-[15px]">
              Next
            </PosterButton>
          </ActionBar>
        ) : (
          <ActionBar className="lg:max-w-[420px]">
            <PosterButton onTap={() => void navigate({ to: '/' })} className="w-full">
              Open the map
            </PosterButton>
          </ActionBar>
        )}
      </Panel>
    );
  }

  // A full-screen layer over the shell: it covers the tab bar. The Close floats over the photo, top right.
  return (
    <div data-onboarding className="fixed inset-0 z-40 overflow-hidden bg-bg text-white">
      <Backdrop photo={photo} />
      <h1 className="sr-only">VEKT</h1>
      <StepsContext.Provider value={steps}>
        <PosterContext.Provider value={photo !== null}>
          <CounterContext.Provider value={!account}>
            <div className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain">
              <div className="mx-auto flex min-h-full w-full max-w-[520px] flex-col px-[18px] pt-[calc(max(env(safe-area-inset-top),10px)+56px)] lg:mx-0 lg:max-w-[640px] lg:pb-12 lg:pl-12">
                {body}
              </div>
            </div>
          </CounterContext.Provider>
        </PosterContext.Provider>
      </StepsContext.Provider>
      {closable && <CloseButton back={back} />}
    </div>
  );
}

/** Leaves onboarding for `href` (a full address: a sheet's, with its search and hash), in place of its history entry. */
function GoTo({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => void router.navigate({ href, replace: true }), [router, href]);
  return null;
}

/**
 * Close: back to the entry behind onboarding when the app has one, so Back is not left on a copy of it. Opened directly,
 * or from the welcome poster (`fromWelcome`: Close lands on the map, not the poster again), `back` in place of
 * onboarding's entry.
 */
export function closeOnboarding(history: { canGoBack: () => boolean; back: () => void }, replace: (href: string) => void, back: string, fromWelcome = false): void {
  if (history.canGoBack() && !fromWelcome) history.back();
  else replace(back);
}

/** A round glass Close: 44 px, top right over the photo, as in the mock-up's send moment. It goes to `back`. */
function CloseButton({ back }: { back: string }) {
  const router = useRouter();
  const close = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    const fromWelcome = (router.state.location.state as { fromWelcome?: boolean } | undefined)?.fromWelcome === true;
    closeOnboarding(router.history, (href) => void router.navigate({ href, replace: true }), back, fromWelcome);
  };
  const look = '-m-px grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-white';
  const icon = <RemixIcon name="close" className="size-[22px]" />;
  return (
    <div className="absolute top-[max(env(safe-area-inset-top),10px)] right-4">
      <PosterGlassLink className="size-11">
        {back === '/' ? (
          <Link to="/" replace aria-label="Close" className={look} onClick={close}>
            {icon}
          </Link>
        ) : (
          // Back to the sheet that sent the climber here.
          <a href={back} aria-label="Close" className={look} onClick={close}>
            {icon}
          </a>
        )}
      </PosterGlassLink>
    </div>
  );
}

/** Placeholder until Kaya linking ships. Map-first: a plain glass page, with the map as a glass link. */
export function LinkKayaScreen() {
  const line = 'Linking Kaya isn’t open yet. Your VEKT logs count on their own.';
  if (mapFirstOn())
    return (
      <PlainPage title="Kaya">
        <p className="type-body max-w-[34ch]">{line}</p>
        <GlassLink to="/">Open the map</GlassLink>
      </PlainPage>
    );
  return (
    <Frame title="Kaya">
      <div className="flex min-h-full flex-col justify-end gap-4 px-4 py-6 lg:justify-center lg:px-8 lg:py-10">
        <p className="max-w-[34ch] text-[17px] leading-[1.4] lg:text-[20px]">{line}</p>
        <Link
          to="/"
          className="vekt-press inline-flex min-h-11 items-center self-start text-[17px] font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-50"
        >
          Open the map
        </Link>
      </div>
    </Frame>
  );
}
