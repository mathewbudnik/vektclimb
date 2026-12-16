// The map-first You view (build step 10 of docs/plan/map-first-build-order.md; owner 2026-12-14): Strava's profile
// structure. Three large numbers, eight plain bars with the current week in the gym accent, the Climber DNA helix, then
// plain rows. Progress (goal ring, streak, grade path, sessions) is one tap down. The body assumes no route and no
// viewport height, so a bottom sheet over the map can mount it later.
import { Link } from '@tanstack/react-router';
import { DIVISION_META, accentFor, gymInfo } from '@vekt/shared';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { useGameOn } from '../gym/useGameOn';
import { useGym } from '../gym/GymContext';
import { useInbox } from '../inbox/useInbox';
import { ClimberDna } from '../profile/dna/ClimberDna';
import { SetterToolsEntry } from '../profile/SetterToolsEntry';
import { TrophyCase } from '../profile/TrophyCase';
import { ProgressSection } from '../profile/progress/ProgressSection';
import { useProfile } from '../profile/useProfile';
import { useProgress } from '../profile/progress/useProgress';
import { SessionsSection } from '../sessions/SessionsSection';
import { WeekModule } from '../sessions/WeekModule';
import { useSessions } from '../sessions/useSessions';
import { useWeeks } from '../sessions/useWeeks';
import { useMe } from '../session';
import { sendsThisWeek, wallsClimbed, weekBars } from './youStats';
import { PARKED } from '../parked';

/** The gym-level turquoise (owner 2026-12-14): the one accent on this view. */
const ACCENT = accentFor('turquoise', 'medium');
/**
 * The reused WeekModule and ProgressSection read their accent from these variables (--bar the ring and bars, --indigo and
 * --ink-yours-text the day dots and the grade path, --pyr-* the pyramid via progress.css), so this one wrapper repaints
 * Progress turquoise without touching them.
 */
const PROGRESS_ACCENT = {
  '--bar': ACCENT,
  '--indigo': ACCENT,
  '--ink-yours-text': ACCENT,
  '--yours-tint': `color-mix(in srgb, ${ACCENT} 16%, var(--bg))`,
  '--on-accent': '#1A1A1A',
  '--you-flash': ACCENT,
  '--you-send': accentFor('turquoise', 'top'),
} as CSSProperties;

export type YouPage = 'you' | 'progress';

const note = 'text-[15px] leading-[1.4] text-fg-muted';
const textAction = 'vekt-press inline-flex min-h-11 items-center self-start px-2 text-[15px] font-medium underline underline-offset-4';

function initial(name: string): string {
  return name.trim().charAt(0).toUpperCase();
}

function Numbers({ sends, week, walls }: { sends: number | null; week: number | null; walls: number | null }) {
  const items: [string, number | null, string][] = [
    ['sends', sends, 'Sends'],
    ['week', week, 'This week'],
    ['walls', walls, 'Walls climbed'],
  ];
  return (
    <div data-you-stats className="grid grid-cols-3 gap-3 px-5 pt-5">
      {items.map(([key, n, label]) => (
        <div key={key} data-you-stat={key} className="min-w-0">
          <div className="text-[44px] leading-none font-semibold tracking-[-0.03em] tabular-nums">{n ?? '–'}</div>
          <div className="mt-1.5 text-[13px] text-fg-muted">{label}</div>
        </div>
      ))}
    </div>
  );
}

function Chart({ weeks }: { weeks: readonly { weekStart: string; sends: number }[] | undefined }) {
  // Before the weeks arrive (or if they fail) the chart still shows eight empty weeks.
  const bars = weekBars(weeks ?? Array.from({ length: 8 }, (_, i) => ({ weekStart: String(i), sends: 0 })));
  const label = `Sends per week, oldest first: ${bars.map((b) => b.sends).join(', ')}. This week: ${bars.at(-1)?.sends ?? 0}.`;
  return (
    <section aria-label="Sends per week, last 8 weeks" className="mt-8 px-5">
      <h2 className="text-[17px] font-semibold">Last 8 weeks</h2>
      <div data-you-chart role="img" aria-label={label} className="mt-3 flex h-24 items-end gap-[7px] border-b border-hair-strong">
        {bars.map((b) => (
          <div
            key={b.weekStart}
            data-you-bar
            data-current={b.current || undefined}
            data-sends={b.sends}
            title={`${b.sends} ${b.sends === 1 ? 'send' : 'sends'}`}
            className="min-h-[3px] flex-1 rounded-t-[4px]"
            style={{ height: `${b.height * 100}%`, background: b.current ? ACCENT : 'color-mix(in srgb, var(--fg) 22%, transparent)' }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[12px] text-fg-muted">
        <span>8 weeks ago</span>
        <span>This week</span>
      </div>
    </section>
  );
}

const ROW = 'vekt-press flex min-h-14 w-full items-center gap-3.5 border-t border-hair text-left text-[17px] text-fg';

function RowBody({ icon, label, detail, dot, open }: { icon: RemixName; label: string; detail?: string; dot?: boolean; open?: boolean }) {
  return (
    <>
      <span className="relative grid size-6 shrink-0 place-items-center text-fg-muted">
        <RemixIcon name={icon} className="size-6" />
        {dot && <span data-unread-dot aria-hidden="true" className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-bg bg-vermilion" />}
      </span>
      <span className="flex-1">{label}</span>
      {detail && <span className="text-[15px] text-fg-muted tabular-nums">{detail}</span>}
      <RemixIcon name="arrowRightS" className={`size-5 shrink-0 text-fg-muted ${open ? 'rotate-90' : ''}`} />
    </>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return (
    <nav aria-label="Your pages" className="mt-6 px-5">
      {children}
    </nav>
  );
}

function SignedOut() {
  return (
    <div data-you-signed-out className="flex flex-col items-start gap-3.5 px-5 py-6">
      <p className="max-w-[36ch] text-[17px] leading-[1.4]">Sign in to see your sends, your weeks and your Climber DNA.</p>
      <Link to="/onboarding" className="vekt-cta w-full max-w-[320px]">
        Sign in
      </Link>
    </div>
  );
}

function Retry({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" data-retry className="flex flex-col items-start gap-2 px-5 py-6">
      <p className="text-[17px] leading-[1.4]">Couldn't load your profile.</p>
      <button type="button" onClick={onRetry} className={textAction}>
        Try again
      </button>
    </div>
  );
}

/** Progress, one tap down: everything the Log tab and the old stat tiles showed, then the pages with no row on You. */
function ProgressPage({ onBack }: { onBack: () => void }) {
  const gameOn = useGameOn();
  const profile = useProfile(gameOn);
  const [trophies, setTrophies] = useState(false);
  return (
    <div data-you-progress style={PROGRESS_ACCENT}>
      <div className="flex items-center gap-3 px-4 pt-3 pb-2">
        <GlassButton aria-label="Back to You" data-you-back className="size-11" onClick={onBack}>
          <RemixIcon name="arrowLeft" className="size-6" />
        </GlassButton>
        <h2 className="text-[20px] font-semibold">Progress</h2>
      </div>
      <WeekModule enabled />
      <ProgressSection enabled />
      <section id="you-sessions" className="border-t-8 border-tile px-4 pt-4 pb-6">
        <h2 className="pb-2 text-[15px] font-semibold">Sessions</h2>
        <SessionsSection enabled />
      </section>
      {/* Level, XP and titles have no place on You yet (owner's call pending). */}
      <nav aria-label="More from you" className="px-5 pb-8">
        <Link to="/projects" data-you-row="projects" className={ROW}>
          <RowBody icon="flag" label="Projects" />
        </Link>
        <Link to="/lists" data-you-row="lists" className={ROW}>
          <RowBody icon="tag" label="Lists" />
        </Link>
        {gameOn && (
          <>
            <button type="button" data-you-row="trophies" aria-expanded={trophies} className={`${ROW} border-b border-hair`} onClick={() => setTrophies((o) => !o)}>
              <RowBody icon="crown" label="Trophies" open={trophies} />
            </button>
            {trophies && (
              <div data-you-trophies className="py-3">
                {profile.data ? <TrophyCase faNames={profile.data.faNames} banners={profile.data.banners} history={profile.data.history} /> : <p className={note}>Reading your trophies.</p>}
              </div>
            )}
          </>
        )}
      </nav>
    </div>
  );
}

function Signed({ name, onProgress }: { name: string; onProgress: () => void }) {
  const { slug } = useGym();
  const gameOn = useGameOn();
  const progress = useProgress(true);
  const sessions = useSessions(true);
  const weeks = useWeeks(true);
  const inbox = useInbox(true);
  const profile = useProfile(gameOn);
  const unread = inbox.data?.unread ?? 0;
  const league = profile.data?.division ? DIVISION_META[profile.data.division.floor]?.name : undefined;
  const streak = weeks.data?.streak ?? 0;
  const sentWeeks = sessions.data?.weeks;
  return (
    <div data-you-view>
      <div data-you-header className="flex items-center gap-3 px-5 pt-4">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-hair-strong text-[17px] font-semibold">
          {initial(name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[20px] leading-tight font-semibold">{name}</p>
          <p className="truncate text-[14px] text-fg-muted">{gymInfo(slug).name}</p>
        </div>
      </div>
      <Numbers
        sends={progress.data ? progress.data.pyramid.all.sends : null}
        week={sentWeeks ? sendsThisWeek(sentWeeks) : null}
        walls={progress.data ? wallsClimbed(progress.data.wallsSent, slug) : null}
      />
      <Chart weeks={sentWeeks} />
      {/* The helix loads after the first paint; its height is held so the rows do not jump (440 px, 520 px on large screens). */}
      <section data-you-helix className="mt-8 min-h-[440px] px-5 lg:min-h-[520px]">
        <ClimberDna />
      </section>
      <Rows>
        <button type="button" data-you-row="progress" className={ROW} onClick={onProgress}>
          <RowBody icon="flash" label="Progress" detail={streak > 0 ? `${streak}-week streak` : undefined} />
        </button>
        {!PARKED.feed && (
          <Link to="/feed" data-you-row="feed" className={ROW}>
            <RowBody icon="home" label="Feed" />
          </Link>
        )}
        {gameOn && !PARKED.divisions && (
          <Link to="/stack" data-you-row="divisions" className={ROW}>
            <RowBody icon="divisions" label="Divisions" detail={league} />
          </Link>
        )}
        {!PARKED.crews && (
          <Link to="/feed" search={{ view: 'crew' }} data-you-row="crew" className={ROW}>
            <RowBody icon="crew" label="Crew" />
          </Link>
        )}
        <Link to="/inbox" data-you-row="inbox" className={ROW}>
          <RowBody icon="bell" label="Inbox" detail={unread > 0 ? `${unread} new` : undefined} dot={unread > 0} />
        </Link>
        <Link to="/settings" data-you-row="settings" className={`${ROW} border-b border-hair`}>
          <RowBody icon="settings" label="Settings" />
        </Link>
      </Rows>
      <div className="h-8" />
    </div>
  );
}

export function YouView({ page, onPage }: { page: YouPage; onPage: (page: YouPage) => void }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const top = useRef<HTMLDivElement>(null);
  // Switching page puts the new one at its top: the scrolling box is the caller's (a page or a sheet).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else top.current?.scrollIntoView?.({ block: 'start' });
  }, [page]);

  let body: ReactNode;
  if (me.isPending) body = <p className={`${note} p-5`} aria-busy="true">Reading your profile.</p>;
  else if (me.isError) body = <Retry onRetry={() => void me.refetch()} />; // a server error is not a sign-out
  else if (!user) body = <SignedOut />;
  else if (user.profileComplete !== true)
    body = (
      <div className="flex flex-col items-start gap-2 px-5 py-6">
        <p className="text-[17px] leading-[1.4]">Finish your profile to see your sends.</p>
        <Link to="/onboarding" className={textAction}>
          Finish profile
        </Link>
        {/* Staff who never finish a climber profile still need the way in. */}
        <div className="w-full">
          <SetterToolsEntry />
        </div>
      </div>
    );
  else if (page === 'progress') body = <ProgressPage onBack={() => onPage('you')} />;
  else body = <Signed name={user.displayName} onProgress={() => onPage('progress')} />;
  return <div ref={top}>{body}</div>;
}
