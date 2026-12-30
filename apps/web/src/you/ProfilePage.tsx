// The page inside the glass You sheet (mapfirst/YouSheet.tsx, at /you and /profile: owner 2026-12-15, one sheet), from
// the halftone-map mock-up's You sheet (lab/halftone-map/R7.tsx YouSheet, round 9): the initial, name and gym; level and
// XP; three large numbers; the last 8 weeks; the Climber DNA helix as approved (profile/dna, untouched: only its frame is
// styled here); then the rows Projects, Sessions, Feed and Inbox, and Settings in a group of its own. Sessions pushes
// your sessions, grades and stats inside the same sheet (SessionsBody), and a session there pushes that session. Another
// climber (/climber/$id) is the same page from GET /api/climbers/:id with a glass Follow, their numbers, grades and
// recent sessions, and no level, chart or DNA (that endpoint has none). Crews, divisions and trophies are parked
// (parked.ts): nothing here leads to them.
import { CrewRow } from '../crew/CrewPage';
import { StreakRow } from '../streak/StreakPage';
import { TERRITORY_GAME } from '../territoryGame';
import { gymInfo, type Progress, type Pyramid } from '@vekt/shared';
import { useRouter } from '@tanstack/react-router';
import { motion, useReducedMotion } from 'motion/react';
import { signedOut } from '../climber/api';
import { useClimber } from '../climber/useClimber';
import { useFollow } from '../climber/useFollow';
import { haptic, haptics } from '../design/haptics';
import { RemixIcon } from '../design/remixIcons';
import { AvatarChip, GlassTile, SheetRow, SheetRows } from '../design/sheetKit';
import { GYM_TZ } from '../feed/cards/parts';
import { useGym } from '../gym/GymContext';
import { useGameOn } from '../gym/useGameOn';
import { useInbox } from '../inbox/useInbox';
import { gymToday } from '../log/checkIn';
import { ClimberDna } from '../profile/dna/ClimberDna';
import { useProgress } from '../profile/progress/useProgress';
import { useProfile } from '../profile/useProfile';
import { useProjects } from '../projects/useProjects';
import { useMe } from '../session';
import { useSessions } from '../sessions/useSessions';
import {
  climberSessionRow,
  gradeLabel,
  levelShare,
  monthDay,
  mySessionRow,
  nextStep,
  sendsThisMonth,
  sessionSub,
  shortDay,
  statRows,
  xpToNextLabel,
  type SessionRowData,
} from './profileSheet';
import { ACCENT, ACCENT_DEEP, BigNumbers, InfoRow, MUTED, PageHeader, Quiet, Retry, SectionHead, SignInPrompt } from './sheetParts';
import { wallsClimbed, weekBars } from './youStats';
import { PARKED } from '../parked';
import { FollowLine, SendsUpNow } from '../climber/SocialPages';
import type { FollowSide } from '../climber/social';

/** Sessions shown before "Show all". */
export const FIRST_SESSIONS = 5;

/** My own profile: no id, or my own id. */
export function useMine(userId: string | undefined): boolean {
  const me = useMe();
  return userId === undefined || (me.data != null && me.data.id === userId);
}

// ----- header -----

type HeaderProps = { userId?: string; collapsed: boolean; onBack?: () => void; onClose: () => void };

export function ProfileHeader({ userId, collapsed, onBack, onClose }: HeaderProps) {
  const mine = useMine(userId);
  return mine || userId === undefined ? <MyHeader collapsed={collapsed} onBack={onBack} onClose={onClose} /> : <ClimberHeader userId={userId} onBack={onBack} onClose={onClose} />;
}

function MyHeader({ collapsed, onBack, onClose }: Omit<HeaderProps, 'userId'>) {
  const me = useMe();
  const { info } = useGym();
  const gameOn = useGameOn();
  const user = me.data ?? undefined;
  const profile = useProfile(user?.profileComplete === true && gameOn);
  // No name yet (signed out, or a profile not finished): the person icon and "You". Loading: a blank circle.
  const named = user?.displayName ?? '';
  const name = named || (me.isPending ? '' : 'You');
  return (
    <PageHeader person data={{ 'data-you-header': '' }} lead={<AvatarChip name={named || me.isPending ? named : null} size="lg" />} title={name || ' '} sub={info.name} onBack={onBack} onClose={onClose}>
      {gameOn && profile.data && <LevelRow level={profile.data.level} xpToNext={profile.data.xpToNext} collapsed={collapsed} />}
    </PageHeader>
  );
}

/**
 * Level and the XP bar under the name: the one place the level shows. Folds away once the page scrolls (adaptive
 * chrome), back near the top.
 */
function LevelRow({ level, xpToNext, collapsed }: { level: number; xpToNext: number; collapsed: boolean }) {
  const reduced = useReducedMotion() ?? false;
  const share = levelShare(level, xpToNext);
  const next = xpToNextLabel(level, xpToNext);
  return (
    <motion.div
      data-profile-level={level}
      data-you-level={level}
      data-collapsed={collapsed || undefined}
      initial={false}
      animate={collapsed ? { height: 0, opacity: 0 } : { height: 'auto', opacity: 1 }}
      transition={reduced ? { duration: 0 } : { duration: 0.22, ease: [0.2, 0, 0, 1] }}
      className="overflow-hidden"
    >
      <div className="px-5 pt-3 pb-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="type-label">Level {level}</span>
          {next && (
            <span className="type-caption tabular-nums" style={{ color: MUTED }}>
              {next}
            </span>
          )}
        </div>
        <div
          role="progressbar"
          aria-label={`Level ${level}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(share * 100)}
          aria-valuetext={next ?? `Level ${level}`}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.12]"
        >
          <div className="h-full rounded-full" style={{ width: `${share * 100}%`, background: ACCENT }} />
        </div>
      </div>
    </motion.div>
  );
}

function ClimberHeader({ userId, onBack, onClose }: { userId: string; onBack?: () => void; onClose: () => void }) {
  const q = useClimber(userId);
  const p = q.data ?? null;
  const last = p?.climbing?.sessions[0];
  const sub = !p ? undefined : p.climbing === null ? 'Private account' : last ? `Last climbed ${monthDay(last.day)} at ${gymInfo(last.gym).name}` : undefined;
  // As on the You sheet: a blank circle while loading, the person icon when there is no climber to show (signed out, unfinished, gone).
  return <PageHeader person lead={<AvatarChip name={p ? p.name : q.isPending ? '' : null} size="lg" />} title={p ? p.name : q.isPending ? ' ' : 'Climber'} sub={sub} onBack={onBack} onClose={onClose} />;
}

// ----- body -----

/**
 * The page's links inside the sheet: a session row opens its session (pushed in the sheet), Show all opens a climber's
 * whole list in place, and the You sheet's Sessions row pushes your sessions page. SheetPages keeps Show all on the
 * page's own entry, so it is still open when Back brings the page back.
 */
/** The ways on from another climber's page: their follow lists, and the climbs they have sent. */
export type SocialNav = { onPeople: (side: FollowSide) => void; onClimb: (id: string) => void; onShowSends: () => void };
export type SessionNav = { onSession: (id: string) => void; allSessions: boolean; onShowAll: () => void; onSessions?: () => void; onStreak?: () => void; onCrew?: () => void; social?: SocialNav; allSends?: boolean };

type BodyProps = { userId?: string } & SessionNav;

export function ProfileBody({ userId, ...nav }: BodyProps) {
  const mine = useMine(userId);
  return mine || userId === undefined ? <MyBody nav={nav} /> : <ClimberBody userId={userId} nav={nav} />;
}

type To = '/feed' | '/projects' | '/inbox' | '/settings';

/** A You row swaps this sheet for its own (a replace, so closing that one lands on the map). */
function useGo(): (to: To) => void {
  // No router in a bare render (unit tests): the rows are still drawn, they just have nowhere to go.
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined;
  return (to) => {
    haptics.impactLight();
    void router?.navigate({ to, replace: true });
  };
}

/** Settings, in a group of its own under the rows: there signed in or not (app settings, legal, setter tools). */
function SettingsRows() {
  const go = useGo();
  return (
    <SheetRows>
      <SheetRow title="Settings" data="you-settings" attrs={{ 'data-you-row': 'settings' }} onTap={() => go('/settings')} />
    </SheetRows>
  );
}

function MyBody({ nav }: { nav: SessionNav }) {
  const me = useMe();
  const user = me.data ?? undefined;
  if (me.isPending) return <Quiet busy>Reading your profile.</Quiet>;
  // A server error is not a sign-out.
  if (me.isError) return <Retry name="me" what="Couldn't load your profile." onRetry={() => void me.refetch()} />;
  // Signed out (the sheet opens at half height, SheetPages): one line, the Sign in pill, then Settings. Nothing empty.
  if (!user)
    return (
      <div data-you-signed-out>
        <SignInPrompt text="Sign in to see your sends, your weeks and your Climber DNA." cta="Sign in" />
        <SettingsRows />
      </div>
    );
  if (user.profileComplete !== true)
    return (
      <div data-you-unfinished>
        <SignInPrompt text="Finish your profile to see your sends." cta="Finish profile" />
        <SettingsRows />
      </div>
    );
  return <MyProfile nav={nav} />;
}

/**
 * The Climber DNA's own type and actions, set from its frame (profile/dna stays as approved): the style name at the
 * title weight (800), and "Wind it up" (and its Try again) as a quiet glass pill (the kit's glass tokens, as glass.css
 * puts them on the map HUD's switch) instead of an underlined word.
 */
const DNA_FRAME = [
  '[&_[data-dna-style]]:[font-weight:800]',
  '[&_[data-dna-style]]:tracking-[-0.015em]',
  '[&_button.underline]:no-underline',
  '[&_button.underline]:ml-0',
  '[&_button.underline]:min-h-9',
  '[&_button.underline]:rounded-full',
  '[&_button.underline]:px-4',
  '[&_button.underline]:bg-white/10',
].join(' ');

function MyProfile({ nav }: { nav: SessionNav }) {
  const { slug } = useGym();
  const go = useGo();
  const progress = useProgress(true);
  const sessions = useSessions(true);
  const projects = useProjects(true);
  const inbox = useInbox(true);
  const p = progress.data;
  const list = sessions.data?.sessions;
  const walls = p ? wallsClimbed(p.wallsSent, slug) : null;
  const unread = inbox.data?.unread ?? 0;
  return (
    <div data-profile-page="me" data-you-view>
      {/* A failed read is not zero: the Sessions page's Try again in place of the numbers and chart. */}
      {sessions.isError ? (
        <Retry name="sessions" what="Couldn't load your sessions." onRetry={() => void Promise.all([sessions.refetch(), progress.isError && progress.refetch()])} />
      ) : progress.isError ? (
        <Retry name="progress" what="Couldn't load your progress." onRetry={() => void progress.refetch()} />
      ) : (
        <>
          <BigNumbers
            kind="you"
            items={[
              { key: 'month', value: list ? String(sendsThisMonth(list, gymToday(GYM_TZ))) : '–', label: 'Sends this month' },
              { key: 'hardest', value: p ? gradeLabel(p.pyramid.all.hardest) : '–', label: 'Hardest' },
              { key: 'walls', value: walls === null ? '–' : String(walls), label: 'Walls climbed' },
            ]}
          />
          <WeeksChart weeks={sessions.data?.weeks} />
        </>
      )}
      {/* The approved 3D cable helix, as is. Its height is held so the rows below do not jump while it loads. */}
      {TERRITORY_GAME && (
        <SheetRows>
          <StreakRow onTap={nav.onStreak} />
          <CrewRow onTap={nav.onCrew} />
        </SheetRows>
      )}
      <section data-helix-frame data-you-helix className={`mx-5 mt-6 min-h-[440px] rounded-[16px] bg-white/[0.04] px-4 pt-4 pb-2 lg:min-h-[520px] ${DNA_FRAME}`}>
        <ClimberDna />
      </section>
      <SheetRows>
        <SheetRow title="Projects" value={projects.data ? String(projects.data.open.length) : undefined} data="you-projects" attrs={{ 'data-you-row': 'projects' }} onTap={() => go('/projects')} />
        <SheetRow title="Sessions" value={list ? String(list.length) : undefined} data="you-sessions" attrs={{ 'data-you-row': 'sessions' }} onTap={nav.onSessions} />
        {!PARKED.feed && <SheetRow title="Feed" data="you-feed" attrs={{ 'data-you-row': 'feed' }} onTap={() => go('/feed')} />}
        <SheetRow title="Inbox" value={unread > 0 ? String(unread) : undefined} data="you-inbox" attrs={{ 'data-you-row': 'inbox' }} onTap={() => go('/inbox')} />
      </SheetRows>
      <SettingsRows />
    </div>
  );
}

/** The header of the You sheet's Sessions page. */
export function SessionsHeader({ onBack, onClose }: { onBack: () => void; onClose: () => void }) {
  return <PageHeader title="Sessions" sub="Last 12 weeks" onBack={onBack} backLabel="Back to your profile" onClose={onClose} />;
}

/** The You sheet's Sessions page: every session of the last 12 weeks (a row pushes it), then your grades and stats. */
export function SessionsBody({ onSession }: { onSession: (id: string) => void }) {
  const me = useMe();
  const progress = useProgress(true);
  const sessions = useSessions(true);
  const userId = me.data?.id;
  const p = progress.data;
  const list = sessions.data?.sessions;
  return (
    <div data-you-sessions>
      {sessions.isError ? (
        <Retry name="sessions" what="Couldn't load your sessions." onRetry={() => void sessions.refetch()} />
      ) : (
        <Sessions bare rows={userId && list ? list.map((s) => mySessionRow(userId, s)) : undefined} empty="No sessions in the last 12 weeks." nav={{ onSession, allSessions: true, onShowAll: () => {} }} />
      )}
      {progress.isError ? (
        <Retry name="progress" what="Couldn't load your progress." onRetry={() => void progress.refetch()} />
      ) : !p ? (
        <Quiet busy>Reading your progress.</Quiet>
      ) : (
        <>
          <Grades pyramid={p.pyramid.all} empty="No sends yet. Log a climb and your grades start here." />
          <Stats p={p} />
        </>
      )}
    </div>
  );
}

function WeeksChart({ weeks }: { weeks: readonly { weekStart: string; sends: number }[] | undefined }) {
  // Before the weeks arrive (or if they fail) the chart still shows eight empty weeks.
  const bars = weekBars(weeks ?? Array.from({ length: 8 }, (_, i) => ({ weekStart: String(i), sends: 0 })));
  const now = bars.at(-1)?.sends ?? 0;
  const label = `Sends per week, oldest first: ${bars.map((b) => b.sends).join(', ')}. This week: ${now}.`;
  return (
    <section aria-label="Sends per week, last 8 weeks" className="mt-7 px-5">
      <div className="flex items-baseline justify-between">
        <h3 className="text-[17px] font-semibold">Last 8 weeks</h3>
        <span className="text-[14px] tabular-nums" style={{ color: MUTED }}>
          {now} this week
        </span>
      </div>
      <div data-you-chart role="img" aria-label={label} className="mt-3 flex h-[96px] items-end gap-[7px] border-b border-white/[0.12]">
        {bars.map((b) => (
          <div
            key={b.weekStart}
            data-you-bar
            data-sends={b.sends}
            data-current={b.current || undefined}
            className="min-h-[3px] flex-1 rounded-t-[4px]"
            style={{ height: `${b.height * 100}%`, background: b.current ? ACCENT : 'rgb(255 255 255 / 0.22)' }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[12px]" style={{ color: MUTED }}>
        <span>8 weeks ago</span>
        <span>This week</span>
      </div>
    </section>
  );
}

function Stats({ p }: { p: Progress }) {
  return (
    <>
      <SectionHead title="Stats" aside="All time" />
      <SheetRows>
        {statRows(p).map((r) => (
          <InfoRow key={r.key} data={`stat-${r.key}`} title={r.title} sub={r.sub} value={r.value} />
        ))}
      </SheetRows>
    </>
  );
}

const Swatch = ({ colour }: { colour: string }) => <i aria-hidden className="inline-block size-2.5 rounded-[3px]" style={{ background: colour }} />;

/** The all-time grade pyramid as rows: flashes in the accent, sent after tries in its darker shade; the next step first. */
function Grades({ pyramid, empty }: { pyramid: Pyramid; empty: string }) {
  const max = Math.max(1, ...pyramid.rows.map((r) => r.sends));
  const step = nextStep(pyramid);
  return (
    <>
      <SectionHead
        title="Grades"
        aside={
          pyramid.sends > 0 ? (
            <span className="flex items-center gap-3 text-[13px]">
              <span className="flex items-center gap-1.5">
                <Swatch colour={ACCENT} />
                Flash
              </span>
              <span className="flex items-center gap-1.5">
                <Swatch colour={ACCENT_DEEP} />
                After tries
              </span>
            </span>
          ) : undefined
        }
      />
      {pyramid.sends === 0 ? (
        <Quiet>{empty}</Quiet>
      ) : (
        <SheetRows>
          {step && <InfoRow data="grade-next" title="Next step" value={`${step.grade} · ${step.what}`} />}
          {pyramid.rows.map((r) => {
            const after = r.sends - r.flashes;
            return (
              <div
                key={r.grade}
                data-row={`grade-${r.grade}`}
                aria-label={`V${r.grade}: ${r.sends} ${r.sends === 1 ? 'send' : 'sends'}, ${r.flashes} flashed`}
                className="grid h-[44px] grid-cols-[34px_1fr_32px] items-center gap-3 px-4"
              >
                <span aria-hidden className="text-[15px] font-semibold tabular-nums">
                  V{r.grade}
                </span>
                <span aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-[3px]">
                  {r.flashes > 0 && <span className="h-full rounded-[3px]" style={{ width: `${(r.flashes / max) * 100}%`, background: ACCENT }} />}
                  {after > 0 && <span className="h-full rounded-[3px]" style={{ width: `${(after / max) * 100}%`, background: ACCENT_DEEP }} />}
                </span>
                <span aria-hidden className="text-right text-[15px] tabular-nums" style={{ color: r.sends ? undefined : MUTED }}>
                  {r.sends}
                </span>
              </div>
            );
          })}
        </SheetRows>
      )}
    </>
  );
}

/**
 * Session rows, newest first: the first few, then all of them in place. A row opens the session inside this sheet.
 * `bare` drops the section's heading, on a page whose own header already says it (the You sheet's Sessions page).
 */
function Sessions({ rows, empty, title = 'Sessions', bare = false, nav }: { rows: SessionRowData[] | undefined; empty: string; title?: string; bare?: boolean; nav: SessionNav }) {
  if (!rows) return <Quiet busy>Reading your sessions.</Quiet>;
  const shown = nav.allSessions ? rows : rows.slice(0, FIRST_SESSIONS);
  return (
    <>
      {!bare && <SectionHead title={title} aside={rows.length > 0 ? 'Last 12 weeks' : undefined} />}
      {rows.length === 0 ? (
        <Quiet>{empty}</Quiet>
      ) : (
        <SheetRows>
          {shown.map((r) => (
            <SheetRow key={r.id} data={`session-${r.id}`} title={shortDay(r.day)} sub={sessionSub(r)} value={r.hardest ?? undefined} onTap={() => nav.onSession(r.id)} />
          ))}
          {rows.length > shown.length && <SheetRow data="sessions-all" title={`Show all ${rows.length} sessions`} chevron={false} onTap={nav.onShowAll} />}
        </SheetRows>
      )}
    </>
  );
}

// ----- another climber -----

function ClimberBody({ userId, nav }: { userId: string; nav: SessionNav }) {
  const me = useMe();
  const q = useClimber(userId);
  // The worker answers 401 signed out and 403 while the profile is unfinished: both are told what to do, not "Couldn't load".
  if (signedOut(q.error) || (me.isSuccess && !me.data)) return <SignInPrompt text="Sign in to see this climber." cta="Sign in" />;
  if (me.data && me.data.profileComplete !== true) return <SignInPrompt text="Finish your profile to see this climber." cta="Finish profile" />;
  if (q.isPending) return <Quiet busy>Loading.</Quiet>;
  if (q.isError) return <Retry name="climber" what="Couldn't load this climber." onRetry={() => void q.refetch()} />;
  const p = q.data;
  if (!p) return <Quiet>This climber isn't available.</Quiet>;
  const c = p.climbing;
  return (
    <div data-profile-page={p.userId}>
      {!p.own && (p.followable || p.following) && <FollowTile id={p.userId} following={p.following} />}
      {nav.social && p.follows && <FollowLine follows={p.follows} onPeople={nav.social.onPeople} />}
      {!c ? (
        <Quiet>This account is private.</Quiet>
      ) : (
        <>
          <BigNumbers
            items={[
              { key: 'sends', value: String(c.pyramid.all.sends), label: 'Sends' },
              { key: 'hardest', value: gradeLabel(c.hardest), label: 'Hardest' },
              { key: 'flash', value: gradeLabel(c.hardestFlash), label: 'Best flash' },
            ]}
          />
          {nav.social && <SendsUpNow up={p.up} all={nav.allSends === true} onShowAll={nav.social.onShowSends} onClimb={nav.social.onClimb} />}
          <Grades pyramid={c.pyramid.all} empty="No sends to show yet." />
          <Sessions title="Recent sessions" rows={c.sessions.map(climberSessionRow)} empty="No public sessions in the last 12 weeks." nav={nav} />
        </>
      )}
    </div>
  );
}

/** Follow: the sheet's one filled action until it is on; Following is plain glass with a check. Optimistic (useFollow). */
function FollowTile({ id, following }: { id: string; following: boolean }) {
  const { on, busy, error, toggle } = useFollow(id, following);
  return (
    <div className="px-5 pt-4">
      <GlassTile
        name="follow"
        fill={!on}
        label={on ? 'Following. Tap to unfollow.' : 'Follow'}
        onTap={() => {
          if (busy) return;
          haptic('commit');
          void toggle();
        }}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full text-[16px] font-semibold"
      >
        <RemixIcon name={on ? 'check' : 'add'} className="size-5" />
        {on ? 'Following' : 'Follow'}
      </GlassTile>
      {error && (
        <p role="alert" className="pt-2 text-[13px]" style={{ color: MUTED }}>
          Couldn’t save. Try again.
        </p>
      )}
    </div>
  );
}
