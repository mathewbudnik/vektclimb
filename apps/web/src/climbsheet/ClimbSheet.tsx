// The climb sheet (map-first, 2026-12-14): the halftone-map mock-up's climb sheet (lab/halftone-map/R7.tsx ClimbSheet,
// round 9 with the v8 tiles) on the app's real data, built from the glass kit. Header: the grade chip in the hold's
// colour, the colour's name, the wall and how long ago it was set. Tiles: Log a send, filled in the zone's colour (it
// reads Sent or Flashed once logged), Project, and Beta (hidden while beta video is off). Stats: sends this week, what
// you have done on it, and the rating from 3 ratings. Rows open pages inside the sheet, with a back button.
//
// Logging is the flick's own: useMapLog (map/hold), the same held send with Undo for 6 s, then useLogQueue's log().
// Once logged, a quiet "Rate this climb" row opens Your take (TakePage.tsx: your stars and grade opinion, the optional
// layer after a log). A tap on the Rating stat opens it too, and so does the address /climb/<id>#rate (read here).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useRouterState } from '@tanstack/react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isGymSlug, type ClimbComment, type ClimbPage, type GymPayload, type GymSlug } from '@vekt/shared';
import { useBetaStatus } from '../beta/useBeta';
import { useClimbComments } from '../climb/useClimbComments';
import { useClimbPage } from '../climb/useClimbPage';
import { POP_CURVE } from '../design/curves';
import { boxOf, GlassMenu, type Box, type GlassMenuItem } from '../design/GlassMenu';
import { haptic } from '../design/haptics';
import { RemixIcon } from '../design/remixIcons';
import { GlassSheet, GlassTile, GradeChip, RatingStars, SheetHeadButton, SheetRow, SheetRows, type Detent } from '../design/sheetKit';
import { fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { useGym } from '../gym/GymContext';
import { useLogQueue } from '../log/useLogQueue';
import { readHeldAll } from '../map/hold/heldSend';
import { useMapLog, type MapLogClimb } from '../map/hold/useMapLog';
import { POPULARITY_KEY, usePopularity } from '../map/usePopularity';
import { useClimbState, useProjectToggle } from '../projects/useClimbState';
import { SENT_KEY, useSent } from '../sent/useSent';
import { useMe } from '../session';
import { StackPage } from '../settings/sheetStack';
import { climbStats, colourName, gradeText, otherClimbs, setAgo, youStatus } from './climbFacts';
import { AttemptsPage, BetaPage, CommentStepPage, CommentsPage, ListsPage, MissingPage, OthersPage, ReportPage, type CommentStep } from './pages';
import { TITLE as MISSING_TITLE } from '../missing/copy';
import { SendLine, type SheetNote } from './SendLine';
import { hashPushesTake, opensOnTake, rateEvent, takeRow } from './take';
import { baseKey, keptPages, useBackLayers } from '../map/backLayers';
import { TakePage } from './TakePage';
import { PeoplePage, SendersPage } from '../climber/SocialPages';
import type { FollowSide } from '../climber/social';
import { PushedHead } from '../feed/glass/parts';
import { SafetyBody, safetyHead, type Safety } from '../feed/glass/SafetyPage';
import { SessionBody, SessionHead } from '../feed/glass/SessionView';
import { ProfileBody, ProfileHeader } from '../you/ProfilePage';
import { fillFor, KIT_ACCENT, onFill } from './zoneTint';
import { fieldKeepsEscape } from '../design/escape';

/** A page pushed inside the sheet. */
export type Sub =
  | { kind: 'attempts' }
  | { kind: 'take' }
  | { kind: 'comments' }
  | { kind: 'others' }
  | { kind: 'beta' }
  | { kind: 'lists' }
  | { kind: 'report' }
  | { kind: 'missing' }
  | { kind: 'senders' }
  | { kind: 'person'; userId: string; allSessions?: boolean; allSends?: boolean }
  | { kind: 'people'; userId: string; side: FollowSide }
  | { kind: 'session'; id: string }
  | { kind: 'safety'; safety: Safety }
  | { kind: 'comment'; comment: ClimbComment; step: CommentStep };

const TAKE: Sub = { kind: 'take' };

/** Pages that end in a control that commits (Your take's grade rows sit low on the page too), and the two long lists. */
const RAISES: ReadonlySet<Sub['kind']> = new Set(['take', 'comments', 'others', 'lists', 'report', 'missing', 'comment', 'senders', 'person', 'people', 'session', 'safety']);

/** What the header and tiles need: the page's answer, else the cached gym payload's copy, so the header shows at once. */
type Facts = Pick<ClimbPage, 'id' | 'gymSlug' | 'wallId' | 'wallName' | 'grade' | 'gradeNumeric' | 'holdColor' | 'holdColor2' | 'setDate'>;

function factsFromGym(payload: GymPayload | undefined, id: string): Facts | null {
  const c = payload?.climbs.find((x) => x.id === id);
  if (!payload || !c) return null;
  const wall = payload.walls.find((w) => w.id === c.wallId);
  return {
    id,
    gymSlug: payload.gym.slug as ClimbPage['gymSlug'],
    wallId: c.wallId,
    wallName: wall?.name ?? '',
    grade: c.grade,
    gradeNumeric: c.gradeNumeric,
    holdColor: c.holdColor,
    holdColor2: c.holdColor2,
    setDate: c.setAt ?? wall?.setStartedAt ?? null,
  };
}

const titleOf = (s: Sub, comments: number | null): string => {
  switch (s.kind) {
    case 'attempts':
      return 'Your attempts';
    case 'take':
      return 'Your take';
    case 'comments':
      return comments ? `${comments} ${comments === 1 ? 'comment' : 'comments'}` : 'Comments';
    case 'others':
      return 'On this wall';
    case 'beta':
      return 'Beta video';
    case 'lists':
      return 'Add to a list';
    case 'report':
      return 'Report a problem';
    case 'missing':
      return MISSING_TITLE;
    case 'senders':
      return 'Who sent it';
    case 'person':
    case 'session':
      return '';
    case 'safety':
      return safetyHead(s.safety).title;
    case 'people':
      return s.side === 'followers' ? 'Followers' : 'Following';
    case 'comment':
      return s.step === 'delete' ? 'Delete comment' : s.step === 'block' ? `Block ${s.comment.author.name}?` : s.step === 'reportComment' ? 'Report comment' : `Report ${s.comment.author.name}`;
  }
};

const MORE: GlassMenuItem[][] = [
  [
    { id: 'list', label: 'Add to a list', icon: 'add' },
    { id: 'share', label: 'Share', icon: 'share' },
  ],
  [{ id: 'report', label: 'Report a problem', icon: 'flag' }],
];

type Left = { id: string; stack: Sub[]; scrolls: number[] };
/** The climbs walked through people to get to this one, each with the pages that were over it and where they were
 * scrolled, so Back returns to that person. Kept outside the sheet: the host draws a new sheet for each climb. */
const walk: { trail: (Left & { to: string })[]; resume: Left | null } = { trail: [], resume: null };
function cameFrom(climbId: string) {
  // Returning to a climb, the step that led to it is the one now last; arriving at a new one, likewise.
  const last = walk.trail.at(-1);
  return last?.to === climbId ? last : undefined;
}

/** `sentHere`: climbs sent from the map this visit, which the server may not have yet. */
export function ClimbSheet({ climbId, sentHere, onClose: close, onOpenClimb }: { climbId: string; sentHere?: ReadonlySet<string>; onClose: () => void; onOpenClimb?: (climbId: string) => void }) {
  // The address's #rate (the map's "Add details" after a flick): the sheet opens on Your take, at full height so its
  // rows are in reach, and goes back to half height on Back. A new #rate while the sheet is open pushes the page.
  // A page's own history entry (map/backLayers.ts) keeps the climb's entry's key, so a #rate is one event, not one a page.
  const rate = useRouterState({ select: (s) => rateEvent(s.location.hash, baseKey(s.location.state)) });
  const opening = opensOnTake(rate);
  // Back from a climb opened off a person: this sheet opens on the pages it had.
  const [back] = useState(() => (walk.resume?.id === climbId ? walk.resume : null));
  // Opened again on one of its page entries (browser or phone Back onto it): the pages it had.
  const router = useRouter();
  const [kept] = useState(() => keptPages<Sub>(router.history.location.state, router.history.location.pathname));
  const tall = opening || ((back?.stack ?? kept)?.some((s) => RAISES.has(s.kind)) ?? false);
  // The climb shown and the pages pushed over it. Another climb from the host starts again from the top.
  const [nav, setNav] = useState<{ from: string; id: string; stack: Sub[]; dir: 1 | -1; rate: string }>(() => ({ from: climbId, id: climbId, stack: back?.stack ?? kept ?? (opening ? [TAKE] : []), dir: 1, rate }));
  if (nav.from !== climbId) setNav({ from: climbId, id: climbId, stack: opening ? [TAKE] : [], dir: 1, rate });
  const [came] = useState(() => cameFrom(climbId));
  // A sheet opened any other way (the map, a link) starts a new walk.
  useEffect(() => {
    if (walk.resume?.id === climbId) walk.resume = null;
    else if (walk.trail.at(-1)?.to !== climbId) walk.trail = [];
  }, [climbId]);
  const onClose = useCallback(() => {
    walk.trail = [];
    close();
  }, [close]);
  const id = nav.from === climbId ? nav.id : climbId;
  const top = nav.from === climbId ? nav.stack.at(-1) : undefined;
  const [detent, setDetent] = useState<Detent>(tall ? 'full' : 'half');
  const [menu, setMenu] = useState<{ kind: 'more' | 'log'; from: Box } | null>(null);
  const [note, setNote] = useState<SheetNote | null>(null);
  const dismissNote = useCallback(() => setNote(null), []);
  const still = useReducedMotion() ?? false;
  // Where each page under the top one was scrolled, by depth, so Back lands there and a pushed page starts at its top.
  const scrolls = useRef<number[]>(back?.scrolls ?? []);
  const probe = useRef<HTMLSpanElement>(null);
  const stackLen = useRef(0);
  stackLen.current = nav.stack.length;
  const keepScroll = useCallback(() => {
    scrolls.current[stackLen.current] = scrollerOf(probe.current)?.scrollTop ?? 0;
  }, []);
  useLayoutEffect(() => {
    if (back) scrollerOf(probe.current)?.scrollTo({ top: back.scrolls[back.stack.length] });
  }, [back]);

  // A page that ends in a control that commits (Send, Create and add, Block, Delete), and a list that can run on past the
  // half fold (the comments with their menus and Load more, a wall's other climbs), raises the sheet to full height: at
  // the lower heights the sheet's bottom part sits below the screen, and neither a scroll nor a drag on the page reaches
  // it, so those rows could not be reached. Once no such page is open (Back, Done, Escape), the sheet goes back to the
  // height it had.
  const [before, setBefore] = useState<Detent | null>(tall ? 'half' : null);
  if (before && !nav.stack.some((s) => RAISES.has(s.kind))) {
    setBefore(null);
    setDetent(before);
  }
  const raise = useCallback(
    (s: Sub) => {
      if (!RAISES.has(s.kind) || detent === 'full') return;
      setBefore((b) => b ?? detent);
      setDetent('full');
    },
    [detent],
  );
  const push = useCallback(
    (s: Sub) => {
      keepScroll();
      raise(s);
      setNav((n) => ({ ...n, stack: [...n.stack, s], dir: 1 }));
    },
    [raise, keepScroll],
  );
  const pop = useCallback(() => setNav((n) => ({ ...n, stack: n.stack.slice(0, -1), dir: -1 })), []);
  // Each pushed page has its own history entry: the phone's or browser's Back goes one page back, then closes the sheet.
  useBackLayers(nav.stack.length, (k) => setNav((n) => ({ ...n, stack: n.stack.slice(0, Math.max(0, n.stack.length - k)), dir: -1 })), nav.stack);
  if (nav.from === climbId && nav.rate !== rate) {
    const pushIt = hashPushesTake(nav.rate, rate, top?.kind === 'take');
    if (pushIt) raise(TAKE);
    setNav((n) => ({ ...n, rate, ...(pushIt ? { stack: [...n.stack, TAKE], dir: 1 as const } : {}) }));
  }
  const replace = useCallback(
    (s: Sub) => {
      raise(s);
      setNav((n) => ({ ...n, stack: [...n.stack.slice(0, -1), s], dir: 1 }));
    },
    [raise],
  );
  const openClimb = useCallback(
    (next: string) => {
      if (onOpenClimb && next === id) setNav((n) => ({ ...n, stack: [], dir: 1 }));
      else if (onOpenClimb) {
        if (nav.stack.some((s) => s.kind === 'person')) {
          keepScroll();
          walk.trail = [...walk.trail, { id, stack: nav.stack, scrolls: scrolls.current, to: next }];
        }
        onOpenClimb(next);
      } else setNav((n) => ({ ...n, id: next, stack: [], dir: 1 }));
    },
    [onOpenClimb, id, nav.stack, keepScroll],
  );
  const goBack = () => {
    if (!came || !onOpenClimb) return;
    walk.resume = came;
    walk.trail = walk.trail.slice(0, -1);
    // This climb took the place of the person page's history entry (the host opens a climb over a sheet in place):
    // Back lands on that climb's entry under it, and its sheet opens on the pages it had (D21).
    router.history.back();
  };

  // ----- data -----
  const qc = useQueryClient();
  const state = useClimbPage(id);
  const page = state.kind === 'page' ? state.page : null;
  const here = useGym().slug;
  const cachedGym = useQuery({ queryKey: ['gym', here], queryFn: () => fetchGym(here), retry: noRetryIfMissing, staleTime: 60_000 });
  const facts: Facts | null = page ?? (state.kind === 'offline' ? { ...state.climb, gradeNumeric: null, setDate: null } : null) ?? factsFromGym(cachedGym.data, id);
  const gym: GymSlug = facts && isGymSlug(facts.gymSlug) ? facts.gymSlug : here;
  const gymQ = useQuery({ queryKey: ['gym', gym], queryFn: () => fetchGym(gym), retry: noRetryIfMissing, staleTime: 60_000 });
  const me = useMe();
  const signedIn = Boolean(me.data);
  const canLog = me.data?.profileComplete === true;
  const userId = canLog && me.data ? me.data.id : null;
  const sent = useSent(gym, canLog);
  const mineState = useClimbState(gym, canLog, me.data?.id).data?.climbs[id];
  const week = usePopularity(gym, true).data;
  const beta = useBetaStatus().enabled;
  const toggleProject = useProjectToggle(gym);

  // A send queued on this phone (no signal) counts as sent, so it reads Sent again after the sheet is closed and opened.
  const { queuedSent } = useLogQueue();
  const sentIds = useMemo(() => {
    const s = new Set([...(sent.data ?? []), ...(sentHere ?? [])]);
    if (page?.youSent) s.add(page.id);
    if (queuedSent.has(id)) s.add(id);
    return s;
  }, [sent.data, sentHere, page?.youSent, page?.id, queuedSent, id]);
  const mapLog = useMapLog({
    gym,
    userId,
    signedIn,
    gameOn: gymQ.data?.gym.game ?? false,
    perSend: gymQ.data?.gym.config.atTierPoints ?? 100,
    sentIds,
    resume: false,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: SENT_KEY });
      void qc.invalidateQueries({ queryKey: ['climb-page'] });
      void qc.invalidateQueries({ queryKey: ['senders'] });
      void qc.invalidateQueries({ queryKey: POPULARITY_KEY });
    },
  });
  // Sent or flashed from here, until the server's lists say so.
  const [logged, setLogged] = useState<Record<string, 'sent' | 'flashed'>>({});

  // ----- what you have done on it -----
  const heldHere = userId ? readHeldAll().find((r) => r.climbId === id && r.userId === userId && r.gym === gym) : undefined;
  const local = mapLog.localSent.has(id) ? logged[id] : undefined;
  const isSent = sentIds.has(id) || local !== undefined || heldHere !== undefined;
  const flashed = Boolean(sent.flashed?.has(id)) || local === 'flashed' || Boolean(heldHere?.isFlash);
  const project = mineState?.project ?? page?.youProject ?? false;
  const tries = mineState?.tries ?? 0;
  const you = youStatus({ sent: isSent, flashed, project });
  const mySend = page?.recentSenders.find((s) => s.id === me.data?.id);

  const accent = facts ? fillFor(gym, facts.wallName) : undefined;
  const grade = facts ? gradeText(facts.grade, facts.gradeNumeric) : '';
  const others = facts ? otherClimbs(gymQ.data, facts.wallId, id) : [];
  const live = page ? page.live : true;
  const stats = climbStats({ weekSends: week ? (week.climbs[id] ?? 0) : null, you, crowd: page?.crowdStars });
  const comments = signedIn && page ? <CommentsCount climbId={id} /> : null;

  // ----- actions -----
  const climbForLog = (): MapLogClimb | null =>
    facts ? { id, wallId: facts.wallId, wallName: facts.wallName, grade, hold: facts.holdColor, hold2: facts.holdColor2 } : null;
  const logIt = (flash: boolean) => {
    const c = climbForLog();
    if (!c) return;
    setNote(null);
    const isFlash = flash && tries === 0 && !isSent;
    if (userId) setLogged((m) => ({ ...m, [id]: isFlash ? 'flashed' : 'sent' }));
    mapLog.logSend(c, isFlash);
  };
  const blocked = (what: 'log' | 'project'): boolean => {
    if (userId) return false;
    const verb = what === 'log' ? 'log climbs' : 'keep projects';
    setNote(signedIn ? { text: `Finish your profile to ${verb}`, link: { to: '/onboarding', label: 'Finish profile' } } : { text: `Sign in to ${verb}`, link: { to: '/onboarding', label: 'Sign in' } });
    return true;
  };
  const onLogTap = () => {
    if (isSent) return push({ kind: 'attempts' });
    if (blocked('log')) return;
    logIt(false);
  };
  const onLogHold = (el: HTMLElement) => {
    if (isSent || blocked('log')) return;
    setMenu({ kind: 'log', from: boxOf(el) });
  };
  const onProject = () => {
    if (blocked('project')) return;
    haptic('commit');
    toggleProject.mutate({ climbId: id, on: !project });
  };
  const share = async () => {
    const url = `${window.location.origin}/climb/${id}`;
    const title = facts ? `${colourName(facts.holdColor)} ${grade}, ${facts.wallName}` : 'A climb';
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setNote({ text: 'Link copied' });
      }
    } catch {
      /* the share sheet was dismissed */
    }
  };
  // A send still held for Undo is posted now, as the map's "Add details" does, so the server lets you rate it sooner.
  const openTake = () => {
    if (mapLog.bar?.kind === 'send' && mapLog.bar.climb.id === id && mapLog.bar.phase === 'held') void mapLog.openDetails();
    push(TAKE);
  };
  const onMore = (pick: string) => {
    setMenu(null);
    if (pick === 'share') void share();
    else if (pick === 'list') push({ kind: 'lists' });
    else if (pick === 'report') push({ kind: 'report' });
  };

  // Escape steps back a page, then closes. Any open menu or zone card (each has a [data-menu-scrim]: this sheet's menus,
  // a comment's, the card held over the map) takes its own Escape. Caught before the map-first sheet host's listener and
  // marked handled, so the host neither closes the whole sheet from a page nor closes it a second time.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || menu || document.querySelector('[data-menu-scrim]') || fieldKeepsEscape(e)) return;
      e.preventDefault();
      if (top) pop();
      else onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [menu, top, pop, onClose]);

  // ----- header -----
  const header = top?.kind === 'person' ? (
    <ProfileHeader userId={top.userId} collapsed={false} onBack={pop} onClose={onClose} />
  ) : top?.kind === 'session' ? (
    <SessionHead id={top.id} onBack={pop} backLabel="Back" onClose={onClose} onSafety={(safety) => push({ kind: 'safety', safety })} />
  ) : top?.kind === 'safety' ? (
    <PushedHead {...safetyHead(top.safety)} backLabel="Back to the session" onBack={pop} onClose={onClose} />
  ) : top ? (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      <SheetHeadButton name="back" icon="arrowLeftS" label="Back" onTap={pop} />
      <h2 data-sheet-title className="type-title min-w-0 flex-1 truncate">
        {top.kind === 'comments' ? <CommentsTitle climbId={id} /> : titleOf(top, null)}
      </h2>
      <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
    </div>
  ) : (
    <div className="flex items-start gap-3 px-5 pt-3 pb-1">
      {came?.to === climbId && (
        <SheetHeadButton name="back" icon="arrowLeftS" label="Back" onTap={goBack} />
      )}
      <div className="min-w-0 flex-1">
        <h2 className="type-title">
          {facts ? (
            <>
              <GradeChip grade={grade} colour={facts.holdColor} size="lg" className="mr-2 -translate-y-[3px] align-middle" />
              {colourName(facts.holdColor)}
            </>
          ) : state.kind === 'missing' ? (
            'Not found'
          ) : (
            <span className="text-fg-muted">Loading</span>
          )}
        </h2>
        {facts && (
          <p className="mt-1 text-[15px] text-fg-muted">
            {facts.wallName}
            {setAgo(facts.setDate, Date.now()) ? ` · ${setAgo(facts.setDate, Date.now())}` : ''}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        {facts && <SheetHeadButton name="more" icon="dotsThree" label="More" onTap={(el) => setMenu({ kind: 'more', from: boxOf(el) })} onHold={(el) => setMenu({ kind: 'more', from: boxOf(el) })} forced={menu?.kind === 'more' ? 'down' : undefined} />}
        <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
      </div>
    </div>
  );

  // ----- body -----
  let body;
  if (top) {
    body = (
      <SubPage
        sub={top}
        id={id}
        gym={gym}
        facts={facts}
        page={page}
        offline={state.kind === 'offline'}
        accent={accent}
        canLog={canLog}
        signedIn={signedIn}
        isSent={isSent}
        flashed={flashed}
        tries={tries}
        sentAt={mySend?.at ?? null}
        others={others}
        sentSet={sentIds}
        flashedSet={sent.flashed}
        openClimb={openClimb}
        push={push}
        pop={pop}
        replace={replace}
      />
    );
  } else if (!facts) {
    body =
      state.kind === 'missing' ? (
        <p className="px-5 pt-2 text-[15px] text-fg-muted">This climb is not on the map any more.</p>
      ) : state.kind === 'error' ? (
        <SheetRows>
          <SheetRow title="Couldn’t load this climb" value="Try again" onTap={state.retry} chevron={false} data="retry" />
        </SheetRows>
      ) : null;
  } else {
    const logLabel = flashed ? 'Flashed' : isSent ? 'Sent' : 'Log a send';
    body = (
      <div data-climb-sheet={id} data-you={you}>
        {live ? (
          <div className={`mt-4 grid gap-2 px-5 ${beta ? 'grid-cols-3' : 'grid-cols-2'}`} data-accent={accent} data-log-state={flashed ? 'flashed' : isSent ? 'sent' : 'none'}>
            <GlassTile
              name="log"
              fill
              label={isSent ? `${logLabel}. Your attempts` : 'Log a send. Hold for flash'}
              onTap={onLogTap}
              onHold={onLogHold}
              forced={menu?.kind === 'log' ? 'down' : undefined}
              className="type-label flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px]"
              style={{ background: accent, color: onFill(accent) }}
            >
              <motion.span key={logLabel} className="grid place-items-center" initial={still ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={POP_CURVE}>
                <RemixIcon name={flashed ? 'flashlight' : 'check'} className="size-[22px]" />
              </motion.span>
              {logLabel}
            </GlassTile>
            <GlassTile name="project" label={project ? 'Projecting. Tap to stop' : 'Project'} onTap={onProject} className="type-label flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px]" style={{ color: accent }}>
              <RemixIcon name="flag" className="size-[21px]" />
              {project ? 'Projecting' : 'Project'}
            </GlassTile>
            {beta && (
              <GlassTile name="beta" label="Beta" onTap={() => push({ kind: 'beta' })} className="type-label flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px]" style={{ color: accent }}>
                <RemixIcon name="playCircle" className="size-[21px]" />
                Beta
              </GlassTile>
            )}
          </div>
        ) : (
          <p data-climb-retired className="mt-3 px-5 text-[15px] text-fg-muted">
            This climb has been taken down.
          </p>
        )}
        <SendLine bar={mapLog.bar} note={note} climbId={id} onUndo={mapLog.undo} onDismiss={dismissNote} />
        <div className="mt-5 grid grid-cols-3 px-5">
          {stats.map((s, i) => {
            const cell = `px-3 first:pl-0 ${i ? 'border-l border-white/[0.1]' : ''}`;
            const inner = (
              <>
                <div className="type-caption text-[#8E8D95]">{s.label}</div>
                <div className="mt-0.5 text-[17px] font-semibold tabular-nums">{s.rating && accent ? <RatingStars kind="a" value={s.rating.value} count={s.rating.count} colour={accent} /> : s.value}</div>
              </>
            );
            // The climbers' rating opens Your take: the average again, and your own stars once you have sent it.
            if (s.key === 'week' && signedIn)
              return (
                <button key={s.key} type="button" data-climb-stat={s.key} aria-label={`${s.value} this week. Who sent it`} onClick={() => push({ kind: 'senders' })} className={`${cell} cursor-pointer text-left transition-opacity active:opacity-60`}>
                  <div className="type-caption text-[#8E8D95]">{s.label}</div>
                  <div className="mt-0.5 flex items-center text-[17px] font-semibold tabular-nums">
                    {s.value}
                    <RemixIcon name="arrowRightS" className="size-[18px] text-fg-muted" />
                  </div>
                </button>
              );
            return s.rating ? (
              <button key={s.key} type="button" data-climb-stat={s.key} aria-label={`Rating ${s.value} from ${s.rating.count} ratings. Your take`} onClick={openTake} className={`${cell} cursor-pointer text-left transition-opacity active:opacity-60`}>
                {inner}
              </button>
            ) : (
              <div key={s.key} data-climb-stat={s.key} className={cell}>
                {inner}
              </div>
            );
          })}
        </div>
        {(signedIn || beta) && (
          <SheetRows>
            {signedIn && <SheetRow title="Your attempts" value={String(tries + (isSent ? 1 : 0))} onTap={() => push({ kind: 'attempts' })} data="attempts" />}
            {signedIn && (isSent || page?.rating?.canRate) && <SheetRow {...takeRow(page?.rating?.mine)} onTap={openTake} data="take" />}
            {comments && <SheetRow title="Comments" value={comments} onTap={() => push({ kind: 'comments' })} data="comments" />}
            {beta && <SheetRow title="Beta video" onTap={() => push({ kind: 'beta' })} data="beta-video" />}
          </SheetRows>
        )}
        <SheetRows>
          <SheetRow title="Other climbs on this wall" value={String(others.length)} onTap={() => push({ kind: 'others' })} data="other-climbs" />
        </SheetRows>
      </div>
    );
  }

  const pageKey = top ? `${nav.stack.length}-${top.kind}${top.kind === 'comment' ? `-${top.comment.id}-${top.step}` : ''}${'userId' in top ? top.userId : ''}` : `main-${id}`;
  return (
    <>
      <GlassSheet name="climb" detent={detent} setDetent={setDetent} onClose={onClose} header={header} accent={accent}>
        <span ref={probe} aria-hidden className="block h-0" />
        <StackPage id={pageKey} dir={nav.dir} scrollTo={nav.dir === -1 ? scrolls.current[nav.stack.length] : 0}>
          {body}
        </StackPage>
      </GlassSheet>
      <AnimatePresence>
        {menu?.kind === 'more' && <GlassMenu key="more" from={menu.from} label="More" groups={signedIn ? MORE : [[MORE[0]![1]!]]} align="right" onPick={onMore} onClose={() => setMenu(null)} dataAttr={{ 'data-climb-menu': 'more' }} />}
        {menu?.kind === 'log' && (
          <GlassMenu
            key="log"
            from={menu.from}
            label="Log"
            groups={[[...(tries === 0 ? [{ id: 'flash', label: 'Flash', detail: 'First try', icon: 'flashlight' as const }] : []), { id: 'send', label: 'Send', icon: 'check' as const }]]}
            onPick={(pick) => {
              setMenu(null);
              logIt(pick === 'flash');
            }}
            onClose={() => setMenu(null)}
            dataAttr={{ 'data-climb-menu': 'log' }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/** The box a GlassSheet scrolls its children in. */
function scrollerOf(el: HTMLElement | null): HTMLElement | null {
  for (let n = el?.parentElement ?? null; n; n = n.parentElement) {
    const y = getComputedStyle(n).overflowY;
    if (y === 'auto' || y === 'scroll') return n;
  }
  return null;
}

/** The Comments row's count: the thread's first page, only for a signed-in climber (the server answers no one else). */
function CommentsCount({ climbId }: { climbId: string }) {
  const thread = useClimbComments(climbId);
  return <>{thread.status === 'success' ? thread.total : ''}</>;
}

function CommentsTitle({ climbId }: { climbId: string }) {
  const thread = useClimbComments(climbId);
  return <>{titleOf({ kind: 'comments' }, thread.status === 'success' ? thread.total : null)}</>;
}

type SubProps = {
  sub: Sub;
  id: string;
  gym: GymSlug;
  facts: Facts | null;
  page: ClimbPage | null;
  offline: boolean;
  accent: string | undefined;
  canLog: boolean;
  signedIn: boolean;
  isSent: boolean;
  flashed: boolean;
  tries: number;
  sentAt: number | null;
  others: ReturnType<typeof otherClimbs>;
  sentSet: ReadonlySet<string>;
  flashedSet: ReadonlySet<string> | undefined;
  openClimb: (id: string) => void;
  push: (s: Sub) => void;
  pop: () => void;
  replace: (s: Sub) => void;
};

function SubPage(p: SubProps) {
  const name = p.facts ? `${gradeText(p.facts.grade, p.facts.gradeNumeric)} ${colourName(p.facts.holdColor)}` : '';
  const router = useRouter();
  const qc = useQueryClient();
  const person = (userId: string) => p.push({ kind: 'person', userId });
  switch (p.sub.kind) {
    case 'senders':
      return <SendersPage climbId={p.id} onPerson={person} />;
    case 'people':
      return <PeoplePage userId={p.sub.userId} side={p.sub.side} onPerson={person} />;
    case 'person': {
      const sub = p.sub;
      return (
        <ProfileBody
          userId={sub.userId}
          allSessions={sub.allSessions === true}
          allSends={sub.allSends === true}
          onShowAll={() => p.replace({ ...sub, allSessions: true })}
          onSession={(id) => p.push({ kind: 'session', id })}
          social={{ onPeople: (side) => p.push({ kind: 'people', userId: sub.userId, side }), onClimb: p.openClimb, onShowSends: () => p.replace({ ...sub, allSends: true }) }}
        />
      );
    }
    case 'session': {
      const sessionId = p.sub.id;
      return (
        <SessionBody
          id={sessionId}
          onClimb={p.openClimb}
          onSafety={(safety) => p.push({ kind: 'safety', safety })}
          onPerson={person}
          onProblem={(href) => void router.navigate({ href })}
          onLeave={p.pop}
        />
      );
    }
    case 'attempts':
      return <AttemptsPage climbId={p.id} gym={p.gym} canLog={p.canLog} isSent={p.isSent} flashed={p.flashed} tries={p.tries} sentAt={p.sentAt} />;
    case 'take':
      return <TakePage climbId={p.id} page={p.page} offline={p.offline} signedIn={p.signedIn} canLog={p.canLog} sentHere={p.isSent} grade={p.facts ? gradeText(p.facts.grade, p.facts.gradeNumeric) : 'it'} accent={p.accent ?? KIT_ACCENT} />;
    case 'comments':
      return <CommentsPage climbId={p.id} live={p.page?.live ?? true} onPerson={person} onStep={(comment, step) => p.push({ kind: 'comment', comment, step })} />;
    case 'comment':
      return <CommentStepPage climbId={p.id} comment={p.sub.comment} step={p.sub.step} onDone={p.pop} onStep={(step) => p.sub.kind === 'comment' && p.replace({ ...p.sub, step })} />;
    case 'others':
      return <OthersPage climbs={p.others} sent={p.sentSet} flashed={p.flashedSet} onOpen={p.openClimb} onMissing={p.canLog && p.facts ? () => p.push({ kind: 'missing' }) : undefined} />;
    case 'missing':
      return p.facts ? <MissingPage gym={p.gym} wallId={p.facts.wallId} wallName={p.facts.wallName} onDone={p.pop} /> : null;
    case 'beta':
      return <BetaPage climbId={p.id} name={name} signedIn={p.signedIn} sentHere={p.isSent} />;
    case 'lists':
      return <ListsPage climbId={p.id} canLog={p.canLog} signedIn={p.signedIn} />;
    case 'report':
      return <ReportPage climbId={p.id} onDone={p.pop} />;
    case 'safety':
      return (
        <SafetyBody
          safety={p.sub.safety}
          onStep={(s) => p.replace({ kind: 'safety', safety: s })}
          onSent={() => {
            void qc.invalidateQueries({ queryKey: ['feed'] });
            void qc.invalidateQueries({ queryKey: ['session'] });
          }}
          onBack={p.pop}
        />
      );
  }
}
