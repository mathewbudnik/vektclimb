// One session inside a glass sheet (mapfirst/sheets/SessionSheet.tsx, and a session row on the profile sheet): the day
// and gym in the header, who climbed it, the numbers strip and Fist bump (R7's climb sheet: stats strip, one filled
// action), then the climbs as rows that lead with the grade in a squircle of the hold colour (Kaya's climb rows, R7's
// title chip). Data: GET /api/sessions/:user/:gym/:day (useSessionDetail), the cache the old session page shares.
// Comments, the post menu and the private switch stay on the old session page for now.
import { useQueryClient } from '@tanstack/react-query';
import { gymInfo, parseSessionId, type SessionDetail } from '@vekt/shared';
import { useState } from 'react';
import { haptic } from '../design/haptics';
import { RemixIcon } from '../design/remixIcons';
import { GlassTile, SheetRow, SheetRows } from '../design/sheetKit';
import { HOLD_HEX, privateNote } from '../feed/cards/SessionCard';
import { GYM_TZ, opensPage } from '../feed/cards/parts';
import { respectCount, respected, sessionRespectCache, toggleRespect } from '../feed/Respect';
import { useGameOn } from '../gym/useGameOn';
import { useMe } from '../session';
import { fistBumps, longDay, shortDay, timeOfDay } from '../you/profileSheet';
import { GradeSquircle, MUTED, PageHeader, Quiet, Retry, SignInPrompt } from '../you/sheetParts';
import { duration } from './SessionPage';
import { climbTryNote } from './sessionCopy';
import { useSessionDetail } from './useSessionDetail';

type Climb = SessionDetail['climbs'][number];

/** "Silver Street · 6:12 PM · 1h 42m": where, when it started, and the time at the gym when a check-in measured it. */
export function sessionWhen(d: Pick<SessionDetail, 'gym' | 'startAt' | 'minutes'>): string {
  return [gymInfo(d.gym).name, timeOfDay(d.startAt, GYM_TZ), d.minutes != null ? duration(d.minutes) : null].filter((p) => p !== null).join(' · ');
}

/**
 * The day from the id at once ("Thursday, Dec 10"; "Thu, Dec 10" beside a Back button, where the row is shorter), the
 * gym and start time once the session is in.
 */
export function SessionHeader({ id, onBack, onClose }: { id: string; onBack?: () => void; onClose: () => void }) {
  const q = useSessionDetail(id);
  const d = q.data ?? null;
  const day = d?.day ?? parseSessionId(id)?.day;
  const gym = d?.gym ?? parseSessionId(id)?.gym;
  const title = day ? (onBack ? shortDay(day) : longDay(day)) : 'Session';
  const sub = d ? sessionWhen(d) : gym ? gymInfo(gym).name : undefined;
  return <PageHeader title={title} sub={sub} onBack={onBack} onClose={onClose} />;
}

export function SessionBody({ id, onClimber }: { id: string; onClimber?: (userId: string) => void }) {
  const me = useMe();
  const q = useSessionDetail(id);
  const user = me.data ?? undefined;
  if (me.isPending) return <Quiet busy>Loading the session.</Quiet>;
  // A server error is not a sign-out.
  if (me.isError) return <Retry name="session" what="Couldn't load this session." onRetry={() => void me.refetch()} />;
  if (!user || user.profileComplete !== true) return <SignInPrompt text="Sign in to see this session." cta={user ? 'Finish profile' : 'Sign in'} />;
  if (q.isPending) return <Quiet busy>Loading the session.</Quiet>;
  if (q.isError) return <Retry name="session" what="Couldn't load this session." onRetry={() => void q.refetch()} />;
  if (!q.data) return <Quiet>This session isn't available.</Quiet>;
  return <Session d={q.data} onClimber={onClimber} />;
}

function Session({ d, onClimber }: { d: SessionDetail; onClimber?: (userId: string) => void }) {
  const gameOn = useGameOn();
  const n = d.climbs.length;
  const stats: [string, string][] = [
    ['Sends', String(d.sends)],
    ['Flashes', String(d.flashes)],
    ['Hardest', d.hardest ?? '–'],
    ...(d.private ? [] : [['Fist bumps', String(respectCount(d.reactions))] as [string, string]]),
  ];
  return (
    <div data-session-sheet={d.id} data-private={d.private || undefined}>
      {/* Who climbed it, to their profile inside the same sheet. */}
      {opensPage(d.person, d.own) && onClimber && (
        <SheetRows>
          <SheetRow data="person" title={d.person.name} onTap={() => onClimber(d.person.userId)} />
        </SheetRows>
      )}
      <div data-session-stats className={`mt-5 grid px-5 ${stats.length === 4 ? 'grid-cols-[repeat(3,minmax(0,1fr))_auto]' : 'grid-cols-3'}`}>
        {stats.map(([k, v], i) => (
          <div key={k} className={`min-w-0 px-3 first:pl-0 last:pr-0 ${i ? 'border-l border-white/[0.1]' : ''}`}>
            <div className="type-caption truncate text-[#8E8D95]">{k}</div>
            <div className="mt-0.5 text-[17px] font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      {!d.own && !d.private && <FistBump d={d} />}
      {d.private && (
        <p data-session-private className="px-5 pt-4 text-[15px] leading-[1.4]" style={{ color: MUTED }}>
          Private. {privateNote(gameOn)}
        </p>
      )}
      {n > 0 ? (
        <>
          <h3 className="mt-8 -mb-2 px-5 text-[17px] font-semibold tabular-nums">
            {n} {n === 1 ? 'climb' : 'climbs'}
          </h3>
          <SheetRows>
            {d.climbs.map((c) => (
              <ClimbRow key={c.ascentId} c={c} />
            ))}
          </SheetRows>
        </>
      ) : (
        // A day with only tries has no climbs to list.
        <Quiet>No climbs sent this day.</Quiet>
      )}
    </div>
  );
}

/**
 * Fist bump: the sheet's one filled action until it is given; then plain glass, filled thumb. Optimistic (toggleRespect):
 * if the worker refuses, it flips back and says so, as Follow does.
 */
function FistBump({ d }: { d: SessionDetail }) {
  const qc = useQueryClient();
  const [failed, setFailed] = useState(false);
  const on = respected(d.reactions);
  const total = respectCount(d.reactions);
  return (
    <div className="px-5 pt-5">
      <GlassTile
        name="fist-bump"
        fill={!on}
        label={on ? `You gave ${d.person.name} a fist bump. ${fistBumps(total)}. Tap to take it back.` : `Give ${d.person.name} a fist bump`}
        onTap={() => {
          haptic('commit');
          setFailed(false);
          void toggleRespect(qc, sessionRespectCache(d.id), d.id).then((ok) => setFailed(!ok));
        }}
        className="flex h-[50px] w-full items-center justify-center gap-2 rounded-full text-[16px] font-semibold"
      >
        <RemixIcon name="thumbUp" filled={on} className="size-5" />
        {on ? 'Fist bumped' : 'Fist bump'}
      </GlassTile>
      {failed && (
        <p role="alert" className="pt-2 text-[13px]" style={{ color: MUTED }}>
          Couldn’t save your fist bump. Try again.
        </p>
      )}
    </div>
  );
}

/** One send: grade squircle, wall (a spray problem's name over its wall), and how it went at the end. */
function ClimbRow({ c }: { c: Climb }) {
  const hex = c.spray ? null : (c.holdHex ?? HOLD_HEX[c.hold] ?? null);
  // A game-off send is a plain send: the game is off at that gym, so nothing was missed.
  const missed = !c.scored && c.reason !== 'game_off' && !c.spray;
  const right = missed ? 'Not scored' : climbTryNote(c);
  const name = c.spray && c.problemName ? c.problemName : c.wall;
  const sub = c.spray && c.problemName ? c.wall : (c.note ?? undefined);
  return (
    <div
      data-sheet-climb={c.ascentId}
      data-scored={!missed}
      role="group"
      aria-label={`${c.grade}${c.spray ? '' : ` ${c.hold.toLowerCase()}`}, ${name}${right ? `. ${right}` : ''}`}
      className={`flex w-full items-center gap-3 px-4 ${sub ? 'min-h-[60px] py-2' : 'h-[50px]'}`}
    >
      <GradeSquircle grade={c.grade} hex={hex} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px]" style={missed ? { color: MUTED } : undefined}>
          {name}
        </span>
        {sub && (
          <span className="block text-[13px] break-words whitespace-pre-line" style={{ color: MUTED }}>
            {sub}
          </span>
        )}
      </span>
      <span className="shrink-0 text-[15px] tabular-nums" style={{ color: MUTED }}>
        {right}
      </span>
    </div>
  );
}
