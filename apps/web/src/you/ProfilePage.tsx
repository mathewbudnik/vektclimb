// The profile page inside the glass profile sheet (mapfirst/sheets/ProfileSheet.tsx), from the halftone-map mock-up's
// You sheet (lab/halftone-map/R7.tsx YouSheet, round 9): the initial, name and gym; level and XP; three large numbers;
// the last 8 weeks; the Climber DNA helix as approved (profile/dna, untouched); then stats, grades and sessions as plain
// rows. A session row opens that session inside the same sheet. Another climber is the same page from
// GET /api/climbers/:id with a glass Follow, and no level, chart or DNA (that endpoint has none). Crews, divisions and
// trophies are parked (parked.ts): nothing here leads to them.
import { gymInfo, type Progress, type Pyramid } from '@vekt/shared';
import { motion, useReducedMotion } from 'motion/react';
import { signedOut } from '../climber/api';
import { useClimber } from '../climber/useClimber';
import { useFollow } from '../climber/useFollow';
import { haptic } from '../design/haptics';
import { RemixIcon } from '../design/remixIcons';
import { GlassTile, SheetRow, SheetRows } from '../design/sheetKit';
import { GYM_TZ } from '../feed/cards/parts';
import { useGym } from '../gym/GymContext';
import { useGameOn } from '../gym/useGameOn';
import { gymToday } from '../log/checkIn';
import { ClimberDna } from '../profile/dna/ClimberDna';
import { useProgress } from '../profile/progress/useProgress';
import { useProfile } from '../profile/useProfile';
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
import { ACCENT, ACCENT_DEEP, BigNumbers, InfoRow, Initial, MUTED, PageHeader, QUIET, Quiet, Retry, SectionHead, SignInPrompt } from './sheetParts';
import { wallsClimbed, weekBars } from './youStats';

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
  const name = user ? user.displayName : me.isPending ? '' : 'You';
  return (
    <PageHeader person lead={<Initial name={user || me.isPending ? name : null} />} title={name || ' '} sub={info.name} onBack={onBack} onClose={onClose}>
      {gameOn && profile.data && <LevelRow level={profile.data.level} xpToNext={profile.data.xpToNext} collapsed={collapsed} />}
    </PageHeader>
  );
}

/** Level and the XP bar under the name. Folds away once the page scrolls (adaptive chrome), back near the top. */
function LevelRow({ level, xpToNext, collapsed }: { level: number; xpToNext: number; collapsed: boolean }) {
  const reduced = useReducedMotion() ?? false;
  const share = levelShare(level, xpToNext);
  const next = xpToNextLabel(level, xpToNext);
  return (
    <motion.div
      data-profile-level={level}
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
  return <PageHeader person lead={<Initial name={p?.name ?? ''} />} title={p ? p.name : q.isPending ? ' ' : 'Climber'} sub={sub} onBack={onBack} onClose={onClose} />;
}

// ----- body -----

/**
 * The session list's links: a row opens its session (pushed in the sheet), and Show all. SheetPages keeps Show all on
 * the page's own entry, so it is still open when Back brings the page back.
 */
export type SessionNav = { onSession: (id: string) => void; allSessions: boolean; onShowAll: () => void };

type BodyProps = { userId?: string } & SessionNav;

export function ProfileBody({ userId, ...nav }: BodyProps) {
  const mine = useMine(userId);
  return mine || userId === undefined ? <MyBody nav={nav} /> : <ClimberBody userId={userId} nav={nav} />;
}

function MyBody({ nav }: { nav: SessionNav }) {
  const me = useMe();
  const user = me.data ?? undefined;
  if (me.isPending) return <Quiet busy>Reading your profile.</Quiet>;
  // A server error is not a sign-out.
  if (me.isError) return <Retry name="me" what="Couldn't load your profile." onRetry={() => void me.refetch()} />;
  if (!user) return <SignInPrompt text="Sign in to see your sends, your weeks and your Climber DNA." cta="Sign in" />;
  if (user.profileComplete !== true) return <SignInPrompt text="Finish your profile to see your sends." cta="Finish profile" />;
  return <MyProfile userId={user.id} nav={nav} />;
}

function MyProfile({ userId, nav }: { userId: string; nav: SessionNav }) {
  const { slug } = useGym();
  const progress = useProgress(true);
  const sessions = useSessions(true);
  const p = progress.data;
  const list = sessions.data?.sessions;
  const walls = p ? wallsClimbed(p.wallsSent, slug) : null;
  return (
    <div data-profile-page="me">
      <BigNumbers
        items={[
          { key: 'month', value: list ? String(sendsThisMonth(list, gymToday(GYM_TZ))) : '–', label: 'Sends this month' },
          { key: 'hardest', value: p ? gradeLabel(p.pyramid.all.hardest) : '–', label: 'Hardest' },
          { key: 'walls', value: walls === null ? '–' : String(walls), label: 'Walls climbed' },
        ]}
      />
      <WeeksChart weeks={sessions.data?.weeks} />
      {/* The approved 3D cable helix, as is. Its height is held so the rows below do not jump while it loads. */}
      <section data-helix-frame className="mx-5 mt-6 min-h-[440px] rounded-[16px] bg-white/[0.04] px-4 pt-4 pb-2 lg:min-h-[520px]">
        <ClimberDna />
      </section>
      {progress.isError ? (
        <Retry name="progress" what="Couldn't load your progress." onRetry={() => void progress.refetch()} />
      ) : !p ? (
        <Quiet busy>Reading your progress.</Quiet>
      ) : (
        <>
          <Stats p={p} />
          <Grades pyramid={p.pyramid.all} empty="No sends yet. Log a climb and your grades start here." />
        </>
      )}
      {sessions.isError ? (
        <Retry name="sessions" what="Couldn't load your sessions." onRetry={() => void sessions.refetch()} />
      ) : (
        <Sessions rows={list?.map((s) => mySessionRow(userId, s))} empty="No sessions in the last 12 weeks." nav={nav} />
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
      <div data-profile-chart role="img" aria-label={label} className="mt-3 flex h-[96px] items-end gap-[7px] border-b border-white/[0.12]">
        {bars.map((b) => (
          <div
            key={b.weekStart}
            data-current={b.current || undefined}
            className="min-h-[3px] flex-1 rounded-t-[4px]"
            style={{ height: `${b.height * 100}%`, background: b.current ? ACCENT : 'rgb(255 255 255 / 0.22)' }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[12px]" style={{ color: QUIET }}>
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
                <span aria-hidden className="text-right text-[15px] tabular-nums" style={{ color: r.sends ? undefined : QUIET }}>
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

/** Session rows, newest first: the first few, then all of them in place. A row opens the session inside this sheet. */
function Sessions({ rows, empty, title = 'Sessions', nav }: { rows: SessionRowData[] | undefined; empty: string; title?: string; nav: SessionNav }) {
  if (!rows) return <Quiet busy>Reading your sessions.</Quiet>;
  const shown = nav.allSessions ? rows : rows.slice(0, FIRST_SESSIONS);
  return (
    <>
      <SectionHead title={title} aside={rows.length > 0 ? 'Last 12 weeks' : undefined} />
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
  const q = useClimber(userId);
  if (signedOut(q.error)) return <SignInPrompt text="Sign in to see this climber." cta="Sign in" />;
  if (q.isPending) return <Quiet busy>Loading.</Quiet>;
  if (q.isError) return <Retry name="climber" what="Couldn't load this climber." onRetry={() => void q.refetch()} />;
  const p = q.data;
  if (!p) return <Quiet>This climber isn't available.</Quiet>;
  const c = p.climbing;
  return (
    <div data-profile-page={p.userId}>
      {!p.own && (p.followable || p.following) && <FollowTile id={p.userId} following={p.following} />}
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
        className="flex h-[50px] w-full items-center justify-center gap-2 rounded-full text-[16px] font-semibold"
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
