import { HIDDEN_GREY, TIERS, gymInfo, holdName, isCharacterId, type Bounty, type GymClimb, type GymPayload, type GymSlug, type GymWall, type LayerStateDTO } from '@vekt/shared';
import { motion, useDragControls, useReducedMotion } from 'motion/react';
import { Link, useRouter } from '@tanstack/react-router';
import { withWallParam } from './wallParam';
import { useQueryClient } from '@tanstack/react-query';
import { DEFAULT_CONFIG, standInTier } from '@vekt/engine';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { BetaStrip } from '../beta/BetaStrip';
import { useBetaCounts, useBetaStatus } from '../beta/useBeta';
import { nextChipState, type ChipState } from '../design/sendState';
import { pressFeedback } from '../design/haptics';
import { predictPoints } from '../log/Payoff';
import type { TickRun } from '../log/TickMoment';
import { scoutRowLabel } from '../log/scout';
import { LOCATION_FIX } from '../log/tickView';
import { clearPendingMarks, pendingMarksFor, savePendingMarks } from './pendingMarks';
import { predictLog, type Prediction } from './logReaction';
import { cachedFix, getFix, useLogQueue, type LogOutcome } from '../log/useLogQueue';
import { CheckInStatus, useCheckIn } from '../log/CheckInStatus';
import { canTake, clampWhen, dayFor, earliestDay, fixAtGym, gymToday, type LogWhen } from '../log/checkIn';
import { LogWhenPicker } from '../log/LogWhenPicker';
import { GYM_TZ } from '../feed/cards/parts';
import { useGym } from '../gym/GymContext';
import { useGameOn } from '../gym/useGameOn';
import { nearestGym } from '../gym/nearestGym';
import { NameIt } from '../profile/NameIt';
import { useProfile } from '../profile/useProfile';
import { MissingClimbLink } from '../missing/MissingClimbLink';
import { PersonMenu, ReportMenu } from '../safety/PersonMenu';
import { useMyReports, useNameFor } from '../safety/useNameFor';
import { useMe } from '../session';
import { tierOf, type Box, type TierName } from './model';
import { shortDate } from './territoryCopy';
import { climberHex, individualInks, readableInk, type MapView, type Viewer } from './print';
import { joinTake, takeStatus } from '../log/takeLine';
import { climbFlag, faOpen, holdLine } from './bountyCopy';
import { raceSentence } from './race';
import { twinNumbers } from './twins';
import { HOUSE_CURVE } from '../design/curves';
import { GradeSquircle } from '../design/GradeSquircle';
import { ordinal } from '../log/TickRows';
import { useRecaps } from './useRecaps';
import { MY_CLIMBS_KEY, useClimbState, useProjectToggle, useTry } from '../projects/useClimbState';
import { PROJECTS_KEY } from '../projects/useProjects';
import { rowMeta } from '../projects/copy';
import { TryStrip } from '../projects/TryStrip';
import { useSent } from '../sent/useSent';
import { keepListed, orderRows, type ClimbFilter } from '../filters/climbFilter';

export const PANEL_W = 440;
export const SHEET_FRAC = 0.62;
const WIDE = '(min-width: 1024px)';
const isWide = () => typeof window !== 'undefined' && window.matchMedia(WIDE).matches;

/** Where the sheet sits over a map of `size`: right panel on desktop, bottom sheet on phones. */
export function sheetRect([w, h]: [number, number]): Box {
  return isWide() ? [w - PANEL_W, 0, w, h] : [0, h * (1 - SHEET_FRAC), w, h];
}

/** The part of the map the sheet leaves visible (minus the controls strip). */
/** The part of the map a wall's sheet leaves free; `top` is where the map's controls end. */
export function freeRect([w, h]: [number, number], top = 64): Box {
  return isWide() ? [0, top, w - PANEL_W, h - 40] : [0, top, w, h * (1 - SHEET_FRAC)];
}

export function useWide() {
  const [wide, setWide] = useState(isWide);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

type Props = {
  /** No connection: the one-line notice that sits above the sheet's content. */
  notice?: React.ReactNode;
  wall: GymWall;
  /** The gym's IANA zone: the set date reads in it. */
  timeZone?: string;
  /** The wall's climbs after the climber's filter (all of them when none is set). */
  climbs: GymClimb[];
  /** The wall's whole list: the stand-in tier and twin numbers read it, so a filter never changes them. Defaults to `climbs`. */
  allClimbs?: GymClimb[];
  /** The wall's climbs with every choice but Unsent applied: "n of m sent" reads these, so "Unsent only" never makes progress look like zero. Defaults to the shown list. */
  progressClimbs?: GymClimb[];
  /** How many non-feature climbs the wall has before filtering. */
  allCount?: number;
  /** A filter is narrowing the list: the sheet says how many of the wall's climbs show, and offers to clear it. */
  filtered?: boolean;
  /** Row order inside a list: left to right on the wall, or by grade. */
  order?: ClimbFilter['order'];
  onClearFilter?: () => void;
  layer: LayerStateDTO | undefined;
  /** The wall's area: its short section name ("Zones 6–12"), and the line on what this wall does for it. */
  area?: { name: string; line: string };
  /** A side's display name by crew or player id, blank when unknown. */
  sideName?: (id: string) => string;
  /** This wall's bounties in the viewer's tier. */
  bounties?: Bounty[];
  bands: GymPayload['gym']['config']['tierBands'];
  /** Points one at-tier send is worth: sends shown are live points over this. */
  perSend: number;
  viewer: Viewer;
  /** Crew (the default) or individual: the duel bar's colours and names. */
  view?: MapView;
  /** The climb picked on this sheet: its tick lights on the wall. */
  picked: string | null;
  onPick: (climbId: string | null) => void;
  onClose: () => void;
  /** LOG pressed: play the payoff and the map's reaction on this wall, from the locally predicted points and outcome. */
  onPayoff: (wallId: string, points: number, prediction: Prediction, line: string | null) => void;
  /** The log's POST settled (any outcome): the map refetches the layers and retires a flood that was only a prediction. */
  onSettled?: (wallId: string, status: LogOutcome['status']) => void;
  /** LOG pressed: what the tick moment celebrates once the map's reaction has played. */
  onLogged?: (run: Omit<TickRun, 'id'>) => number;
  /** The server's answer for that log (or that it's queued or failed): the tick moment's numbers come from it. */
  onTickOutcome?: (id: number, outcome: LogOutcome) => void;
};

const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const INK_CLASS = { c: 'text-yours' } as const;

/** Individual view: the holder against the runner-up, each in their own ink and by name. */
function InkDuel({ layer, viewer }: { layer: LayerStateDTO; viewer: Viewer }) {
  const nameFor = useNameFor();
  const blend = individualInks(layer, viewer);
  if (!blend) return null;
  const side = (userId: string) => {
    const s = layer.standings.find((x) => x.userId === userId);
    const shown = s?.displayName ?? (layer.holder?.userId === userId ? layer.holder.displayName : '');
    return { name: nameFor(userId, shown), live: s?.live ?? 0 };
  };
  const a = side(blend.aUser);
  const b = blend.bUser ? side(blend.bUser) : null;
  const pct = b ? Math.round(blend.share * 100) : 100;
  const label = (p: { name: string; live: number }, hex: string) => (
    <span className="flex min-w-0 items-center gap-1.5">
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full border border-hair-strong" style={{ background: hex }} />
      <span className="truncate">{`${p.name} · ${p.live}`}</span>
    </span>
  );
  return (
    <div data-segment-duel className="mt-2.5 space-y-1">
      <div className="flex justify-between gap-3 text-[13px] font-medium tabular-nums">
        {label(a, blend.a)}
        {b && blend.b && label(b, blend.b)}
      </div>
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-hair">
        <div className="h-full transition-[width] duration-300" style={{ width: `${pct}%`, background: blend.a }} />
        {b && blend.b && <div className="h-full transition-[width] duration-300" style={{ width: `${100 - pct}%`, background: blend.b }} />}
      </div>
    </div>
  );
}

function SegmentDuel({ layer, viewer, view }: { layer: LayerStateDTO | undefined; viewer: Viewer; view: MapView }) {
  if (!layer || layer.standings.length === 0) return null;
  if (view === 'individual') return <InkDuel layer={layer} viewer={viewer} />;
  let yours = 0;
  let rivals = 0;
  let topRival: (typeof layer.standings)[number] | null = null;
  for (const s of layer.standings) {
    if (viewer.sideId && (s.userId === viewer.sideId || viewer.crewUserIds.has(s.userId))) yours += s.live;
    else {
      rivals += s.live;
      if (!topRival || s.live > topRival.live) topRival = s;
    }
  }
  // The rivals' bar is the strongest rival's own ink, never red.
  const rivalHex = topRival ? climberHex(topRival.userId, topRival.ink, viewer) : HIDDEN_GREY;
  const total = yours + rivals;
  if (total <= 0) return null;
  const yoursPct = Math.round((yours / total) * 100);
  return (
    <div data-segment-duel className="mt-2.5 space-y-1">
      <div className="flex justify-between text-[13px] font-medium tabular-nums text-fg-muted">
        <span className={yours > 0 ? 'text-yours' : undefined}>{viewer.sideId ? `Yours · ${yours}` : `Leader · ${layer.standings[0]!.live}`}</span>
        {rivals > 0 && <span data-rivals style={viewer.sideId ? { color: readableInk(rivalHex) } : undefined}>{viewer.sideId ? `Rivals · ${rivals}` : `${layer.standings.length} active`}</span>}
      </div>
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-hair">
        <div className="h-full transition-[width] duration-300" style={{ width: `${yoursPct}%`, background: 'var(--accent-mark)' }} />
        <div className="h-full transition-[width] duration-300" style={{ width: `${100 - yoursPct}%`, background: rivalHex }} />
      </div>
    </div>
  );
}

/** The one sentence on the wall: the race for held walls, a line of status for fresh and stripped ones. */
function Sentence({ wall, layer, viewer, perSend }: Pick<Props, 'wall' | 'layer' | 'viewer' | 'perSend'>) {
  const nameFor = useNameFor();
  /** Your own and your crew's real names, even when they're private to strangers. */
  const named = (l: Props['layer']) =>
    l && {
      ...l,
      holder: l.holder && { ...l.holder, displayName: nameFor(l.holder.userId, l.holder.displayName) },
      standings: l.standings.map((s) => ({ ...s, displayName: nameFor(s.userId, s.displayName) })),
    };
  if (wall.setStatus === 'stripped') return <p data-race className="text-[15px] leading-[1.4]">Stripped for a new set.</p>;
  if (wall.setStatus === 'fresh') {
    return (
      <p data-race className="text-[15px] leading-[1.4]">
        Fresh set, broken in {wall.freshProgress} of {wall.freshTarget ?? '?'}.
      </p>
    );
  }
  const { parts } = raceSentence(named(layer), viewer, perSend, wall.name);
  return (
    <p data-race className="text-[15px] leading-[1.4] tabular-nums">
      {parts.map((p, i) => (
        <span key={i} className={p.ink ? `${INK_CLASS[p.ink]} font-semibold` : p.hex ? 'font-semibold' : undefined} style={p.hex ? { color: p.hex } : undefined}>
          {p.t}
        </span>
      ))}
    </p>
  );
}

/** The "…" for the wall's holder, by the name you see. */
function HolderMenu({ holder }: { holder: { userId: string; displayName: string } }) {
  const nameFor = useNameFor();
  // A game character is not a person: nothing to report or block.
  if (isCharacterId(holder.userId)) return null;
  return <PersonMenu userId={holder.userId} name={nameFor(holder.userId, holder.displayName)} className="-my-2.5 -mr-3" />;
}

/**
 * The wall sheet: the wall's name, the race in one sentence, and the wall's climbs as plain rows, yours first.
 * A row's action cycles Log, Sent, Flash; the footer's Log saves the marked sends, plays the payoff
 * and syncs. Tapping a row lights that climb's tick on the wall. Signed-out players get a way in.
 */
const label = (t: TierName) => t.charAt(0) + t.slice(1).toLowerCase();

export function WallSheet({ notice, wall, timeZone, climbs, allClimbs, progressClimbs, allCount, filtered, order, onClearFilter, layer, area, sideName, bounties, bands, perSend, viewer, view = 'crew', picked, onPick, onClose, onPayoff, onSettled, onLogged, onTickOutcome }: Props) {
  const wide = useWide();
  const reduced = useReducedMotion() ?? false;
  const drag = useDragControls();
  const titleId = useId();
  useEffect(() => {
    // Escape steps back one layer: a picked climb first, then the sheet.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (picked) onPick(null);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onPick, picked]);
  // A climb picked from its chip on the map may sit low in a long list: bring its row into view.
  useEffect(() => {
    if (!picked) return;
    // Only the sheet's own list scrolls: scrollIntoView would also shift the map's clipped frame behind the sheet.
    const row = document.querySelector<HTMLElement>(`[data-climb="${CSS.escape(picked)}"]`);
    const list = row?.closest<HTMLElement>('[data-sheet-list]');
    if (!row || !list) return;
    const r = row.getBoundingClientRect();
    const l = list.getBoundingClientRect();
    const by = r.top < l.top ? r.top - l.top - 8 : r.bottom > l.bottom ? r.bottom - l.bottom + 8 : 0;
    if (by) list.scrollBy({ top: by, behavior: reduced ? 'auto' : 'smooth' });
  }, [picked, reduced]);

  const off = wide ? { x: '100%' } : { y: '100%' };
  const motionProps = reduced
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.15, ease: 'linear' as const },
      }
    : {
        initial: off,
        animate: { x: 0, y: 0 },
        exit: { ...off, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] as const } },
        transition: HOUSE_CURVE,
      };

  return (
    <motion.section
      role="dialog"
      data-wall-sheet
      // Phones: the sheet owns the screen and the map behind it is inert. Desktop: a side
      // panel next to a live map, so not modal.
      aria-modal={!wide}
      aria-labelledby={titleId}
      {...motionProps}
      drag={!wide && !reduced ? 'y' : false}
      dragListener={false}
      dragControls={drag}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.7 }}
      onDragEnd={(_, info) => (info.offset.y > 90 || info.velocity.y > 600) && onClose()}
      className={[
        'absolute inset-x-0 bottom-0 z-10 flex flex-col border-t border-hair-strong bg-tile',
        'h-[62%] lg:inset-y-0 lg:right-0 lg:left-auto lg:h-auto lg:w-[440px] lg:border-t-0 lg:border-l',
      ].join(' ')}
    >
      <div role="status" data-offline-slot className={notice ? 'shrink-0 px-4 pt-2 lg:px-6 lg:pt-4' : undefined}>
        {notice}
      </div>
      {/* Keyed by wall: switching walls starts with fresh marks and refocuses the name. */}
      <SheetContent
        key={wall.id}
        wall={wall}
        timeZone={timeZone}
        climbs={climbs}
        allClimbs={allClimbs}
        progressClimbs={progressClimbs}
        allCount={allCount}
        filtered={filtered}
        order={order}
        onClearFilter={onClearFilter}
        layer={layer}
        area={area}
        sideName={sideName}
        bounties={bounties}
        bands={bands}
        perSend={perSend}
        viewer={viewer}
        view={view}
        picked={picked}
        onPick={onPick}
        onClose={onClose}
        onPayoff={onPayoff}
        onSettled={onSettled}
        onLogged={onLogged}
        onTickOutcome={onTickOutcome}
        titleId={titleId}
        onDragStart={(e) => !wide && drag.start(e)}
      />
    </motion.section>
  );
}

/** How old a position may be and still say which gym the climber is at. */
const AT_GYM_MAX_AGE_MS = 10 * 60_000;

const TEXT_ACTION = 'vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4';

/** Signed out or profile not done: the way in. Marks made here wait through sign-in (map/pendingMarks). */
function SignInNote({ signedIn, marked }: { signedIn: boolean; marked: boolean }) {
  return (
    <div className="flex flex-col items-start">
      <Link to="/onboarding" className={`${TEXT_ACTION} -ml-2`}>
        {signedIn ? 'Finish your profile to log' : 'Sign in to log'}
      </Link>
      <p className="text-[13px] leading-[1.35] text-fg-muted">{marked ? 'Your marks wait here while you sign in.' : 'Tap what you sent, then sign in.'}</p>
    </div>
  );
}

/** Any chip lit on the sheet. */
export const hasLitMarks = (marks: Record<string, ChipState>): boolean => Object.values(marks).some((m) => m !== 'idle');

/** The last log from this sheet: the XP the server paid (none before it answers), and how it stands. */
export type LogResult = { sends: number; xp: number; state: 'syncing' | 'queued' | 'saved' | 'failed'; outcome?: LogOutcome };

const STATE_TEXT: Record<LogResult['state'], string> = {
  syncing: 'syncing',
  queued: 'queued',
  saved: 'saved',
  failed: 'not saved',
};

/** The line beside LOG after a log. With the game off a synced log reads "Logged N": nothing was scored, so no XP or territory words. */
export function LogResultLine({ result, gameOn }: { result: LogResult; gameOn: boolean }) {
  if (!gameOn && result.state === 'saved' && result.outcome?.status === 'synced') {
    return (
      <p data-log-result role="status" className="text-[13px] text-fg-muted tabular-nums">
        Logged {result.outcome.accepted.length}
      </p>
    );
  }
  return (
    <p data-log-result aria-live="polite" className="flex items-baseline gap-2 text-[13px] text-fg-muted tabular-nums">
      {/* The one score name is XP; a repeat earns none, and "+0" read as nothing counted. */}
      {result.xp > 0 && <span className="text-[22px] leading-none font-medium text-fg">+{result.xp} XP</span>}
      <span>
        {result.sends} sent, {STATE_TEXT[result.state]}
      </span>
    </p>
  );
}

/** Why some of this log earned no territory, in plain words. */
/** `short`: the dock's one-line form, for a send that saved but took no territory now. */
export function notices(r: LogResult): { code: string; text: string; short?: string }[] {
  if (r.state === 'failed') {
    return [
      {
        code: 'no-storage',
        text: 'Not saved. This browser can’t keep sends offline and the server didn’t answer. Tap them again and retry.',
      },
    ];
  }
  if (r.outcome?.status !== 'synced') return [];
  const { accepted, rejected } = r.outcome;
  const out: { code: string; text: string; short?: string }[] = [];
  if (accepted.some((a) => a.reason === 'unverified')) {
    out.push({ code: 'unverified', text: `Unverified location. Saved, but no territory: your phone didn’t confirm you’re at the gym. ${LOCATION_FIX}`, short: 'No territory · location not confirmed' });
  }
  if (accepted.some((a) => a.reason === 'stale')) {
    out.push({ code: 'stale', text: 'Earlier day. Saved, but no territory: a wall changes only for a same-day check-in.', short: 'No territory · earlier day' });
  }
  if (accepted.some((a) => a.reason === 'outside_hours')) {
    out.push({ code: 'outside-hours', text: 'Outside hours. Saved, but no territory: it only counts while the gym is open.', short: 'No territory · gym closed' });
  }
  if (accepted.some((a) => a.reason === 'held')) {
    out.push({ code: 'held', text: 'Held for a day. Saved. A send this far above your tier waits 24 hours before it takes territory.', short: 'Territory in 24 h' });
  }
  if (rejected.some((x) => x.reason === 'bad_day')) {
    out.push({ code: 'bad-day', text: "That day isn't open for this climb" });
  }
  if (rejected.some((x) => x.reason === 'set_ended_before_tap')) {
    out.push({ code: 'new-set', text: 'New set. This wall was reset before these sends were tapped, so they weren’t saved.' });
  }
  return out;
}

const ACTION_TEXT: Record<ChipState, string> = { idle: 'Log', sent: 'Sent', flash: 'Flash' };

/** A chip's next state. Flash means first try, so once a climb has tries it cycles Log and Sent only. */
const nextMark = (state: ChipState, tried: boolean): ChipState => (tried && state === 'sent' ? 'idle' : nextChipState(state));

function ClearFilters({ onClick }: { onClick?: () => void }) {
  return (
    <button type="button" data-clear-filters onClick={onClick} className="vekt-press inline-flex min-h-11 items-center text-[15px] font-medium underline underline-offset-4">
      Clear filters
    </button>
  );
}

/** The latest set start among the marked climbs (a day before it is not open for all of them); null when none is marked. */
const latestSetAt = (climbs: GymClimb[], marks: Record<string, ChipState>): number | null =>
  climbs.reduce<number | null>((m, c) => ((marks[c.id] ?? 'idle') === 'idle' || c.setAt === null ? m : Math.max(m ?? 0, c.setAt)), null);

function SheetContent({
  wall,
  timeZone,
  climbs: shownIn,
  allClimbs = shownIn,
  progressClimbs,
  allCount = shownIn.filter((c) => !c.isFeature).length,
  filtered = false,
  order = 'wall',
  onClearFilter,
  layer,
  area,
  sideName,
  bounties = [],
  bands,
  perSend,
  viewer,
  view = 'crew',
  picked,
  onPick,
  onClose,
  onPayoff,
  onSettled,
  onLogged,
  onTickOutcome,
  titleId,
  onDragStart,
}: Props & { titleId: string; onDragStart: (e: React.PointerEvent) => void }) {
  const router = useRouter();
  /** Before leaving for a climb page, the map's history entry takes `?wall=` so Back reopens this sheet. */
  const keepWallInHistory = () => {
    const { pathname, search } = router.state.location;
    const { href } = router.buildLocation({ to: pathname, search: withWallParam(search as Record<string, unknown>, wall.id) } as never);
    // Straight to the browser, not router.history.replace: the router queues history writes and flushes only the latest
    // in a microtask, so a replace right before the Link's push is dropped. The existing state keeps the router's key and index.
    window.history.replaceState(window.history.state, '', href);
  };
  const [marks, setMarks] = useState<Record<string, ChipState>>({});
  /** Climbs logged from this sheet this visit. The server doesn't tell the client which it has seen. */
  const [done, setDone] = useState<Map<string, 'sent' | 'flash'>>(() => new Map());
  /**
   * Climbs this sheet logged or restored marks for stay listed until it closes, even when a filter (Unsent only) would now
   * drop them. The sheet is keyed by wall, so a new wall starts empty.
   */
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set());
  const climbs = keepListed(shownIn, allClimbs, kept);
  const [result, setResult] = useState<LogResult | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  // The notice leads the list: when one appears, bring the list to its top so a climber scrolled down still sees it.
  const hasNotice = result !== null && notices(result).length > 0;
  useEffect(() => {
    if (hasNotice) listRef.current?.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [hasNotice, reduceMotion]);
  const me = useMe();
  const nameFor = useNameFor();
  const { log } = useLogQueue();
  const { slug, info, setGym } = useGym();
  const { state: checkIn, closed } = useCheckIn();
  /** Which day this LOG is for; a LOG and the sheet closing reset it to today. */
  const [when, setWhen] = useState<LogWhen>('today');
  /** Days are the gym's own; the payload's zone, else the pilot gym's. */
  const zone = timeZone ?? GYM_TZ;
  /** Set when the phone is at another gym than the selected one; LOG waits for the climber's answer. */
  const [wrongGym, setWrongGym] = useState<{ near: GymSlug } | null>(null);
  const canLog = me.data?.profileComplete === true;
  const qc = useQueryClient();
  // A disabled query still hands back what it cached: signed out, nothing private shows.
  const cachedClimbState = useClimbState(slug, canLog, me.data?.id).data?.climbs;
  const climbState = (canLog && cachedClimbState) || {};
  const triesOf = (id: string) => climbState[id]?.tries ?? 0;
  const hasProjects = Object.values(climbState).some((c) => c.project);
  const sentIds = useSent(slug, canLog).data;
  const gameOn = useGameOn();
  const beta = useBetaStatus();
  const betaCounts = useBetaCounts(climbs.map((c) => c.id), canLog && beta.enabled).data;
  // Like climbState: a disabled query still hands back its cache, so signed out or beta off, no counts show.
  const betaOf = (id: string) => (canLog && beta.enabled && betaCounts?.enabled ? (betaCounts.counts[id] ?? 0) : 0);
  const addTry = useTry(slug);
  const toggleProject = useProjectToggle(slug);
  // Signed out, the marks are kept as they change, so signing in brings them back to this wall.
  useEffect(() => {
    if (!me.isSuccess || canLog) return;
    const lit = Object.fromEntries(Object.entries(marks).filter(([, m]) => m !== 'idle')) as Record<string, 'sent' | 'flash'>;
    savePendingMarks({ gym: slug, wallId: wall.id, marks: lit });
  }, [me.isSuccess, canLog, marks, slug, wall.id]);
  // Signed in, marks kept from before sign-in come back once, if they are for this wall's climbs.
  useEffect(() => {
    if (!canLog) return;
    // Any climb on the whole wall: one the filter hides is listed with its mark rather than dropped.
    const ids = new Set(allClimbs.map((c) => c.id));
    const restored = Object.entries(pendingMarksFor(slug, wall.id)).filter(([id]) => ids.has(id));
    if (restored.length > 0) {
      setMarks(Object.fromEntries(restored));
      setKept((k) => new Set([...k, ...restored.map(([id]) => id)]));
    }
    clearPendingMarks();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when logging becomes possible on this sheet
  }, [canLog]);
  const recap = useRecaps(canLog).data?.recaps.find((r) => r.wallId === wall.id);
  const features = climbs.filter((c) => c.isFeature);
  const profile = useProfile(canLog).data;
  const faRights = new Set(profile?.faRights.map((r) => r.climbId));
  const reportedFa = useMyReports(Boolean(me.data)).fa;
  // Graded climbs on this wall's set: the stand-in rule reads them (spec 2026-11-25-tier-brackets).
  const wallGrades = allClimbs.flatMap((c) => (c.gradeNumeric === null ? [] : [c.gradeNumeric]));
  // Your own tier comes first: it is what a send scores against. Signed out, Base, where a new climber starts.
  const tier = me.data?.tier.tier ?? 'BASE';
  const ownTier = Boolean(me.data);
  const standIn = ownTier ? standInTier(wallGrades, tier, { ...DEFAULT_CONFIG, tierBands: bands }) : null;
  const mine = orderRows(climbs.filter((c) => tierOf(c.gradeNumeric, bands) === (standIn ?? tier)), order);
  // The rest of the wall, still loggable: harder climbs sit under your own (the send people chase), easier
  // and ungraded ones fold behind one row. Features have their own list below.
  const rank = (c: GymClimb) => {
    const t = tierOf(c.gradeNumeric, bands);
    return t ? TIERS.indexOf(t) : -1;
  };
  const rest = climbs.filter((c) => !c.isFeature && !mine.includes(c));
  const harder = orderRows(rest.filter((c) => rank(c) > TIERS.indexOf(tier)), order);
  const more = orderRows(rest.filter((c) => rank(c) <= TIERS.indexOf(tier)), order);
  const ungraded = more.filter((c) => c.gradeNumeric === null).length;
  const easier = more.length - ungraded;
  const moreLabel = [easier > 0 && `${easier} easier`, ungraded > 0 && `${ungraded} ungraded`].filter(Boolean).join(' and ') + (more.length === 1 ? ' climb' : ' climbs');
  const [moreOpened, setMoreOpen] = useState(false);
  // A mark on a folded climb (kept from before sign-in, say) keeps the fold open, so nothing is logged unseen.
  const moreOpen = moreOpened || more.some((c) => (marks[c.id] ?? 'idle') !== 'idle');
  const twins = twinNumbers(allClimbs);
  // "Arch · 3rd from left": each climb's place on the wall, counted over every climb on it (owner, 2026-12-10).
  const place = new Map([...allClimbs].filter((c) => !c.isFeature).sort((a, b) => a.spatialIndex - b.spatialIndex).map((c, i) => [c.id, i + 1]));
  const locationOf = (id: string) => {
    const n = place.get(id);
    return n ? `${wall.name} · ${ordinal(n)} from left` : wall.name;
  };
  const setDateLine = wall.setStartedAt ? `Set ${shortDate(wall.setStartedAt, timeZone)}` : 'No set date';
  // The game off: no tiers, one list of every climb in wall order (features keep their own list below).
  const plain = orderRows(climbs.filter((c) => !c.isFeature), order);
  const noMatch = filtered && plain.length === 0 && allCount > 0;
  // Progress ignores the Unsent choice; the list above still honours it.
  const progress = progressClimbs ? keepListed(progressClimbs, allClimbs, kept).filter((c) => !c.isFeature) : plain;
  const sentCount = progress.filter((c) => canLog && sentIds?.has(c.id)).length;
  const tierOnWall = allClimbs.some((c) => !c.isFeature && tierOf(c.gradeNumeric, bands) === (standIn ?? tier));
  const anyTried = (gameOn ? [...mine, ...harder, ...(moreOpen ? more : [])] : plain).some((c) => triesOf(c.id) > 0);
  const holdBounty = gameOn ? bounties.find((b) => b.kind === 'hold') : undefined;
  const climbBounty = (id: string) => (gameOn ? bounties.find((b) => b.kind === 'climb' && b.climbId === id) : undefined);

  /** `answered`: the climber already answered the wrong-gym prompt for this LOG. */
  /** A climb marked after the day was picked can make that day too early for it: the pick then falls back to today. */
  const minDay = earliestDay(latestSetAt(climbs, marks), zone);
  const whenDay = clampWhen(when, minDay);
  async function onLog(answered = false) {
    const picks = climbs
      .filter((c) => (marks[c.id] ?? 'idle') !== 'idle')
      // A climb with tries can't be a flash, whatever its mark says.
      .map((climb) => ({ climb, isFlash: marks[climb.id] === 'flash' && triesOf(climb.id) === 0, tries: triesOf(climb.id), clientId: crypto.randomUUID() }));
    if (picks.length === 0 || !me.data) return;
    // Only the cache: the wrong-gym check never waits, so the payoff below never does either.
    // Which gym you're at stays true for minutes; the fix sent with the log must be fresher.
    const placed = answered ? null : cachedFix(AT_GYM_MAX_AGE_MS);
    const near = placed ? nearestGym(placed) : null;
    if (placed && near && near !== slug) {
      setWrongGym({ near });
      return;
    }
    const fix = cachedFix();
    const tappedAt = Date.now();
    // Without a check-in or a position at the gym, or for an earlier day, the server will not give the wall: the map must not promise it.
    const day = dayFor(whenDay, zone);
    const takes = canTake(checkIn, day ?? 'today', fixAtGym(fix, gymInfo(slug)), closed);
    // Payoff first, from the local engine pass: nothing waits on GPS or the network.
    const points = predictPoints(picks, me.data.tier.tier, bands, wallGrades);
    const predicted = predictLog({
      picks: picks.map(({ climb, isFlash }) => ({
        climbId: climb.id,
        holdColor: climb.holdColor,
        isFlash,
        points: predictPoints([{ climb, isFlash }], me.data!.tier.tier, bands, wallGrades),
      })),
      layer,
      viewer,
    });
    // Names you see: a side you reported reads hidden, and your own and your crew's stay real.
    const shownName = (id: string) =>
      sideName?.(id) || nameFor(id, [layer?.holder, ...(layer?.standings ?? [])].find((p) => p?.userId === id)?.displayName ?? '');
    const prediction = takes ? predicted : { ...predicted, claim: false, flip: false, shareAfter: predicted.shareBefore };
    const take = !takes ? null : takeStatus({ prediction, wallName: wall.name, batch: points, perSend, layer, viewer, mySide: viewer.sideId ?? null, sideName: shownName });
    const line = take ? joinTake(take) : null;
    onPayoff(wall.id, points, prediction, line);
    const tickId = onLogged?.({
      takeLine: line,
      take,
      wallId: wall.id,
      wallName: wall.name,
      sends: picks.length,
      flashIds: picks.filter((x) => x.isFlash).map((x) => x.clientId),
      startedAt: tappedAt,
      // Still claimable by you: a bounty on a climb you have not yet been paid for. No number until the server answers.
      bountyClimb: picks.some((p) => climbBounty(p.climb.id)?.youClaimed === null),
      firstAscents: picks.filter((p) => gameOn && faOpen(wall, p.climb)).map((p) => p.clientId),
      scoutables: picks.map(({ climb, clientId, tries }) => ({
        clientId,
        climbId: climb.id,
        grade: climb.grade,
        holdName: holdName(climb.holdColor),
        holdColor: climb.holdColor,
        // The server's canScout predates this send; what matters is whether the window is still open to you.
        // scoutTarget then requires that this send counted.
        canScout: climb.scout ? climb.scout.lockedAt === null && climb.scout.scouts < climb.scout.cap && !climb.scout.youScouted : false,
        tries: tries > 0 ? tries : undefined,
        project: climbState[climb.id]?.project ?? false,
      })),
      level: profile ? { level: profile.level, xp: profile.xp, xpToNext: profile.xpToNext } : undefined,
      hardestBefore: me.data.grade.hardest,
    });
    setMarks({});
    setWhen('today');
    setKept((k) => new Set([...k, ...picks.map((p) => p.climb.id)]));
    setDone((d) => new Map([...d, ...picks.map((p) => [p.climb.id, p.isFlash ? 'flash' : 'sent'] as const)]));
    setResult({ sends: picks.length, xp: 0, state: 'syncing' });

    // Saved to the queue at once; the position is asked for after and patched in.
    const outcome: LogOutcome = await log(
      picks.map(({ climb, isFlash, clientId, tries }) => ({
        clientId,
        climbId: climb.id,
        isFlash,
        isRepeat: false,
        tappedAt,
        ...(day ? { day } : {}),
        ...(tries > 0 ? { tries } : {}),
      })),
      // Today's position says nothing about an earlier day: that send goes out with none.
      day ? false : fix,
    ).catch(() => ({ status: 'failed' }) as const);
    // The sent climbs' tries are frozen now, and a sent project moves lists.
    void qc.invalidateQueries({ queryKey: [MY_CLIMBS_KEY, slug] });
    void qc.invalidateQueries({ queryKey: PROJECTS_KEY });
    onSettled?.(wall.id, outcome.status);
    if (tickId !== undefined) onTickOutcome?.(tickId, outcome);
    setResult(
      outcome.status === 'synced'
        ? // The server's number replaces the prediction, quietly.
          { sends: picks.length, xp: outcome.accepted.reduce((s, a) => s + (a.xp ?? 0), 0), state: 'saved', outcome }
        : { sends: picks.length, xp: 0, state: outcome.status, outcome },
    );
  }
  /** The climbs on this sheet belong to the selected gym, so Switch changes the gym and logs nothing. */
  function switchGym(near: GymSlug) {
    setWrongGym(null);
    setMarks({});
    setGym(near);
    onClose();
  }
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  // The marks LOG will send: the listed climbs' marks, the same set onLog reads.
  const count = climbs.filter((c) => (marks[c.id] ?? 'idle') !== 'idle').length;
  // Ask for the position at the first mark (not on opening the sheet), so the wrong-gym check at LOG reads it from the cache.
  const marked = count > 0;
  useEffect(() => {
    // The position only gates territory, so with the game off there is nothing to ask for.
    if (canLog && marked && gameOn) void getFix();
  }, [canLog, marked, gameOn]);

  return (
    <>
      <header className="shrink-0 touch-none px-4 pt-3 pb-2 lg:touch-auto lg:px-6 lg:pt-6" onPointerDown={onDragStart}>
        <div className="flex items-start justify-between gap-3">
          <h2 ref={heading} id={titleId} tabIndex={-1} className="text-[22px] leading-[1.2] font-semibold outline-none">
            {wall.name}
          </h2>
          <p data-wall-set-date className="ml-auto pt-2.5 text-[13px] whitespace-nowrap text-fg-muted">{setDateLine}</p>
          <div className="flex shrink-0 items-start">
            {gameOn && <p className="pt-2.5 text-right text-[13px] text-fg-muted">This month</p>}
            <button
              type="button"
              aria-label="Close wall"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onClose}
              className="vekt-press -mr-3 grid size-11 shrink-0 place-items-center text-fg"
            >
              <RemixIcon name="closeSmall" className="size-6" />
            </button>
          </div>
        </div>
        <div className="mt-1 max-w-[46ch]">
          {!gameOn && canLog && sentIds && !noMatch && (
            <p data-sent-count className="text-[15px] leading-[1.4] tabular-nums">
              {sentCount} of {progress.length} sent
            </p>
          )}
          {filtered && (
            <div data-filter-line className="flex flex-wrap items-center gap-x-3">
              <p className="text-[15px] leading-[1.4] tabular-nums">
                Showing {plain.length} of {allCount} climbs
              </p>
              {!noMatch && <ClearFilters onClick={onClearFilter} />}
            </div>
          )}
          {gameOn && (
          <div className="flex items-start justify-between gap-1">
            <Sentence wall={wall} layer={layer} viewer={viewer} perSend={perSend} />
            {wall.setStatus === 'turf' && layer?.holder && <HolderMenu holder={layer.holder} />}
          </div>
          )}
          {holdBounty && (
            <p data-bounty-hold className="mt-1 text-[13px] leading-[1.4] font-semibold text-yours tabular-nums">
              {holdLine(holdBounty)}
            </p>
          )}
          {gameOn && (
            <div data-area-line className="mt-1 text-[13px] leading-[1.4] text-fg-muted tabular-nums empty:hidden">
              {area?.line}
            </div>
          )}
          {gameOn && <SegmentDuel layer={layer} viewer={viewer} view={view} />}
        </div>
      </header>

      <div ref={listRef} data-sheet-list className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 lg:px-6">
        {result && notices(result).length > 0 && (
          <div role="status" data-log-notice className="border-b border-hair py-3">
            {notices(result).map((n) => (
              <p key={n.code} className="max-w-[44ch] text-[13px] leading-[1.35] [&+&]:mt-2">
                {n.text}
              </p>
            ))}
          </div>
        )}
        {noMatch && (
          <div data-no-match className="py-4">
            <p className="text-[15px] leading-[1.4]">No climbs match your filters</p>
            <ClearFilters onClick={onClearFilter} />
          </div>
        )}
        {gameOn && standIn && !noMatch && (
          <p data-stand-in className="mt-2 text-[15px] leading-[1.4]">
            No {label(tier)} climbs here this set. {label(standIn)} climbs count as {label(tier)}.
          </p>
        )}
        {(gameOn ? [
          { key: 'mine', list: mine, open: true, label: `${tier} climbs, left to right on the wall`, head: null },
          {
            key: 'harder',
            list: harder,
            open: true,
            label: 'Harder climbs, left to right on the wall',
            head: harder.length > 0 && (
              <div data-harder-head className="mt-4 border-t border-hair pt-3">
                <h3 className="text-[13px] font-semibold text-fg-muted">Harder than {label(tier)}</h3>
                {ownTier && <p className="text-[13px] leading-[1.4] text-fg-muted">A send above your bracket scores more than one in it.</p>}
              </div>
            ),
          },
          {
            key: 'more',
            list: more,
            open: moreOpen,
            label: 'Easier and ungraded climbs, left to right on the wall',
            head: more.length > 0 && (
              <button
                type="button"
                data-more-climbs
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((o) => !o)}
                className="vekt-press mt-4 flex min-h-[52px] w-full items-baseline justify-between gap-3 border-t border-hair py-3.5 text-left"
              >
                <span className="text-[15px] font-medium tabular-nums">{moreLabel}</span>
                <span className="text-[14px] text-fg-muted">{moreOpen ? 'Hide' : 'Show'}</span>
              </button>
            ),
          },
        ] : [{ key: 'all', list: plain, open: true, label: 'Climbs, left to right on the wall', head: null }]).filter(() => !noMatch).map((group) => (
          <Fragment key={group.key}>
            {group.head}
            {group.open && (group.key === 'mine' || group.key === 'all' || group.list.length > 0) && (
        <ul aria-label={group.label} data-climbs={group.key} className="mt-1">
          {group.list.map((c) => {
            const tried = triesOf(c.id) > 0;
            // A flash marked before the first try reads as a send once tried.
            const mark = marks[c.id] ?? 'idle';
            const state = tried && mark === 'flash' ? 'sent' : mark;
            const saved = done.get(c.id);
            const meta = rowMeta(climbState[c.id]);
            const showStrip = picked === c.id && canLog && !saved && !sentIds?.has(c.id);
            const clips = betaOf(c.id);
            const twin = twins.get(c.id);
            const looks = `${c.grade} ${holdName(c.holdColor)}`.trim();
            const name = twin ? `${looks} #${twin}` : looks;
            const scoutLine = scoutRowLabel(c.scout, c.grade);
            const bounty = climbBounty(c.id);
            const fa = gameOn && faOpen(wall, c);
            return (
              <li
                key={c.id}
                data-climb={c.id}
                className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-hair pl-2.5 -ml-2.5 ${picked === c.id ? 'bg-indigo/[0.045] shadow-[inset_3px_0_0_var(--accent-mark)]' : ''}`}
              >
                <button
                  type="button"
                  data-climb-row
                  aria-pressed={picked === c.id}
                  onClick={() => onPick(picked === c.id ? null : c.id)}
                  className="vekt-press flex min-h-12 min-w-0 items-center gap-2.5 py-1 text-left"
                >
                  {/* The grade text stays "V4 Red #2" for screen readers and e2e; the squircle shows the colour. */}
                  <span data-climb-grade className="flex shrink-0">
                    <GradeSquircle grade={c.grade} hold={c.holdColor} hold2={c.holdColor2} />
                    <span className="sr-only">
                      {' '}{holdName(c.holdColor)}
                      {twin && <span data-climb-twin={twin}>{' '}#{twin}</span>}
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-col justify-center">
                    <span data-climb-location className={`truncate text-[15px] ${picked === c.id ? 'font-semibold' : 'font-medium'}`}>
                      {locationOf(c.id)}
                    </span>
                    {(() => {
                      const parts = [
                        !gameOn && canLog && sentIds?.has(c.id) && <span key="sent" data-climb-sent-mark className="text-fg-muted">Sent</span>,
                        meta && (
                          <span key="meta" data-climb-project-meta>
                            {climbState[c.id]?.project ? (
                              <>
                                <span className="text-yours">Project</span>
                                {meta.slice('Project'.length)}
                              </>
                            ) : (
                              meta
                            )}
                          </span>
                        ),
                        clips > 0 && (
                          <span key="beta" data-climb-beta={clips} className="inline-flex items-center gap-0.5 align-bottom">
                            <RemixIcon name="playCircle" className="size-[14px]" />
                            {`${clips} beta`}
                          </span>
                        ),
                        bounty && (
                          <span key="bounty" data-climb-bounty={bounty.sealed && bounty.rewardXp === null ? 'sealed' : 'open'} className="font-semibold text-yours">
                            {climbFlag(bounty)}
                          </span>
                        ),
                        fa && <span key="fa" data-climb-fa className="font-semibold">FA open</span>,
                        scoutLine && <span key="scout" data-climb-scout>{scoutLine}</span>,
                      ].filter(Boolean);
                      return parts.length > 0 ? (
                        <span className="truncate text-[13px] text-fg-muted">
                          {parts.map((part, i) => (i === 0 ? part : <Fragment key={i}>{' · '}{part}</Fragment>))}
                        </span>
                      ) : null;
                    })()}
                  </span>
                </button>
                <span className="flex shrink-0 items-center">
                {/* Opens the climb's page. A sibling of the row button, so the row still picks. Hidden while marks are lit:
                    the trip would unmount this sheet and drop them. */}
                {hasLitMarks(marks) ? (
                  <span className="h-11 w-8 shrink-0" aria-hidden="true" />
                ) : (
                  <Link
                    to="/climb/$id"
                    params={{ id: c.id }}
                    state={{ from: 'map' } as never}
                    onClick={keepWallInHistory}
                    data-climb-link
                    aria-label={`${name}, open climb page`}
                    className="vekt-press grid h-11 w-8 shrink-0 place-items-center text-fg-muted"
                  >
                    <RemixIcon name="arrowRightS" className="size-5" />
                  </Link>
                )}
                {saved && state === 'idle' ? (
                  <span data-climb-sent={saved} className="px-2 text-[13px] text-fg-muted">
                    {saved === 'flash' ? 'Flashed' : 'Sent'}
                  </span>
                ) : (
                  <span className="flex shrink-0 items-center gap-1.5">
                    {/* Shown beside a sent row only: once flashed, the main chip says so. */}
                    {state === 'sent' && !tried && (
                      <button
                        type="button"
                        data-flash-toggle
                        aria-label={`${name}, mark as a flash`}
                        onPointerDown={() => pressFeedback('tick')}
                        onClick={() => setMarks((m) => ({ ...m, [c.id]: 'flash' }))}
                        className="vekt-chip px-2.5 text-[13px]"
                      >
                        <RemixIcon name="flash" className="size-4" />
                        <span>Flash</span>
                      </button>
                    )}
                  <button
                      type="button"
                      data-state={state}
                      data-active={state !== 'idle' || undefined}
                      aria-label={`${name}, ${state === 'idle' ? 'not sent' : state}`}
                      onPointerDown={() => pressFeedback('tick')}
                      onClick={() => setMarks((m) => ({ ...m, [c.id]: nextMark(state, tried) }))}
                      className="vekt-chip min-w-[72px] text-[14px]"
                    >
                      {state !== 'idle' && <RemixIcon name={state === 'flash' ? 'flash' : 'check'} className="size-4" />}
                      <span>{ACTION_TEXT[state]}</span>
                    </button>
                  </span>
                )}
                </span>
                {showStrip && (
                  <TryStrip
                    climbId={c.id}
                    name={name}
                    tries={triesOf(c.id)}
                    project={climbState[c.id]?.project ?? false}
                    hasProjects={hasProjects}
                    onTry={() => addTry.mutate({ climbId: c.id, delta: 1 })}
                    onUndo={() => addTry.mutate({ climbId: c.id, delta: -1 })}
                    onProject={(on) => toggleProject.mutate({ climbId: c.id, on })}
                  />
                )}
                {/* A sibling of the row button, so a tap on a clip never un-picks the row (and unmounts the player). */}
                {picked === c.id && (
                  <BetaStrip climbId={c.id} name={name} signedIn={canLog} sentHere={Boolean(saved || sentIds?.has(c.id) || state !== 'idle')} />
                )}
              </li>
            );
          })}
        </ul>
            )}
            {group.key === 'mine' && mine.length === 0 && (
              <p className="mt-2 text-[15px] leading-[1.4]">{filtered && tierOnWall ? 'None match your filters' : `No ${tier} climbs on this wall right now.`}</p>
            )}
          </Fragment>
        ))}
        {features.length > 0 && (
          <ul aria-label="Features" data-features className="mt-4 grid gap-1 border-t border-hair pt-3 text-[13px]">
            {features.map((c) => {
              // An FA name you reported reads as no name for you, as a held one does for everyone.
              const faName = c.faName && !reportedFa.has(c.id) ? c.faName : null;
              return (
              <li key={c.id} data-feature className="flex flex-col gap-2">
                <div className="flex justify-between gap-3">
                  <span>Feature, {c.grade}</span>
                  <span className={`flex items-center ${faName ? '' : 'text-fg-muted'}`}>
                    {faName ? `First ascent ${faName}` : faRights.has(c.id) ? 'First ascent is yours' : 'First ascent open'}
                    {/* Stays mounted after a report, so its thanks line can finish; its "…" goes. */}
                    {c.faName && <ReportMenu target={{ type: 'fa', id: c.id }} name={c.faName} className="-my-3 -mr-3" />}
                  </span>
                </div>
                {!c.faName && faRights.has(c.id) && <NameIt climbId={c.id} label={`${wall.name} ${c.grade}`} />}
              </li>
              );
            })}
          </ul>
        )}
        {recap && (
          <a
            href={`/api/recap/${encodeURIComponent(recap.setId)}`}
            download={`vekt-recap-${recap.setId}.svg`}
            data-recap-link
            className={`${TEXT_ACTION} mt-3 -ml-2`}
          >
            New set recap, {fmtDate(recap.endedAt)}
          </a>
        )}
        <MissingClimbLink gym={slug} wallId={wall.id} wallName={wall.name} />
      </div>

      {wrongGym && (
        <div role="alert" data-wrong-gym className="shrink-0 border-t border-hair px-4 py-3 lg:px-6">
          <p className="text-[15px] leading-[1.4]">You&rsquo;re at {gymInfo(wrongGym.near).name}.</p>
          <div className="-ml-2 flex flex-wrap gap-x-4">
            <button type="button" data-wrong-gym-switch onClick={() => switchGym(wrongGym.near)} className={TEXT_ACTION}>
              Switch to {gymInfo(wrongGym.near).name}
            </button>
            <button
              type="button"
              data-wrong-gym-keep
              onClick={() => {
                setWrongGym(null);
                void onLog(true);
              }}
              className={TEXT_ACTION}
            >
              Keep {info.name}
            </button>
          </div>
        </div>
      )}
      {canLog && (
        // wrap-reverse: when the check-in line doesn't fit beside the chips, it takes its own row above them.
        <div data-log-when-row className="flex shrink-0 flex-wrap-reverse items-center gap-x-3 gap-y-1 border-t border-hair px-4 py-1 lg:px-6">
          <LogWhenPicker
            value={whenDay}
            onChange={setWhen}
            min={minDay}
            max={gymToday(zone)}
          />
          {gameOn && <CheckInStatus />}
        </div>
      )}
      <footer className="flex shrink-0 items-center gap-4 border-t border-hair px-4 py-2 lg:px-6 lg:py-3">
        <button
          type="button"
          disabled={!canLog || count === 0 || wrongGym !== null}
          onClick={() => void onLog()}
          className="vekt-cta min-w-[104px] text-[15px]"
        >
          <span>Log{count > 0 ? ` ${count}` : ''}</span>
        </button>
        {me.isPending ? null : !canLog ? (
          <SignInNote signedIn={Boolean(me.data)} marked={count > 0} />
        ) : result ? (
          <LogResultLine result={result} gameOn={gameOn} />
        ) : (
          <p className="max-w-[24ch] text-[13px] leading-[1.35] text-fg-muted">
            {anyTried ? 'Tap what you sent. A climb you’ve tried can’t be flashed.' : 'Tap what you sent. Mark a first try as a flash.'}
          </p>
        )}
      </footer>
    </>
  );
}
