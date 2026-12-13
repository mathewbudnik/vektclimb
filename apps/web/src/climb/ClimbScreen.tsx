// The climb page: one climb's grade, wall, set date, setters, tags, crowd grade and who has sent it, with the same
// log, try and project actions as the wall sheet (same queues). No scout, bounty or first-ascent content. With the
// game on, a line above Your history says the wall's race, and the line after a send says its XP and what it did to
// the wall (territory-core plan 2026-12-12, which reverses the game-free climb page); with it off, nothing of the game
// shows. `ClimbView` is route-free (tests render it with the data mocked); `ClimbScreen` is the route.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useRouter, useRouterState } from '@tanstack/react-router';
import { gradeLabelOf, holdName, isGymSlug, sessionId, type ClimbPage, type GymPayload, type GymSlug, type Sessions } from '@vekt/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { dayFor, earliestDay, gymToday } from '../log/checkIn';
import { saveNote } from '../log/NoteStep';
import { saveRating } from '../log/RateStep';
import { rateQueue } from '../log/rateQueue';
import { ordinal } from '../log/TickRows';
import { fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { GymMap } from '../map/GymMap';
import { zoneShapes } from '../map/zoneOutlines';
import { SESSIONS_KEY, useSessions } from '../sessions/useSessions';
import { LogSendSheet, type LogSendChoice } from './LogSendSheet';
import { Frame } from '../design/Frame';
import { RemixIcon } from '../design/remixIcons';
import { usePrevious } from '../design/useTurnedOn';
import { haptic, pressFeedback } from '../design/haptics';
import { GYM_TZ, quiet } from '../feed/cards/parts';
import { useGym } from '../gym/GymContext';
import { notices, type LogResult } from '../map/WallSheet';
import { ClimbSendResult } from './ClimbSendResult';
import { ClimbRaceLine } from './ClimbRaceLine';
import { ClimbGoalLine } from './ClimbGoalLine';
import { pillLine, todayGoals } from '../sessions/todayGoals';
import { useGameOn } from '../gym/useGameOn';
import { shortDate } from '../map/territoryCopy';
import { useClimbState, useProjectToggle, useTry } from '../projects/useClimbState';
import { TagOnly, tagRunFor } from '../log/TagOnly';
import type { TickRun } from '../log/TickMoment';
import { skillLabel } from '../log/tags';
import { cachedFix, useLogQueue, type LogOutcome } from '../log/useLogQueue';
import { sendFailed } from './sendResult';
import { ListsGate } from '../lists/AddToList';
import { useMe } from '../session';
import { MissingClimbLink } from '../missing/MissingClimbLink';
import { Sheet } from '../safety/PersonMenu';
import { ReportSheet } from '../safety/ReportSheet';
import { useNameFor } from '../safety/useNameFor';
import { useSent } from '../sent/useSent';
import { ClimbComments } from './ClimbComments';
import { ClimbTimer } from './ClimbTimer';
import { RatingPanel } from './RatingPanel';
import { climbPageKey, useClimbPage, type ClimbOffline } from './useClimbPage';

const link = 'vekt-press inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4';
const band = 'h-2 shrink-0 bg-tile';

/** The map with this climb's wall open. */
export const mapHref = (wallId: string, gym: string): string => `/?wall=${encodeURIComponent(wallId)}&gym=${encodeURIComponent(gym)}`;

export { sendFailed };

/** The map marks the history entry it opens this page from, so Back can pop to the open wall. */
export const cameFromMap = (state: unknown): boolean => (state as { from?: unknown } | null | undefined)?.from === 'map';

const asGym = (slug: string, fallback: GymSlug): GymSlug => (isGymSlug(slug) ? slug : fallback);

function Quiet({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;
}

/** One dot, or two when the hold really has a second colour (the gym data repeats the first). */
export const dotColours = (first: string, second: string | null): string[] =>
  second && second.toLowerCase() !== first.toLowerCase() ? [first, second] : [first];

type Facts = Pick<ClimbPage, 'id' | 'wallId' | 'wallName' | 'grade' | 'holdColor' | 'holdColor2' | 'gymSlug'>;

/** The gym's walls and climbs: the map's own query, so a page opened from the map has them already. */
function useGymFor(slug: string) {
  return useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug as GymSlug), retry: noRetryIfMissing, staleTime: 60_000, enabled: isGymSlug(slug) });
}

const NO_LAYERS: never[] = [];
const NO_FLIPS = new Map<string, number>();
const HERO_FREE = (size: [number, number]): [number, number, number, number] => [16, 24, size[0] - 16, size[1] - 8];

/** The map closed in on this climb, where a Kaya page has its photo (we have none). Still: the map tab is where it moves. */
function Hero({ c, sent }: { c: Facts; sent: boolean }) {
  const payload = useGymFor(c.gymSlug).data;
  if (!payload?.walls.some((w) => w.id === c.wallId)) return null;
  return (
    <div data-climb-hero aria-hidden="true" inert className="pointer-events-none relative h-[220px] shrink-0 overflow-hidden border-b border-hair">
      <GymMap
        payload={payload}
        layers={NO_LAYERS}
        flips={NO_FLIPS}
        selectedWallId={c.wallId}
        pickedClimbId={c.id}
        pickedSent={sent}
        onSelectWall={() => undefined}
        sheetUp={false}
        flatWalls
        zoneLines
        freeArea={HERO_FREE}
        still
      />
    </div>
  );
}

/** "Hummingbird / Hummingbird 11 · 6th from left": the zone and wall from the gym's data, the wall alone without it. */
export function whereOf(c: Facts, payload: GymPayload | undefined): { crumb: string; place: string | null } {
  const wall = payload?.walls.find((w) => w.id === c.wallId);
  const zone = wall?.regionId && payload ? zoneShapes(payload.walls, payload.gym.pads).find((z) => z.id === wall.regionId)?.name : undefined;
  const onWall = (payload?.climbs ?? []).filter((x) => x.wallId === c.wallId && !x.isFeature).sort((a, b) => a.spatialIndex - b.spatialIndex);
  const n = onWall.findIndex((x) => x.id === c.id) + 1;
  return { crumb: [zone, c.wallName].filter(Boolean).join(' / '), place: n > 0 ? `${ordinal(n)} from left` : null };
}

/** The path to the climb, the colour and grade, then where it is, when it was set and how many have sent it. */
function Head({ c, p }: { c: Facts; p: ClimbPage | null }) {
  const payload = useGymFor(c.gymSlug).data;
  const { crumb, place } = whereOf(c, payload);
  const meta = [place, p ? (p.setDate ? `Set ${shortDate(p.setDate, GYM_TZ)}` : null) : null, p ? `${p.sends} ${p.sends === 1 ? 'send' : 'sends'}` : null].filter(Boolean).join(' · ');
  return (
    <div data-climb-head className="flex flex-col px-4 pt-5">
      <p data-climb-crumb className="truncate text-[12px] font-semibold tracking-wide text-yours uppercase">
        {crumb}
      </p>
      <h2 className="mt-1 flex items-center gap-2.5 text-[26px] leading-tight font-semibold uppercase">
        <span className="flex shrink-0 -space-x-1.5" aria-hidden="true">
          {dotColours(c.holdColor, c.holdColor2).map((hex) => (
            <span key={hex} data-hold-dot className="size-5 rounded-full ring-1 ring-fg/50" style={{ backgroundColor: hex }} />
          ))}
        </span>
        <span className="truncate">{[holdName(c.holdColor), c.grade].filter(Boolean).join(' ')}</span>
      </h2>
      {meta && <p className="mt-1 text-[14px] text-fg-muted tabular-nums">{meta}</p>}
    </div>
  );
}

const CARD = 'flex min-h-[88px] flex-col rounded-[14px] border border-hair bg-tile px-3 py-2.5';
const CARD_LABEL = 'pb-1.5 text-[11px] font-semibold tracking-wide uppercase';

/** Your history and the map, then Log send (its sheet), one-tap Try and the rest under ⋯; on the wall sheet's queues. */
function Actions({ c, gym, youSent, setDate, live }: { c: Facts; gym: GymSlug; youSent: boolean; setDate: number | null; live: boolean }) {
  const me = useMe();
  const qc = useQueryClient();
  const { log } = useLogQueue();
  const canLog = me.data?.profileComplete === true;
  const climbState = useClimbState(gym, canLog, me.data?.id).data?.climbs;
  const state = climbState?.[c.id];
  const sentIds = useSent(gym, canLog).data;
  const addTry = useTry(gym);
  const toggleProject = useProjectToggle(gym);
  const router = useRouter();
  const [done, setDone] = useState<'sent' | 'flash' | null>(null);
  // Log send shows its check for a moment after a send, then reads Log send again.
  const [justLogged, setJustLogged] = useState<'sent' | 'flash' | null>(null);
  useEffect(() => {
    if (!justLogged) return;
    const t = setTimeout(() => setJustLogged(null), 1800);
    return () => clearTimeout(t);
  }, [justLogged]);
  const [result, setResult] = useState<LogResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState(false);
  const [tagRun, setTagRun] = useState<TickRun | null>(null);
  // Today's goals already met when Done was tapped, so the line after it names only what this send met.
  const [goalsBefore, setGoalsBefore] = useState<ReadonlySet<string> | null>(null);
  const tries = state?.tries ?? 0;
  const sent = done !== null || youSent || Boolean(sentIds?.has(c.id));
  const name = [holdName(c.holdColor), c.grade].filter(Boolean).join(' ');
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: climbPageKey(c.id) });
    void qc.invalidateQueries({ queryKey: SESSIONS_KEY });
  };

  if (!me.data) {
    return (
      <div data-climb-signin className="flex flex-col items-start px-4 pt-3">
        <Link to="/onboarding" className={link}>
          Sign in to log
        </Link>
      </div>
    );
  }
  if (!canLog) {
    return (
      <div data-climb-signin className="flex flex-col items-start px-4 pt-3">
        <Link to="/onboarding" className={link}>
          Finish your profile to log
        </Link>
      </div>
    );
  }
  const userId = me.data.id;

  async function onLog(choice: LogSendChoice) {
    if (busy) return;
    setBusy(true);
    const isFlash = choice.flash && tries === 0 && !sent;
    const clientId = crypto.randomUUID();
    const tappedAt = Date.now();
    const day = dayFor(choice.when, GYM_TZ);
    setResult({ sends: 1, xp: 0, state: 'syncing' });
    const known = qc.getQueryData<Sessions>(SESSIONS_KEY);
    setGoalsBefore(known ? new Set(todayGoals(known.sessions, c.gymSlug, gymToday(GYM_TZ), me.data?.grade.consistent ?? null).filter((g) => g.met).map((g) => g.id)) : null);
    const outcome: LogOutcome = await log(
      [{ clientId, climbId: c.id, isFlash, isRepeat: false, tappedAt, ...(day ? { day } : {}), ...(choice.tries > 0 ? { tries: choice.tries } : {}) }],
      // Today's position says nothing about an earlier day: that send goes out with none.
      day ? false : cachedFix(),
    ).catch(() => ({ status: 'failed' }) as const);
    refresh();
    setResult(outcome.status === 'synced' ? { sends: 1, xp: 0, state: 'saved', outcome } : { sends: 1, xp: 0, state: outcome.status, outcome });
    setBusy(false);
    // Nothing was saved: the sheet stays open with the reason, and what was typed in it.
    if (sendFailed(outcome)) return;
    setDone(isFlash ? 'flash' : 'sent');
    setJustLogged(isFlash ? 'flash' : 'sent');
    haptic('flip');
    setSheet(false);
    // The rating and the note wait in their queues until the send is on the server.
    // Once the rating is through, the page reads it back so the panel below shows it.
    if (Object.keys(choice.rating).length > 0)
      void saveRating(userId, c.id, choice.rating)
        .then((kept) => (kept ? rateQueue.flush(userId) : undefined))
        .then(() => qc.invalidateQueries({ queryKey: climbPageKey(c.id) }))
        .catch(() => undefined);
    if (choice.note) void saveNote(userId, clientId, choice.note);
    const run: TickRun = {
      id: tappedAt,
      wallId: c.wallId,
      wallName: c.wallName,
      sends: 1,
      startedAt: tappedAt,
      // Nothing is scouted from this page.
      scoutables: [{ clientId, climbId: c.id, grade: c.grade, holdName: holdName(c.holdColor), holdColor: c.holdColor, canScout: false, tries: choice.tries > 0 ? choice.tries : undefined, project: state?.project ?? false }],
    };
    // The tags step waits for the send's motion (the check, the Sent mark, the chip) to play where it can be seen.
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const tags = tagRunFor(run, outcome);
    if (reduce) setTagRun(tags);
    else setTimeout(() => setTagRun(tags), 900);
  }

  const notes = result ? notices(result) : [];
  const noticeLines = notes.map((n) => (
    <p key={n.code} role="status" data-climb-notice className="max-w-[44ch] pt-3 text-[13px] leading-[1.35] text-fg-muted">
      {n.text}
    </p>
  ));
  return (
    <div data-climb-actions className="flex flex-col gap-3 px-4 pt-4">
      {/* The wall's race before a send; once one is logged, its result line below says it instead. */}
      {live && !result ? <div className="-mt-2"><ClimbRaceLine wallId={c.wallId} wallName={c.wallName} gymSlug={c.gymSlug} /></div> : null}
      <div className="grid grid-cols-2 gap-2.5">
        <div data-climb-history className={CARD}>
          <span className={CARD_LABEL}>Your history</span>
          <span className="flex justify-between text-[14px] text-fg-muted">
            Tries <span data-tries={tries} className="font-semibold text-fg tabular-nums">{tries || '–'}</span>
          </span>
          <span className="flex justify-between text-[14px] text-fg-muted">
            Sent
            {sent ? (
              <span data-climb-sent-mark className="overflow-hidden font-semibold text-yours">
                {/* Ticks in when this page logged the send; a send from before shows still. */}
                <span key={done ?? 'before'} className={done ? 'vekt-tick-in' : undefined}>
                  {done === 'flash' ? 'Flashed' : 'Yes'}
                </span>
              </span>
            ) : (
              <span className="font-semibold text-fg">–</span>
            )}
          </span>
        </div>
        <button type="button" onClick={() => void router.navigate({ href: mapHref(c.wallId, c.gymSlug) })} data-climb-map className={`${CARD} vekt-press text-left`}>
          <span className={CARD_LABEL}>Map</span>
          <span className="flex flex-1 items-end justify-between text-[14px] font-medium">
            Show on the map
            <RemixIcon name="arrowRightS" className="size-5" />
          </span>
        </button>
      </div>
      <div className="flex items-center gap-2">
        {/* On a sent climb Log send logs a repeat, as the wall sheet does. */}
        <button type="button" data-log-send disabled={busy} onPointerDown={() => pressFeedback('tick')} onClick={() => setSheet(true)} className="vekt-cta h-12 flex-[1.3] gap-1.5 text-[15px]">
          {justLogged ? (
            <>
              <RemixIcon name="check" className="vekt-check-draw size-5" />
              <span data-log-send-done>{justLogged === 'flash' ? 'Flashed' : 'Sent'}</span>
            </>
          ) : (
            'Log send'
          )}
        </button>
        <button
          type="button"
          data-climb-try
          onPointerDown={() => pressFeedback('tick')}
          onClick={() => addTry.mutate({ climbId: c.id, delta: 1 }, { onSettled: refresh })}
          className="vekt-chip h-12 flex-1 justify-center text-[15px] font-semibold"
        >
          Try
        </button>
        <button type="button" data-climb-more aria-label="More" onClick={() => setMore(true)} className="vekt-chip size-12 shrink-0 justify-center px-0">
          <RemixIcon name="moreVertical" className="size-5" />
        </button>
      </div>
      {result && !sheet && <ClimbSendResult result={result} climbId={c.id} wallId={c.wallId} wallName={c.wallName} gymSlug={c.gymSlug} what={name} />}
      {result?.state === 'saved' && !sheet && goalsBefore && <ClimbGoalLine gym={c.gymSlug} before={goalsBefore} />}
      {!sheet && noticeLines}
      {sheet && (
        <LogSendSheet
          name={name}
          grade={c.grade}
          tries={tries}
          canFlash={tries === 0 && !sent}
          min={earliestDay(setDate, GYM_TZ)}
          max={gymToday(GYM_TZ)}
          busy={busy}
          notice={noticeLines}
          onDone={(choice) => void onLog(choice)}
          onCancel={() => setSheet(false)}
        />
      )}
      {more && (
        <Sheet title={name} onClose={() => setMore(false)}>
          <div className="flex flex-col">
            <button
              type="button"
              data-project
              aria-pressed={state?.project ?? false}
              onClick={() => {
                toggleProject.mutate({ climbId: c.id, on: !(state?.project ?? false) });
                setMore(false);
              }}
              className="vekt-press min-h-12 text-left text-[16px]"
            >
              {state?.project ? 'Remove from projects' : 'Add to projects'}
            </button>
            {tries > 0 && (
              <button
                type="button"
                data-try-undo
                onClick={() => {
                  addTry.mutate({ climbId: c.id, delta: -1 }, { onSettled: refresh });
                  setMore(false);
                }}
                className="vekt-press min-h-12 border-t border-hair text-left text-[16px]"
              >
                Take back a try
              </button>
            )}
          </div>
        </Sheet>
      )}
      {tagRun && <TagOnly key={tagRun.id} run={tagRun} userId={userId} tagsOnly onDone={() => setTagRun(null)} />}
    </div>
  );
}

/** Today's session at this gym, once it has a send or a try: tap for the session's page. */
function SessionPill({ gym }: { gym: string }) {
  const me = useMe();
  const gameOn = useGameOn();
  const sessions = useSessions(Boolean(me.data)).data;
  const today = gymToday(GYM_TZ);
  const s = sessions?.sessions.find((x) => x.gym === gym && x.day === today);
  const count = s ? s.sends + (s.tries ?? 0) : 0;
  if (!me.data || !s || count === 0) return null;
  return (
    <Link
      to="/session/$id"
      params={{ id: sessionId(me.data.id, s.gym, s.day) }}
      data-session-pill
      className="vekt-press absolute right-3 bottom-3 z-30 flex items-center gap-2.5 rounded-full border border-hair-strong bg-tile py-1.5 pr-4 pl-1.5 shadow-lg"
    >
      <RollingCount n={count} />
      <span className="flex flex-col leading-tight">
        <span className="text-[14px] font-semibold">Today's session</span>
        <span className="text-[12px] text-fg-muted">
          {/* With the game on, today's goals join the line (territory-core plan, step 4). */}
          {pillLine(s.sends, s.tries ?? 0, gameOn && sessions ? todayGoals(sessions.sessions, gym, today, me.data.grade.consistent) : null)}
        </span>
      </span>
    </Link>
  );
}

/** The pill's number: on a change the old number rolls out the top and the new one in from below. */
function RollingCount({ n }: { n: number }) {
  const prev = usePrevious(n);
  return (
    <span data-session-count={n} className="relative grid size-9 place-items-center overflow-hidden rounded-full bg-yours text-[15px] font-semibold text-bg tabular-nums">
      {prev !== n && (
        <span key={`out-${prev}`} aria-hidden="true" className="vekt-roll-out absolute inset-0 grid place-items-center">
          {prev}
        </span>
      )}
      <span key={n} className={prev !== n ? 'vekt-roll-in' : undefined}>
        {n}
      </span>
    </span>
  );
}

const tagList = (p: ClimbPage): string[] => [...new Set([...p.setterTags, ...p.climberTags.map((t) => t.tag)])].map((t) => skillLabel(t as never));

function Details({ p }: { p: ClimbPage }) {
  const nameFor = useNameFor();
  const tags = tagList(p);
  const senders = p.recentSenders;
  return (
    <>
      <div data-climb-facts className="flex flex-col gap-1 px-4 pt-4 text-[15px]">
        <p>{p.setDate ? `Set ${shortDate(p.setDate, GYM_TZ)}` : 'No set date'}</p>
        {p.setters.length > 0 && <p className="text-fg-muted">Set by {p.setters.join(', ')}</p>}
        {p.crowdGrade !== null && <p className="text-fg-muted">Crowd grade {gradeLabelOf(p.crowdGrade, p.kind)}</p>}
      </div>
      {tags.length > 0 && (
        <ul data-climb-tags aria-label="Tags" className="flex flex-wrap gap-1.5 px-4 pt-3">
          {tags.map((t) => (
            <li key={t} className="rounded-full bg-tile px-3 py-1 text-[13px]">
              {t}
            </li>
          ))}
        </ul>
      )}
      <div className={`${band} mt-5`} aria-hidden="true" />
      <section aria-label="Sends" className="flex flex-col">
        <h2 data-climb-sends className="px-4 pt-4 pb-1.5 text-[15px] font-semibold tabular-nums">
          {p.sends} {p.sends === 1 ? 'send' : 'sends'}
        </h2>
        {senders.length > 0 && (
          <ul className="flex flex-col">
            {senders.map((s) => (
              <li key={s.id} data-climb-sender={s.id} className="flex min-h-[52px] items-center gap-2.5 border-t border-hair px-4">
                <span className="min-w-0 flex-1 truncate text-[15px]">{nameFor(s.id, s.name)}</span>
                <span className={quiet}>{s.flash ? 'Flash · ' : ''}{shortDate(s.at, GYM_TZ)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** Only for a signed-in climber. */
function ReportGate({ id }: { id: string }) {
  const me = useMe();
  return me.data ? <ReportClimb id={id} /> : null;
}

/** A text button at the bottom: what's wrong with the climb goes to the setting crew. */
function ReportClimb({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <div data-climb-report className="flex flex-col items-start px-4 pt-4">
      <button type="button" onClick={() => setOpen(true)} className={`${link} text-fg-muted`}>
        Report this climb
      </button>
      {open && (
        <Sheet title="Report this climb" onClose={close}>
          <ReportSheet target={{ type: 'climb', id }} onDone={close} />
        </Sheet>
      )}
    </div>
  );
}

function Body({ id }: { id: string }) {
  const router = useRouter();
  const go = (href: string) => void router.navigate({ href });
  const state = useClimbPage(id);
  const { slug } = useGym();
  // "Add details" from the map links to #rate, but the rating panel only exists once the page has loaded: scroll to it once, then.
  const hash = useRouterState({ select: (st) => st.location.hash });
  const hasRatePanel = state.kind === 'page';
  useEffect(() => {
    if (hash === 'rate' && hasRatePanel) document.getElementById('rate')?.scrollIntoView({ block: 'start' });
  }, [hash, hasRatePanel]);
  if (state.kind === 'loading') return <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the climb</p></Quiet>;
  if (state.kind === 'error')
    return (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Could not load this climb.</p>
        <button type="button" onClick={state.retry} className={link}>Try again</button>
      </Quiet>
    );
  if (state.kind === 'missing') return <Quiet><p data-climb-missing className="text-[17px] leading-[1.4]">This climb isn't available.</p></Quiet>;
  const offline = state.kind === 'offline';
  const c: ClimbOffline = offline ? state.climb : state.page;
  const p = offline ? null : state.page;
  // One tree for both: Actions keeps its place (and its done/result/tag state) when the view flips between them.
  return (
    <article data-climb-page={c.id} className="flex min-h-full shrink-0 flex-col">
      <Hero c={c} sent={p?.youSent ?? false} />
      <Head c={c} p={p} />
      {offline ? (
        <p data-climb-offline className={`${quiet} px-4 pt-4`}>Details show when you're online</p>
      ) : p && !p.live ? (
        <p data-climb-retired className="px-4 pt-4 text-[17px] leading-[1.4]">This climb is no longer on the wall</p>
      ) : null}
      {!p || p.live ? <Actions c={c} gym={asGym(c.gymSlug, slug)} youSent={p?.youSent ?? false} setDate={p?.setDate ?? null} live={p?.live ?? false} /> : null}
      {!p || p.live ? <ClimbTimer key={c.id} climbId={c.id} /> : null}
      {p?.live ? <ListsGate climbId={p.id} /> : null}
      {p && (
        <div id="rate">
          <RatingPanel p={p} />
        </div>
      )}
      {p && <Details p={p} />}
      {p && <ClimbComments p={p} go={go} />}
      {p?.live ? <ReportGate id={p.id} /> : null}
      {p && <MissingClimbLink gym={p.gymSlug} wallId={p.wallId} wallName={p.wallName} />}
    </article>
  );
}

/** The page for one climb id. Router-free: `back` is the back control. */
export function ClimbView({ id, back }: { id: string; back?: ReactNode }) {
  const { slug } = useGym();
  return (
    <Frame title="Climb" back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col pb-20">
          <Body id={id} />
        </div>
      </div>
      <SessionPill gym={slug} />
    </Frame>
  );
}

/** Back returns to the map with this climb's wall open: popping history when the map opened this page, else replacing this entry so Back doesn't loop. */
function BackButton({ back }: { back: () => void }) {
  return (
    <button type="button" aria-label="Back to the map" onClick={back} className="vekt-press grid size-11 place-items-center">
      <RemixIcon className="size-6" name="arrowLeft" />
    </button>
  );
}

export function ClimbScreen() {
  const router = useRouter();
  const { slug } = useGym();
  const params = useParams({ strict: false }) as { id?: string };
  const state = useClimbPage(params.id ?? '');
  const wall = state.kind === 'page' ? state.page : state.kind === 'offline' ? state.climb : null;
  const href = wall ? mapHref(wall.wallId, wall.gymSlug) : `/?gym=${slug}`;
  const back = () => (cameFromMap(router.state.location.state) ? router.history.back() : void router.navigate({ href, replace: true }));
  return <ClimbView id={params.id ?? ''} back={<BackButton back={back} />} />;
}
