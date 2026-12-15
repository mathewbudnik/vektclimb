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
import { useRouterState } from '@tanstack/react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { isGymSlug, type ClimbComment, type ClimbPage, type GymPayload, type GymSlug } from '@vekt/shared';
import { useBetaStatus } from '../beta/useBeta';
import { useClimbComments } from '../climb/useClimbComments';
import { useClimbPage } from '../climb/useClimbPage';
import { boxOf, GlassMenu, type Box, type GlassMenuItem } from '../design/GlassMenu';
import { haptic } from '../design/haptics';
import { RemixIcon } from '../design/remixIcons';
import { GlassSheet, GlassTile, RatingStars, SheetHeadButton, SheetRow, SheetRows, type Detent } from '../design/sheetKit';
import { fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { useGym } from '../gym/GymContext';
import { readHeldAll } from '../map/hold/heldSend';
import { useMapLog, type MapLogClimb } from '../map/hold/useMapLog';
import { holdLook } from '../map/holdLook';
import { POPULARITY_KEY, usePopularity } from '../map/usePopularity';
import { useClimbState, useProjectToggle } from '../projects/useClimbState';
import { SENT_KEY, useSent } from '../sent/useSent';
import { useMe } from '../session';
import { climbStats, colourName, gradeText, otherClimbs, setAgo, youStatus } from './climbFacts';
import { AttemptsPage, BetaPage, CommentStepPage, CommentsPage, ListsPage, OthersPage, ReportPage, type CommentStep } from './pages';
import { SendLine, type SheetNote } from './SendLine';
import { hashPushesTake, opensOnTake, rateEvent, takeRow } from './take';
import { TakePage } from './TakePage';
import { fillFor, KIT_ACCENT, ON_ACCENT } from './zoneTint';

/** A page pushed inside the sheet. */
export type Sub =
  | { kind: 'attempts' }
  | { kind: 'take' }
  | { kind: 'comments' }
  | { kind: 'others' }
  | { kind: 'beta' }
  | { kind: 'lists' }
  | { kind: 'report' }
  | { kind: 'comment'; comment: ClimbComment; step: CommentStep };

const TAKE: Sub = { kind: 'take' };

/** Pages that end in a control that commits (Your take's grade rows sit low on the page too), and the two long lists. */
const RAISES: ReadonlySet<Sub['kind']> = new Set(['take', 'comments', 'others', 'lists', 'report', 'comment']);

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

export function ClimbSheet({ climbId, onClose, onOpenClimb }: { climbId: string; onClose: () => void; onOpenClimb?: (climbId: string) => void }) {
  // The address's #rate (the map's "Add details" after a flick): the sheet opens on Your take, at full height so its
  // rows are in reach, and goes back to half height on Back. A new #rate while the sheet is open pushes the page.
  const rate = useRouterState({ select: (s) => rateEvent(s.location.hash, s.location.state.__TSR_key ?? s.location.state.key) });
  const opening = opensOnTake(rate);
  // The climb shown and the pages pushed over it. Another climb from the host starts again from the top.
  const [nav, setNav] = useState<{ from: string; id: string; stack: Sub[]; dir: 1 | -1; rate: string }>(() => ({ from: climbId, id: climbId, stack: opening ? [TAKE] : [], dir: 1, rate }));
  if (nav.from !== climbId) setNav({ from: climbId, id: climbId, stack: opening ? [TAKE] : [], dir: 1, rate });
  const id = nav.from === climbId ? nav.id : climbId;
  const top = nav.from === climbId ? nav.stack.at(-1) : undefined;
  const [detent, setDetent] = useState<Detent>(opening ? 'full' : 'half');
  const [menu, setMenu] = useState<{ kind: 'more' | 'log'; from: Box } | null>(null);
  const [note, setNote] = useState<SheetNote | null>(null);
  const dismissNote = useCallback(() => setNote(null), []);
  const still = useReducedMotion() ?? false;

  // A page that ends in a control that commits (Send, Create and add, Block, Delete), and a list that can run on past the
  // half fold (the comments with their menus and Load more, a wall's other climbs), raises the sheet to full height: at
  // the lower heights the sheet's bottom part sits below the screen, and neither a scroll nor a drag on the page reaches
  // it, so those rows could not be reached. Once no such page is open (Back, Done, Escape), the sheet goes back to the
  // height it had.
  const [before, setBefore] = useState<Detent | null>(opening ? 'half' : null);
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
      raise(s);
      setNav((n) => ({ ...n, stack: [...n.stack, s], dir: 1 }));
    },
    [raise],
  );
  const pop = useCallback(() => setNav((n) => ({ ...n, stack: n.stack.slice(0, -1), dir: -1 })), []);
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
      if (onOpenClimb) onOpenClimb(next);
      else setNav((n) => ({ ...n, id: next, stack: [], dir: 1 }));
    },
    [onOpenClimb],
  );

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

  const sentIds = useMemo(() => {
    const s = new Set(sent.data ?? []);
    if (page?.youSent) s.add(page.id);
    return s;
  }, [sent.data, page?.youSent, page?.id]);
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
  const look = facts ? holdLook(facts.holdColor, true) : null;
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
      if (e.key !== 'Escape' || e.defaultPrevented || menu || document.querySelector('[data-menu-scrim]')) return;
      e.preventDefault();
      if (top) pop();
      else onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [menu, top, pop, onClose]);

  // ----- header -----
  const header = top ? (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      <SheetHeadButton name="back" icon="arrowLeftS" label="Back" onTap={pop} />
      <h2 data-sheet-title className="type-title min-w-0 flex-1 truncate">
        {top.kind === 'comments' ? <CommentsTitle climbId={id} /> : titleOf(top, null)}
      </h2>
      <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
    </div>
  ) : (
    <div className="flex items-start gap-3 px-5 pt-3 pb-1">
      <div className="min-w-0 flex-1">
        <h2 className="type-title">
          {facts && look ? (
            <>
              <span data-grade-chip className="mr-2 inline-grid h-[26px] min-w-[38px] -translate-y-[3px] place-items-center rounded-[9px] px-1.5 align-middle text-[14px] font-semibold tabular-nums" style={{ background: look.background, color: look.color }}>
                {grade}
              </span>
              {colourName(facts.holdColor)}
            </>
          ) : state.kind === 'missing' ? (
            'Not found'
          ) : (
            <span className="text-[#77767E]">Loading</span>
          )}
        </h2>
        {facts && (
          <p className="mt-1 text-[15px] text-[#9A99A2]">
            {facts.wallName}
            {setAgo(facts.setDate, Date.now()) ? ` · ${setAgo(facts.setDate, Date.now())}` : ''}
          </p>
        )}
      </div>
      <div className="flex gap-2 pt-1">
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
        <p className="px-5 pt-2 text-[15px] text-[#9A99A2]">This climb is not on the map any more.</p>
      ) : state.kind === 'error' ? (
        <SheetRows>
          <SheetRow title="Couldn't load this climb" value="Try again" onTap={state.retry} chevron={false} data="retry" />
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
              style={{ background: accent, color: ON_ACCENT }}
            >
              <motion.span key={logLabel} className="grid place-items-center" initial={still ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 22 }}>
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
          <p data-climb-retired className="mt-3 px-5 text-[15px] text-[#9A99A2]">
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
            return s.rating ? (
              <button key={s.key} type="button" data-climb-stat={s.key} aria-label={`Rating ${s.value} from ${s.rating.count} ratings. Your take`} onClick={() => push(TAKE)} className={`${cell} cursor-pointer text-left transition-opacity active:opacity-60`}>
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

  const pageKey = top ? `${top.kind}${top.kind === 'comment' ? `-${top.comment.id}-${top.step}` : ''}` : `main-${id}`;
  return (
    <>
      <GlassSheet name="climb" detent={detent} setDetent={setDetent} onClose={onClose} header={header} accent={accent}>
        <AnimatePresence initial={false} mode="wait" custom={nav.dir}>
          <motion.div
            key={pageKey}
            custom={nav.dir}
            initial={still ? { opacity: 0 } : { opacity: 0, x: 28 * nav.dir }}
            animate={{ opacity: 1, x: 0 }}
            exit={still ? { opacity: 0 } : { opacity: 0, x: -28 * nav.dir }}
            transition={still ? { duration: 0.12 } : { type: 'spring', stiffness: 520, damping: 44 }}
          >
            {body}
          </motion.div>
        </AnimatePresence>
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
  switch (p.sub.kind) {
    case 'attempts':
      return <AttemptsPage climbId={p.id} gym={p.gym} canLog={p.canLog} isSent={p.isSent} flashed={p.flashed} tries={p.tries} sentAt={p.sentAt} />;
    case 'take':
      return <TakePage climbId={p.id} page={p.page} offline={p.offline} signedIn={p.signedIn} canLog={p.canLog} sentHere={p.isSent} grade={p.facts ? gradeText(p.facts.grade, p.facts.gradeNumeric) : 'it'} accent={p.accent ?? KIT_ACCENT} />;
    case 'comments':
      return <CommentsPage climbId={p.id} live={p.page?.live ?? true} onStep={(comment, step) => p.push({ kind: 'comment', comment, step })} />;
    case 'comment':
      return <CommentStepPage climbId={p.id} comment={p.sub.comment} step={p.sub.step} onDone={p.pop} onStep={(step) => p.sub.kind === 'comment' && p.replace({ ...p.sub, step })} />;
    case 'others':
      return <OthersPage climbs={p.others} sent={p.sentSet} flashed={p.flashedSet} onOpen={p.openClimb} />;
    case 'beta':
      return <BetaPage climbId={p.id} name={name} signedIn={p.signedIn} sentHere={p.isSent} />;
    case 'lists':
      return <ListsPage climbId={p.id} canLog={p.canLog} signedIn={p.signedIn} />;
    case 'report':
      return <ReportPage climbId={p.id} onDone={p.pop} />;
  }
}
