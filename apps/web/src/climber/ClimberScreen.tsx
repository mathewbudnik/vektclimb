// A climber's page (K10): name, hardest send and best flash, grade pyramid, recent sessions, Follow. A private account
// shows the name and Follow only. Game-free: no XP, level, division or ink. `ClimberView` is router-free (tests render it).
import { Link, useParams, useRouter } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { ClimberProfile } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { RemixIcon } from '../design/remixIcons';
import { follow, unfollow } from '../feed/api';
import { Avatar, Stats, gymName, pill, quiet, weekday } from '../feed/cards/parts';
import { sessionPath } from '../feed/share';
import { PyramidTabs } from '../profile/progress/ProgressSection';
import { useMe } from '../session';
import { climberKey, signedOut } from './api';
import { useClimber } from './useClimber';

export type ClimberState = { status: 'loading' } | { status: 'error' } | { status: 'missing' } | { status: 'ready'; profile: ClimberProfile };

// The Strava-pass section: the 8 px tile band above it, then a sentence-case header.
const section = 'flex flex-col gap-2 border-t-8 border-tile px-4 pt-4 pb-4';
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "Dec 1" for a YYYY-MM-DD gym day, read in UTC so it stays that day. */
const monthDay = (day: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${day}T12:00:00Z`));

/** Follow / Following. Optimistic: flips at once, reverts with a line if the worker refuses. */
export function FollowToggle({ id, following }: { id: string; following: boolean }) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<boolean | null>(null);
  const [error, setError] = useState(false);
  const on = pending ?? following;

  async function toggle() {
    const next = !on;
    setPending(next);
    setError(false);
    try {
      await (next ? follow(id) : unfollow(id));
      await Promise.all([qc.invalidateQueries({ queryKey: climberKey(id) }), qc.invalidateQueries({ queryKey: ['feed'] })]);
    } catch {
      setError(true);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" data-follow={id} aria-pressed={on} disabled={pending !== null} onClick={() => void toggle()} className={pill}>
        {on ? 'Following' : 'Follow'}
      </button>
      {error && (
        <p role="alert" className="text-[13px]">
          Couldn’t save. Try again.
        </p>
      )}
    </div>
  );
}

function SessionRow({ s, go }: { s: NonNullable<ClimberProfile['climbing']>['sessions'][number]; go: (href: string) => void }) {
  const href = sessionPath(s.id);
  return (
    <li className="border-t border-hair first:border-t-0">
      <a
        href={href}
        data-climber-session={s.id}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          go(href);
        }}
        className="vekt-press flex min-h-14 flex-col justify-center text-fg"
      >
        <span className="text-[15px]">
          {weekday(s.day)}, {monthDay(s.day)} · {gymName(s.gym)}
        </span>
        <span className={quiet}>{s.hardest ? `${plural(s.sends, 'send')} · Hardest ${s.hardest}` : plural(s.sends, 'send')}</span>
      </a>
    </li>
  );
}

function Profile({ p, go }: { p: ClimberProfile; go: (href: string) => void }) {
  const c = p.climbing;
  const grade = (n: number | null) => (n === null ? '–' : `V${n}`);
  return (
    <article data-climber-page={p.userId} className="flex flex-col">
      <div className="flex flex-col gap-3 px-4 pt-5 pb-4">
        <div className="flex items-center gap-3.5">
          <Avatar name={p.name} you={p.own} size={64} />
          <h2 className="min-w-0 truncate text-[22px] font-semibold">{p.name}</h2>
        </div>
        {!p.own && (p.followable || p.following) && <FollowToggle id={p.userId} following={p.following} />}
        {p.own && <p className={quiet}>This is how others see your profile.</p>}
        {p.own && p.privateAccount && <p className={quiet}>Others see only your name.</p>}
        {!c && <p className={quiet}>This account is private.</p>}
      </div>
      {c && (
        <>
          <Stats items={[['Hardest', grade(c.hardest)], ['Best flash', grade(c.hardestFlash)]]} />
          <section aria-label="Grade pyramid" className={section}>
            <h2 className="text-[15px] font-semibold">Grade pyramid</h2>
            {c.pyramid.all.sends === 0 ? <p className="text-[15px] leading-[1.4]">No sends to show yet.</p> : <div data-progress className="flex flex-col gap-2"><PyramidTabs pyramid={c.pyramid} /></div>}
          </section>
          <section aria-label="Recent sessions" className={section}>
            <h2 className="text-[15px] font-semibold">Recent sessions</h2>
            {c.sessions.length === 0 ? (
              <p className="text-[15px] leading-[1.4]">No public sessions in the last 12 weeks.</p>
            ) : (
              <ul>
                {c.sessions.map((s) => (
                  <SessionRow key={s.id} s={s} go={go} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </article>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;
}

/** The page for one climber's state. Router-free: links go through `go`, the back control comes in as `back`. */
export function ClimberView({ state, onRetry, go, back }: { state: ClimberState; onRetry: () => void; go: (href: string) => void; back?: ReactNode }) {
  let body: ReactNode;
  if (state.status === 'loading')
    body = (
      <Quiet>
        <p className="text-[15px] text-fg-muted" aria-busy="true">Loading.</p>
      </Quiet>
    );
  else if (state.status === 'error')
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load this climber.</p>
        <button type="button" onClick={onRetry} className="vekt-press inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">
          Retry
        </button>
      </Quiet>
    );
  else if (state.status === 'missing')
    body = (
      <Quiet>
        <p data-climber-missing className="text-[17px] leading-[1.4]">This climber isn't available.</p>
        <a
          href="/feed"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            go('/feed');
          }}
          className="vekt-press inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4"
        >
          Back to Feed
        </a>
      </Quiet>
    );
  else body = <Profile p={state.profile} go={go} />;

  return (
    <Frame title="Climber" back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
    </Frame>
  );
}

function BackButton({ go }: { go: (href: string) => void }) {
  const router = useRouter();
  return (
    <button type="button" aria-label="Back" onClick={() => (window.history.length > 1 ? router.history.back() : go('/feed'))} className="vekt-press grid size-11 place-items-center">
      <RemixIcon className="size-6" name="arrowLeft" />
    </button>
  );
}

/** The route: signed out (or no profile yet) gets the app's usual sign-in prompt. */
export function ClimberScreen() {
  const me = useMe();
  const router = useRouter();
  const { id } = useParams({ from: '/climber/$id' });
  const q = useClimber(id);
  const go = (href: string) => void router.navigate({ href });
  const back = <BackButton go={go} />;
  const user = me.data ?? undefined;

  if ((!me.isPending && !me.isError && (!user || !user.profileComplete)) || signedOut(q.error))
    return (
      <Frame title="Climber" back={back}>
        <Quiet>
          <p className="text-[17px] leading-[1.4]">Sign in to see this climber.</p>
          <Link to="/onboarding" className="vekt-cta text-[15px]">
            {user ? 'Finish profile' : 'Sign in'}
          </Link>
        </Quiet>
      </Frame>
    );

  const state: ClimberState =
    q.isPending || me.isPending ? { status: 'loading' } : q.isError || me.isError || q.data === undefined ? { status: 'error' } : q.data === null ? { status: 'missing' } : { status: 'ready', profile: q.data };
  return <ClimberView state={state} onRetry={() => void q.refetch()} go={go} back={back} />;
}
