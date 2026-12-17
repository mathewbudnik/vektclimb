// The session page (spec 2026-12-06-sessions-feed, call 4), in the Strava pass. From the top: back, "Session", Share;
// who and where with a ⋯; the title; the stats; the walls taken; today's goals (own session of today, game on); "N climbs"; Respect; "N comments" and the field.
// `SessionView` is router-free (tests render it with the query seeded); `SessionScreen` is the route.
import { Link, useParams, useRouter, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { holdFill, type SessionDetail } from '@vekt/shared';
import { BetaPlayer } from '../beta/BetaPlayer';
import { useBetaStatus } from '../beta/useBeta';
import { HeartRateRow } from '../health/HeartRateRow';
import { useRef, useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { RemixIcon } from '../design/remixIcons';
import { useSheet } from '../design/sheetContext';
import { PostMenu, privateNote, sessionTitle, shareTitle } from '../feed/cards/SessionCard';
import { Avatar, GYM_TZ, Header, PersonAvatarLink, PersonName, Stats, gymName, inkOf, quiet } from '../feed/cards/parts';
import { RespectBar, sessionRespectCache } from '../feed/Respect';
import { sessionPath } from '../feed/share';
import { ShareNote, useShare } from '../feed/ShareNote';
import { WallDrawing } from '../feed/WallDrawing';
import { holdHex } from '../feed/glass/feedItems';
import { useGameOn } from '../gym/useGameOn';
import { PersonMenu } from '../safety/PersonMenu';
import { useMe } from '../session';
import { Comments } from './Comments';
import { useAscentMenu } from './AscentMenu';
import { refreshAfterAscentChange, whereToAfter, type AscentChange } from './ascentApi';
import { climbTryNote } from './sessionCopy';
import { problemHref } from '../spray/problemNav';
import { openProblem } from '../spray/socialCopy';
import { NOT_SCORED } from './SessionsSection';
import { TodayGoalsList } from './TodayGoalsList';
import { gymToday } from '../log/checkIn';
import { idFromParam, sessionDetailKey, useSessionDetail } from './useSessionDetail';
import { PARKED } from '../parked';

/** The 8 px tile band between sections. */
const band = 'h-2 shrink-0 bg-tile';

const part = (at: number, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: GYM_TZ, ...opts }).format(at);

/** "Tue 3 Dec · 6:12 PM", read in the gym's timezone. Built from parts so no locale comma sneaks in. */
export const startLabel = (at: number): string =>
  `${part(at, { weekday: 'short' })} ${part(at, { day: 'numeric' })} ${part(at, { month: 'short' })} · ${part(at, { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ')}`;

/** "1h 42m", "2h", "48m". */
export const duration = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
};

/** Time at the gym only with a check-in (call 4); then Sends, Flashes, Hardest, Walls taken; Tries on your own, once you counted some. */
export const statsOf = (d: SessionDetail): [string, string | number][] => [
  ...(d.minutes != null ? [['Time at the gym', duration(d.minutes)] as [string, string]] : []),
  ['Sends', d.sends],
  ['Flashes', d.flashes],
  ['Hardest', d.hardest ?? '–'],
  ['Walls taken', d.piecesTaken.length],
  ...(d.tries ? [['Tries', d.tries] as [string, number]] : []),
];

function BackButton({ go }: { go: (href: string) => void }) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => (window.history.length > 1 ? router.history.back() : go(PARKED.feed ? '/' : '/feed'))}
      className="vekt-press grid size-11 place-items-center"
    >
      <RemixIcon className="size-6" name="arrowLeft" />
    </button>
  );
}

type Menu = { trigger: ReactNode; panel: ReactNode };

/** One of your own sends: the row with its ⋯, and the confirm or Edit panel under it. */
function OwnClimbRow({ c, detail, gameOn, onChanged, onGone }: { c: SessionDetail['climbs'][number]; detail: SessionDetail; gameOn: boolean; onChanged: (change: AscentChange) => void; onGone: () => void }) {
  const menu = useAscentMenu({ c, sessionDay: detail.day, gameOn, onChanged, onGone });
  return <ClimbRow c={c} menu={menu} />;
}

const RING = 'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';

/** A spray wall send: the server's label, no hold dot and no ⋯ menu (its edit and undo live on the problem page), and a link there. */
function SprayClimbRow({ c, problemId, available, go }: { c: SessionDetail['climbs'][number]; problemId: string; available: boolean; go: (href: string) => void }) {
  const href = problemHref(problemId, null);
  const cells = (
    <>
      <span className="min-w-[34px] text-[15px] font-semibold tabular-nums">{c.grade}</span>
      {c.problemName ? (
        <span className="flex min-w-0 shrink flex-col">
          <span className="truncate text-[15px]">{c.problemName}</span>
          <span className={`${quiet} truncate`}>{c.wall}</span>
        </span>
      ) : (
        <span className="min-w-0 shrink truncate text-[15px]">{c.wall}</span>
      )}
      <span className={`${quiet} min-w-0 flex-1 shrink-[2] truncate text-right`}>{climbTryNote(c)}</span>
    </>
  );
  return (
    <li data-session-climb={c.ascentId} data-scored="true" className="flex flex-col border-t border-hair px-4">
      {!available ? (
        <div className="flex min-h-11 items-center gap-2.5 py-3">{cells}</div>
      ) : (
      <a
        href={href}
        aria-label={openProblem(c.problemName ? `${c.grade} ${c.problemName}` : c.grade, c.wall)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          go(href);
        }}
        className={`vekt-press flex min-h-11 items-center gap-2.5 py-3 ${RING}`}
      >
        {cells}
      </a>
      )}
      {c.note ? (
        <p data-session-note className={`${quiet} pb-3 whitespace-pre-line break-words`}>
          {c.note}
        </p>
      ) : null}
    </li>
  );
}

function ClimbRow({ c, menu }: { c: SessionDetail['climbs'][number]; menu?: Menu }) {
  const hex = holdFill(c.holdHex ?? holdHex(c.hold)) ?? 'transparent';
  // A game-off send is a plain send: the game is off at that gym, so nothing was missed.
  const missed = !c.scored && c.reason !== 'game_off';
  const right = missed && c.reason ? `Not scored: ${NOT_SCORED[c.reason]}` : missed ? 'Not scored' : climbTryNote(c);
  return (
    <li data-session-climb={c.ascentId} data-scored={!missed} className="flex flex-col border-t border-hair px-4">
      <div className="flex min-h-[52px] items-center gap-2.5">
        <span className="size-2 shrink-0 rounded-full ring-1 ring-fg/35" style={{ background: hex }} aria-hidden="true" />
        <span className={`min-w-[34px] text-[15px] font-semibold tabular-nums ${missed ? 'text-fg-muted' : ''}`}>{c.grade}</span>
        <span className={`min-w-0 shrink truncate text-[15px] ${missed ? 'text-fg-muted' : ''}`}>
          {c.wall}
          <span className="sr-only">, {c.hold.toLowerCase()}</span>
        </span>
        {/* The note takes what's left and shrinks twice as fast as the wall name, so a short name stays whole beside the play button. */}
        <span className={`${quiet} min-w-0 flex-1 shrink-[2] truncate text-right`}>{right}</span>
        {c.clipId && <WatchBeta climbId={c.climbId} clipId={c.clipId} name={`${c.grade} ${c.hold}`} label={`Watch beta, ${c.grade} ${c.wall}`} />}
        {menu?.trigger}
      </div>
      {c.note ? (
        <p data-session-note className={`${quiet} pb-3 whitespace-pre-line break-words`}>
          {c.note}
        </p>
      ) : null}
      {menu?.panel}
    </li>
  );
}

/** The climber's clip on this climb: opens the player there. Nothing while beta is off. */
function WatchBeta({ climbId, clipId, name, label }: { climbId: string; clipId: string; name: string; label: string }) {
  const beta = useBetaStatus();
  const [open, setOpen] = useState(false);
  if (!beta.enabled) return null;
  return (
    <>
      <button type="button" data-session-beta={clipId} aria-label={label} onClick={() => setOpen(true)} className="vekt-press -mr-2.5 grid size-11 shrink-0 place-items-center">
        <RemixIcon name="playCircle" className="size-6" />
      </button>
      {open && <BetaPlayer climbId={climbId} name={name} startClipId={clipId} onClose={() => setOpen(false)} />}
    </>
  );
}

function Body({ detail, now, focusComment, share, shareNote, go }: { detail: SessionDetail; now: number; focusComment: boolean; share: () => void; shareNote: ReactNode; go: (href: string) => void }) {
  const qc = useQueryClient();
  const gameOn = useGameOn();
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const refresh = () => void qc.invalidateQueries({ queryKey: sessionDetailKey(detail.id) });
  // A delete or a day move changes more than this page; the last climb gone leaves it (it would now say "isn't available").
  const changed = (change: AscentChange) => {
    const where = whereToAfter(change, detail.id, detail.climbs.length);
    void refreshAfterAscentChange(qc);
    if (where === 'back') {
      if (window.history.length > 1) router.history.back();
      else void router.navigate({ href: '/you' });
    } else if (where !== 'stay') void router.navigate({ href: sessionPath(where.to) });
  };
  const ink = inkOf(detail.person, detail.own);
  const inks = Object.fromEntries(detail.piecesTaken.map((w) => [w, ink]));
  const n = detail.climbs.length;
  const more = detail.own ? <PostMenu card={detail} onSaved={refresh} /> : <PersonMenu userId={detail.person.userId} name={detail.person.name} className="-mr-2" onChanged={refresh} labels={{ report: 'Report climber' }} />;

  return (
    <article data-session-page={detail.id} data-private={detail.private || undefined} className="flex min-h-full shrink-0 flex-col">
      <div className="flex flex-col pt-3.5">
        <Header
          avatar={
            <PersonAvatarLink person={detail.person} you={detail.own} go={go}>
              <Avatar name={detail.person.name} you={detail.own} />
            </PersonAvatarLink>
          }
          name={<PersonName person={detail.person} you={detail.own} go={go} />}
          meta={`${startLabel(detail.startAt)} · ${gymName(detail.gym)}`}
          right={more}
        />
        <h2 className="px-4 pt-2.5 text-[17px] leading-snug font-semibold">{sessionTitle(detail)}</h2>
        <Stats items={statsOf(detail)} />
        {detail.own && <HeartRateRow detail={detail} />}
        {detail.piecesTaken.length > 0 && <WallDrawing gym={detail.gym} wallIds={detail.piecesTaken} inks={inks} />}
      </div>
      {detail.own && gameOn && detail.day === gymToday(GYM_TZ) && (
        <>
          <div className={band} aria-hidden="true" />
          <TodayGoalsList gym={detail.gym} day={detail.day} />
        </>
      )}
      {/* A day with only tries has no climbs to list: its tries are in the stats. */}
      {n > 0 && (
        <>
          <div className={band} aria-hidden="true" />
          <section aria-label="Climbs" className="flex flex-col">
            <h2 className="px-4 pt-4 pb-1.5 text-[15px] font-semibold tabular-nums">
              {n} {n === 1 ? 'climb' : 'climbs'}
            </h2>
            <ul data-session-climbs className="flex flex-col">
              {detail.climbs.map((c) => (c.spray ? <SprayClimbRow key={c.ascentId} c={c} problemId={c.spray.problemId} available={c.spray.problemAvailable} go={go} /> : detail.own ? <OwnClimbRow key={c.ascentId} c={c} detail={detail} gameOn={gameOn} onChanged={changed} onGone={() => void refreshAfterAscentChange(qc)} /> : <ClimbRow key={c.ascentId} c={c} />))}
            </ul>
          </section>
        </>
      )}
      <div className={band} aria-hidden="true" />
      {detail.private ? (
        <div data-session-private className="flex flex-col gap-0.5 px-4 pt-3.5 pb-4">
          <p className="text-[15px] font-semibold text-fg-muted">Private</p>
          <p className={quiet}>{privateNote(gameOn)}</p>
        </div>
      ) : (
        <div className="pt-1">
          <RespectBar
            sessionId={detail.id}
            tally={detail.reactions}
            own={detail.own}
            name={detail.person.name}
            cache={sessionRespectCache(detail.id)}
            onComment={() => input.current?.focus()}
            onShare={share}
          />
        </div>
      )}
      {shareNote}
      {/* No wrapper: the field's sticky box is the whole page, so it stays on screen from the top. */}
      <Comments detail={detail} now={now} input={input} autoFocus={focusComment} go={go} />
    </article>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;
}

/** The page for one session id. Router-free: links go through `go`, the back control comes in as `back`. Inside a glass sheet it drops the page frame. */
export function SessionView({ id, go, back, focusComment = false }: { id: string; go: (href: string) => void; back?: ReactNode; focusComment?: boolean }) {
  const { inSheet } = useSheet();
  const q = useSessionDetail(id);
  const [now] = useState(() => Date.now());
  const { note, share: shareLink } = useShare();
  const share = () => {
    if (q.data) void shareLink(shareTitle(q.data), `${location.origin}${sessionPath(q.data.id)}`);
  };

  let body: ReactNode;
  if (q.isPending) body = <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the session</p></Quiet>;
  else if (q.isError)
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Could not load this session.</p>
        <button type="button" onClick={() => void q.refetch()} className="vekt-press inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">
          Try again
        </button>
      </Quiet>
    );
  else if (q.data === null)
    body = (
      <Quiet>
        <p data-session-missing className="text-[17px] leading-[1.4]">This session isn't available.</p>
        <a
          href={PARKED.feed ? '/' : '/feed'}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            go(PARKED.feed ? '/' : '/feed');
          }}
          className="vekt-press inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4"
        >
          {PARKED.feed ? 'Back to the map' : 'Back to Feed'}
        </a>
      </Quiet>
    );
  else body = <Body detail={q.data} now={now} focusComment={focusComment} share={share} shareNote={<ShareNote note={note} />} go={go} />;

  const shareButton = q.data ? (
    <button type="button" aria-label="Share this session" data-session-share onClick={share} className="vekt-press -mr-1 grid size-11 place-items-center">
      <RemixIcon className="size-6" name="share" />
    </button>
  ) : null;

  // A sheet has its own grabber, title and close: no app bar, no back.
  if (inSheet) return <div className="mx-auto flex w-full max-w-xl flex-col">{body}</div>;
  return (
    <Frame title="Session" back={back} action={shareButton}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
    </Frame>
  );
}

/** `?comment=1` (the feed's Comment button), as the router parses it: true, 1 or "1". */
export const commentFromSearch = (search: unknown): boolean => {
  const v = (search as { comment?: unknown } | null)?.comment;
  return v === true || v === 1 || v === '1' || v === 'true';
};

/** The route: signed out (or no profile yet) gets the app's usual sign-in prompt. */
export function SessionScreen() {
  const me = useMe();
  const router = useRouter();
  const params = useParams({ strict: false }) as { id?: string };
  const search = useSearch({ strict: false });
  const go = (href: string) => void router.navigate({ href });
  const user = me.data ?? undefined;
  const back = <BackButton go={go} />;

  if (me.isPending || me.isError || !user || !user.profileComplete)
    return (
      <Frame title="Session" back={back}>
        <Quiet>
          {me.isPending ? (
            <p className="text-[15px] text-fg-muted" aria-busy="true">Loading the session</p>
          ) : me.isError ? (
            <>
              <p role="alert" className="text-[17px] font-semibold">Could not load this session.</p>
              <button type="button" onClick={() => void me.refetch()} className="vekt-press inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">
                Try again
              </button>
            </>
          ) : (
            <>
              <p className="text-[17px] leading-[1.4]">Sign in to see this session.</p>
              <Link to="/onboarding" className="vekt-cta text-[15px]">
                {user ? 'Finish profile' : 'Sign in'}
              </Link>
            </>
          )}
        </Quiet>
      </Frame>
    );

  return <SessionView id={idFromParam(params.id ?? '')} go={go} back={back} focusComment={commentFromSearch(search)} />;
}
