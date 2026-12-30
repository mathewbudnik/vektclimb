import { tryOf } from '@vekt/engine';
import { gymInfo, plasticName, structureOf, type GymClimb, type GymSlug, type InkId, type LayerStateDTO } from '@vekt/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { AnimatePresence, useReducedMotion } from 'motion/react';
import { useRouter, useRouterState } from '@tanstack/react-router';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCrew } from '../crew/useCrew';
import { useBackdropDepth } from '../design/depth';
import { Frame } from '../design/Frame';
import { GymPicker } from '../gym/GymPicker';
import { SprayWallLinks } from '../spray/SprayWallLinks';
import { useGameOn } from '../gym/useGameOn';
import { gymFromUrl, useGym } from '../gym/GymContext';
import { GymNotFoundError, fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { InboxBell } from '../inbox/InboxBell';
import { readAsk, recordDone, recordNotNow, shouldAsk } from '../push/askPolicy';
import { PushAskSheet } from '../push/PushAskSheet';
import { pushDenied, usePush } from '../push/usePush';
import type { PayoffRun } from '../log/Payoff';
import { TagOnly, tagRunFor } from '../log/TagOnly';
import { TickMoment, type CaptureContext, type TickRun } from '../log/TickMoment';
import { cachedFix, useLogQueue, type LogOutcome } from '../log/useLogQueue';
import { showsTakeLine, tickView } from '../log/tickView';
import { beatLine } from '../map/bountyCopy';
import type { Prediction } from '../map/logReaction';
import { useGymLive } from '../live/useGymLive';
import { GymMap, type MapApi, type MapOverlay } from '../map/GymMap';
import { MAP_FIRST_CROP, MAP_FIRST_PAINT, mapFirstOn } from '../map/mapFirst';
import { PARKED } from '../parked';
import { MapFirstHud } from '../map/MapFirstHud';
import { networkDown, useOnline } from '../map/useOnline';
import { SheetHost, useClimbTap, type ZoneAsk } from '../mapfirst/SheetHost';
import { MapFirstLayer, climbsFrom } from '../map/MapFirstLayer';
import { layerRows, useMapLayers } from '../map/useMapLayers';
import { CLIMBS_K, GRADES_AT, zoomFor, zoomToFit } from '../map/rowLayout';
import { canSee, turnToSee } from '../map/turnToSee';
import { GymSheet } from '../map/GymSheet';
import { areaName } from '../map/areaName';
import { logFromSearch, wallFromSearch, wallMayOpen, withoutWallParam, zoneFromSearch } from '../map/wallParam';
import { pendingWall } from '../map/pendingMarks';
import { useBackLayers } from '../map/backLayers';
import { countsTowardLine, dayOfMonth, everythingOpen, monthName, newThisWeek } from '../map/territoryCopy';
import { loadInPlayed, playLoadIn, wallsDrawn } from '../map/loadIn';
import { openingAngle } from '../map/camera';
import { FloorOnly, StatePanel, StillLoading, bundledFloorFor, floorFromLines } from '../map/MapStates';
import { OfflineNotice, OfflineSlot } from '../map/OfflineNotice';
import { climbsByWall, graded } from '../map/model';
import { zoneDetail } from '../map/zoneText';
import { TerritoryBar } from '../map/TerritoryBar';
import { heldInks, shares, wallScore, type Eyes } from '../map/territoryView';
import { CrewLegend, MapHeader } from '../map/CrewMapKey';
import { CrownLine } from '../map/CrownLine';
import { crownLine } from '../map/crown';
import { crewHeader, individualHeader } from '../map/crewMapView';
import { IndividualKey } from '../map/IndividualKey';
import { ToolButton } from '../map/ToolButton';
import { Glass } from '../design/GlassButton';
import { readMapView, writeMapView } from '../map/mapViewStorage';
import { climberHex, readableInk, type MapView } from '../map/print';
import { ViewSwitch } from '../map/ViewSwitch';
import { CheckInStatus, useCheckIn } from '../log/CheckInStatus';
import { canTake, fixAtGym } from '../log/checkIn';
import { TERRITORY_GAME } from '../territoryGame';
import { myInk } from '../map/wallLook';
import { gradeText } from '../climbsheet/climbFacts';
import type { Target } from '../map/capture/predict';
import { TerritoryLayer, scoreBox, type Guide } from '../map/capture/TerritoryLayer';
import { LostWall, SHOWN, lostOn, useLostIt } from '../map/capture/LostWall';
import { useDialPreview } from '../map/capture/dialPreview';
import { meOf, useTerritoryGame } from '../map/capture/useTerritoryGame';
import { useTerritorySwitch } from '../map/territorySwitch';
import { TodayCapsule } from '../map/TodayCapsule';
import { LOG_SHEET_FRAC } from '../log/logSheet';
import { hideNames, wallStakes } from '../log/wallStake';
import { raceSentence } from '../map/race';
import { useWide } from '../map/WallSheet';
import { sheetOf } from '../mapfirst/routes';
import { mapSides, useMyReports, useNameFor } from '../safety/useNameFor';
import { useMe } from '../session';
import { sendFailed } from '../climb/sendResult';
import { MapCapture, captureRun, type CaptureRun } from '../map/hold/MapCapture';
import { LogBar } from '../map/hold/LogBar';
import { LogDock } from '../map/hold/LogDock';
import { PetalMenu } from '../map/hold/PetalMenu';
import { sideOf, usePetalSide } from '../map/hold/petalSide';
import { useHoldMenu } from '../map/hold/useHoldMenu';
import { useMapLog, type MapLogClimb } from '../map/hold/useMapLog';
import { useSent } from '../sent/useSent';
import { activeCount, cleared, progressIds, shownIds } from '../filters/climbFilter';
import { FilterButton, FilterSheet } from '../filters/FilterSheet';
import { effectiveFilter, useClimbFilter } from '../filters/useClimbFilter';

export { GymNotFoundError, fetchGym };

// The old shell's pieces (`?mapfirst=0`) in their own chunks: map-first never draws them, so it never downloads them.
const loadLogList = () => import('../log/LogList');
const loadWallSheet = () => import('../map/WallSheetView');
const loadSinceLastVisit = () => import('../replay/SinceLastVisit');
const LogList = lazy(() => loadLogList().then((m) => ({ default: m.LogList })));
const WallSheet = lazy(() => loadWallSheet().then((m) => ({ default: m.WallSheet })));
const SinceLastVisit = lazy(() => loadSinceLastVisit().then((m) => ({ default: m.SinceLastVisit })));

const NO_LAYERS: LayerStateDTO[] = [];
const NO_FLIPS = new Map<string, number>();
/** On the Log screen a phone's map frames walls and climbs in the half above the list; a wide screen's map already stops at the list. */
const logFree = (size: [number, number], top: number): [number, number, number, number] =>
  window.matchMedia('(min-width: 1024px)').matches ? [0, top, size[0], size[1] - 40] : [0, top, size[0], size[1] * (1 - LOG_SHEET_FRAC)];

/** Map-first: how long without a gesture before the HUD comes back even if the camera never reported its settle. */
const HUD_BACKSTOP_MS = 1500;
/** Room a lost wall keeps free at the foot of a phone, for its panel (map/capture/LostWall.tsx). */
const LOST_ROOM = 215;
const GESTURE_EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'wheel'] as const;

export function MapScreen() {
  const { slug, info } = useGym();
  // Map-first draws this screen under its sheets too (/profile, /climb/$id…), where `/` has no match: no search then.
  const search: { view?: MapView } = useSearch({ from: '/', shouldThrow: false }) ?? {};
  const navigate = useNavigate();
  // With the game off the map is the gym's climbs only: Individual, whatever the URL or the stored view says.
  const gameOn = useGameOn();
  // Read once per mount on purpose: the URL and localStorage do not change while the map is mounted.
  const mapFirst = useMemo(mapFirstOn, []);
  // Off, fetch the old shell's pieces at once, so a first wall tap opens its sheet without waiting on the network.
  useEffect(() => {
    if (!mapFirst) for (const load of [loadLogList, loadWallSheet, loadSinceLastVisit]) void load().catch(() => {});
  }, [mapFirst]);
  // The URL wins; without one the remembered choice holds, and Individual leads until Crew is picked.
  // Map-first has no Crew switch: the climbs' map, whatever the URL or the stored view says.
  const view: MapView = gameOn && !mapFirst && !PARKED.crews ? (search.view ?? readMapView()) : 'individual';
  const setView = useCallback(
    (next: MapView) => {
      writeMapView(next);
      void navigate({ to: '/', search: { view: next }, replace: true });
    },
    [navigate],
  );
  const qc = useQueryClient();
  // 60 s like the climb screens: a quick look at another app does not pull the whole gym again. A return after a minute
  // still refetches, which is how a game-off gym (no live socket) shows a new set.
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug), retry: noRetryIfMissing, staleTime: 60_000 });
  const live = useGymLive(slug, { enabled: gameOn });
  const bundled = bundledFloorFor(slug);
  const me = useMe();
  const crew = useCrew(Boolean(me.data?.crewId));
  const reported = useMyReports(me.data?.profileComplete === true);
  const sent = useSent(slug, Boolean(me.data));
  const mapLayers = useMapLayers(slug, Boolean(me.data), gameOn && !TERRITORY_GAME);
  const viewer = useMemo(
    () => ({
      userId: me.data?.id ?? null,
      crewUserIds: new Set([...(me.data ? [me.data.id] : []), ...(crew.data?.members.map((m) => m.userId) ?? [])]),
      // Area and gym counts are per side: your crew, or you when you have none. Signed out, no side.
      sideId: me.data ? (me.data.crewId ?? me.data.id) : null,
      crewed: Boolean(me.data?.crewId),
      // The ids nameFor reads "A climber": reported players, except you and your crewmates.
      hiddenIds: new Set([...reported.player].filter((id) => id !== me.data?.id && !crew.data?.members.some((m) => m.userId === id))),
    }),
    [me.data, crew.data, reported.player],
  );
  // What you reported reads hidden for you; your own crew (never reportable by you) and your own name stay real.
  const sides = useMemo(
    () =>
      live.territory
        ? mapSides(live.territory.sides, reported, me.data ?? null, crew.data ? { id: crew.data.id, name: crew.data.name } : null)
        : undefined,
    [live.territory, crew.data, reported, me.data],
  );
  // How low the map's controls reach, so a tapped wall is framed below them, never under them.
  // A callback ref: the controls mount after the map's first data, not with the screen.
  const [hudBottom, setHudBottom] = useState(0);
  const hudRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(() => setHudBottom(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [selected, selectWall] = useState<string | null>(null);
  // Map-first has no wall sheet: the mock-up's tap opens a climb sheet that is not built yet, so nothing selects a wall there.
  // A selected wall would also put the old sheet and tile up, make the map inert and take the controls away.
  const setSelected = useCallback((id: string | null) => {
    if (!mapFirst) selectWall(id);
  }, [mapFirst]);
  // A push about one wall opens the map at `?wall=<id>`: open that wall's sheet once, then take the param off the URL.
  // A since-last-visit replay goes first: the sheet waits until it has ended, so the replay never plays over it.
  const router = useRouter();
  const wallParam = useRouterState({ select: (s) => wallFromSearch(s.location.search) });
  // Held with its gym: a switch of gym before it opens drops it, so it never opens on another gym's map.
  const [heldWall, setHeldWall] = useState<{ gym: GymSlug; wall: string } | null>(null);
  // Map-first has no wall sheet: the camera glides to that wall instead, once the load-in has ended (effect below `intro`).
  const [glideWall, setGlideWall] = useState<{ gym: GymSlug; wall: string } | null>(null);
  /** The wall an alert or the inbox opened the map at: if I lost it, its panel says so (LostWall.tsx) once: closed, won back, or left behind, it does not come up again by itself. */
  const [asked, setAsked] = useState<{ gym: GymSlug; wall: string; n: number } | null>(null);
  const asks = useRef(0);
  const [replayQuietFor, setReplayQuietFor] = useState<GymSlug | null>(null);
  useEffect(() => {
    // The sheet already shows this wall (a chevron tap put the param there for Back): leave it until the sheet closes.
    if (!wallParam || !gym.data || wallParam === selected) return;
    // A link to another gym: its wall waits until the map has switched to that gym.
    const named = gymFromUrl(router.state.location.pathname, router.state.location.search);
    if (named && named !== slug) return;
    if (gym.data.walls.some((w) => w.id === wallParam)) (mapFirst ? setGlideWall : setHeldWall)({ gym: slug, wall: wallParam });
    if (mapFirst) setAsked({ gym: slug, wall: wallParam, n: ++asks.current });
    const { pathname, search } = router.state.location;
    void router.navigate({ to: pathname, search: withoutWallParam(search as Record<string, unknown>), replace: true } as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `selected` only gates a param already shown
  }, [wallParam, gym.data, router, slug]);
  // Back from sign-in with marks made signed out: reopen their wall, where the sheet lights them again.
  const canLog = me.data?.profileComplete === true;
  useEffect(() => {
    if (!canLog || !gym.data) return;
    const kept = pendingWall(slug);
    if (kept && gym.data.walls.some((w) => w.id === kept)) setHeldWall({ gym: slug, wall: kept });
  }, [canLog, gym.data, slug]);
  useEffect(() => {
    if (!heldWall) return;
    if (heldWall.gym !== slug) return setHeldWall(null);
    if (!wallMayOpen(gameOn && !mapFirst, replayQuietFor, slug)) return;
    setSelected(heldWall.wall);
    setHeldWall(null);
  }, [heldWall, replayQuietFor, slug, gameOn, mapFirst]);
  /** The area the map is framing and the sheet is listing; null shows the gym. */
  const [area, setAreaState] = useState<string | null>(null);
  // The map opens whole: the zones sheet waits for the Zones button, or an area picked on the map.
  const [zonesOpen, setZonesOpen] = useState(false);
  const setArea = useCallback((id: string | null) => {
    setAreaState(id);
    if (id) setZonesOpen(true);
  }, []);
  const close = useCallback(() => {
    setSelected(null);
    // A wall left in the URL for Back must not reopen a sheet closed by hand on reload.
    const { pathname, search } = router.state.location;
    if (wallFromSearch(search)) void router.navigate({ to: pathname, search: withoutWallParam(search as Record<string, unknown>), replace: true } as never);
  }, [router]);
  // The tab bar's Log button (`?log=true`): the Log screen, a list of zones and walls (owner 2026-12-11: Log is its own
  // fast screen, not a second map). A wall opens the same sheet the map does; closing it comes back to the list.
  // Map-first has no Log list: an old `?log=true` on any path (/you?log=true) is the bare map, as router.tsx makes it on '/'.
  const logging = useRouterState({ select: (s) => !mapFirst && logFromSearch(s.location.search) });
  // The Log list's zone lives in the URL: a climb page opened from the list comes Back to the same list.
  const logZone = useRouterState({ select: (s) => (!mapFirst && logFromSearch(s.location.search) ? zoneFromSearch(s.location.search) : null) });
  const setLogZone = useCallback(
    (zone: string | null) => {
      const { pathname, search } = router.state.location;
      const { zone: _zone, ...rest } = search as Record<string, unknown>;
      void router.navigate({ to: pathname, search: zone ? { ...rest, zone } : rest, replace: true } as never);
    },
    [router],
  );
  useEffect(() => {
    if (logging) setZonesOpen(false);
  }, [logging]);
  /** The climb picked in the sheet; its tick lights on the wall. */
  const [picked, setPicked] = useState<string | null>(null);
  // A grade chip opens its wall with its climb already picked; any other way in opens the wall with nothing picked.
  const pickOnOpen = useRef<string | null>(null);
  useEffect(() => {
    setPicked(pickOnOpen.current);
    pickOnOpen.current = null;
  }, [selected]);
  const selectClimb = useCallback(
    (wallId: string, climbId: string) => {
      if (wallId === selected) return setPicked(climbId);
      pickOnOpen.current = climbId;
      setSelected(wallId);
    },
    [selected],
  );
  // Map-first: a climb mark opens the climb's sheet over the map; the camera stays where it is (mapfirst/SheetHost.tsx).
  const climbTap = useClimbTap();
  // Back steps out one layer at a time: the focused climb, then the wall's sheet (map/backLayers).
  const pickedNow = useRef(picked);
  pickedNow.current = picked;
  useBackLayers(selected ? (picked ? 2 : 1) : 0, (n) => {
    let left = n;
    if (pickedNow.current && left > 0) {
      setPicked(null);
      left--;
    }
    if (left > 0) close();
  });
  const [payoff, setPayoff] = useState<PayoffRun | null>(null);
  const payoffSeq = useRef(0);
  // LOG → the map's reaction plays first, then the tick moment celebrates it; Continue closes it.
  const [tick, setTick] = useState<TickRun | null>(null);
  const pendingTick = useRef<TickRun | null>(null);
  const tickSeq = useRef(0);
  // Game off: the log waiting for the server's answer, then the run whose tag step is open.
  const plainRun = useRef<TickRun | null>(null);
  const [tagRun, setTagRun] = useState<TickRun | null>(null);
  // The walls you hold when LOG is pressed, for the capture moment (layers come from the live state further down).
  const layersNow = useRef<LayerStateDTO[]>([]);
  const meNow = useRef<string | null>(null);
  meNow.current = me.data?.id ?? null;
  const onLogged = useCallback((run: Omit<TickRun, 'id'>) => {
    const id = ++tickSeq.current;
    const userId = meNow.current;
    const holding = userId ? layersNow.current.filter((l) => l.unitKind === 'wall' && l.holder?.userId === userId).length : undefined;
    // Game off: no tick moment to queue up; the tag step waits for the answer.
    if (gameOn) pendingTick.current = { ...run, id, holding };
    else plainRun.current = { ...run, id };
    return id;
  }, [gameOn]);
  /** The server's answer for a log: the tick moment shows its numbers, whether it is up yet or still waiting for the payoff. */
  const onTickOutcome = useCallback((id: number, outcome: LogOutcome) => {
    if (pendingTick.current?.id === id) pendingTick.current = { ...pendingTick.current, outcome };
    if (plainRun.current?.id === id) {
      const next = tagRunFor(plainRun.current, outcome);
      if (next) setTagRun(next);
      plainRun.current = null;
    }
    setTick((t) => (t?.id === id ? { ...t, outcome } : t));
    // The map's payoff is still up and the answer says the send didn't count: drop its predicted take line, as the tick moment does.
    if (id === tickSeq.current && outcome.status === 'synced' && !showsTakeLine(tickView(outcome, false))) setPayoff((p) => (p?.line ? { ...p, line: null } : p));
    // A claim changes what the gym says (a sealed bounty reads "Bounty +N" once it is yours): fetch it again.
    if (outcome.status === 'synced' && outcome.bounties?.length) void qc.invalidateQueries({ queryKey: ['gym', slug] });
    // The answer came after Continue: the same line, as a toast.
    if (dismissed.current.has(id) && outcome.status === 'synced' && outcome.bounties?.length) {
      setToast({ id, lines: outcome.bounties.map(beatLine) });
    }
  }, [qc, slug]);
  /** Ticks the climber has dismissed: an answer for one of them is a toast, not a beat. */
  const dismissed = useRef(new Set<number>());
  const tickNow = useRef<TickRun | null>(null);
  tickNow.current = tick;
  const [toast, setToast] = useState<{ id: number; lines: string[] } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);
  // A flush nobody was waiting on (offline, then back online; or a later app open) pays out as a toast too.
  const { lateBounties, queuedSent } = useLogQueue();
  useEffect(() => {
    if (!lateBounties) return;
    setToast({ id: -lateBounties.seq, lines: lateBounties.beats.map(beatLine) });
    void qc.invalidateQueries({ queryKey: ['gym', slug] });
  }, [lateBounties, qc, slug]);
  // After Continue, maybe one ask to turn push on. It opens once the tick moment has finished leaving, never on top of it.
  const signedIn = Boolean(me.data);
  const push = usePush({ sync: signedIn }); // signed out, a held subscription is never saved for nobody
  const [ask, setAsk] = useState<'ready' | 'install-needed' | null>(null);
  const [askFailed, setAskFailed] = useState(false);
  const askNext = useRef<'ready' | 'install-needed' | null>(null);
  const onContinue = useCallback(() => {
    if (tickNow.current) dismissed.current.add(tickNow.current.id);
    // Only after a real "Climb logged!": the server took the log. Not after "Not saved", or a log still waiting to sync.
    const logged = tickView(tickNow.current?.outcome, true).kind === 'synced';
    const askable = push.state === 'ready' || push.state === 'install-needed' ? push.state : null;
    if (logged && signedIn && push.checked && askable && shouldAsk(readAsk(), Date.now())) askNext.current = askable;
    setTick(null);
  }, [signedIn, push.checked, push.state]);
  const onTickGone = useCallback(() => {
    if (tickNow.current) return; // another tick moment came up meanwhile: wait for that one to leave
    if (askNext.current) (setAsk(askNext.current), setAskFailed(false));
    askNext.current = null;
  }, []);
  const { enable } = push;
  const turnOnPush = useCallback(async () => {
    let on = false;
    try {
      on = await enable();
    } catch {
      // Said in the sheet; the climber can try again.
    }
    // Done once it is on, or once the browser has said no for good (Settings has the switch). Anything else keeps the ask.
    if (on || (await pushDenied().catch(() => false))) {
      recordDone();
      setAsk(null);
    } else setAskFailed(true);
  }, [enable]);
  const notNowPush = useCallback(() => {
    recordNotNow(Date.now());
    setAsk(null);
  }, []);
  const startPayoff = useCallback(
    (wallId: string, points: number, prediction: Prediction, line: string | null) => {
      if (gameOn) setPayoff({ ...prediction, id: ++payoffSeq.current, wallId, points, line });
    },
    [gameOn],
  );
  const endPayoff = useCallback(() => {
    setPayoff(null);
    if (pendingTick.current) setTick(pendingTick.current);
    pendingTick.current = null;
  }, []);
  /** A log's POST settled. Synced: take the server's layers first. Queued or failed: there is no news, so the prediction retires at once. */
  const [settled, setSettled] = useState<{ seq: number; wallId: string } | null>(null);
  const settleSeq = useRef(0);
  const { refetch } = live;
  const onSettled = useCallback(
    async (wallId: string, status: string) => {
      if (status === 'synced') await refetch();
      setSettled({ seq: ++settleSeq.current, wallId });
    },
    [refetch],
  );
  const wide = useWide();
  // Bounties are shown for your own tier only: the one place the map still reads it.
  const myTier = me.data?.tier.tier;
  const myBounties = useMemo(() => (myTier ? (gym.data?.bounties ?? []).filter((b) => b.tier === myTier) : []), [gym.data, myTier]);

  // Since-last-visit replay: it borrows the flip wipe.
  const [replayFlips, setReplayFlips] = useState<Map<string, number>>(() => new Map());
  const replayFlip = useCallback((key: string) => setReplayFlips((m) => new Map(m).set(key, (m.get(key) ?? 0) + 1)), []);
  const flips = useMemo(() => {
    if (replayFlips.size === 0) return live.flips;
    const all = new Map(live.flips);
    for (const [k, v] of replayFlips) all.set(k, (all.get(k) ?? 0) + v);
    return all;
  }, [live.flips, replayFlips]);

  // When the sheet closes, focus goes back to the wall it was opened from.
  const lastWall = useRef<string | null>(null);
  useEffect(() => {
    if (selected) {
      lastWall.current = selected;
      return;
    }
    const id = lastWall.current;
    lastWall.current = null;
    if (id) document.querySelector<HTMLElement>(`[data-layer="base"] [data-wall-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }, [selected]);

  const payload = gym.data;
  // Hold a climb's chip: a menu to log Flash, Send or Try, then a bar with Undo (map/hold).
  const layerRef = useRef<HTMLDivElement>(null);
  const [petalSide] = usePetalSide();
  const [mapCapture, setMapCapture] = useState<CaptureRun | null>(null);
  const perSend = payload?.gym.config.atTierPoints ?? 100;
  const userId = me.data?.profileComplete ? me.data.id : null;
  // Sends queued on this phone (no signal) count as sent: the mark stays ticked once the climb sheet that logged one
  // closes, and a hold-menu Flash on that climb is not filed as a flash.
  const sentOrQueued = useMemo(() => {
    const queued = [...queuedSent].filter(([, g]) => g === slug).map(([id]) => id);
    return queued.length === 0 ? sent.data : new Set([...(sent.data ?? []), ...queued]);
  }, [sent.data, queuedSent, slug]);
  // The Territory map (territoryGame.ts): held walls in their holders' colours, and a send answered on the wall itself.
  const [territoryOn, flipTerritory] = useTerritorySwitch();
  const playing = TERRITORY_GAME && mapFirst && gameOn;
  const nameFor = useNameFor();
  const liveLayers = useMemo(() => [...live.layers.values()], [live.layers]);
  const eyes: Eyes = { me: me.data ? { id: me.data.id, ink: me.data.ink } : null, hiddenIds: viewer.hiddenIds, nameFor };
  const game = useTerritoryGame({ on: playing && territoryOn, payload, layers: liveLayers, eyes, me: me.data?.profileComplete ? meOf(me.data) : null });
  const { state: checkIn, closed } = useCheckIn();
  const mapLog = useMapLog({
    gym: slug,
    userId,
    signedIn,
    gameOn,
    perSend,
    step: payload?.gym.config.handicap?.step,
    sentIds: sentOrQueued,
    serverSent: sent.data,
    onSettled: (wallId, status) => void onSettled(wallId, status).then(() => game?.settled(wallId, status)),
    onOutcome: (climb, outcome) => {
      if (playing) return;
      const run = captureRun(climb, outcome, { gameOn, me: userId, perSend });
      if (run) setMapCapture(run);
    },
  });
  const climbOf = (climbId: string, wallId: string): MapLogClimb | null => {
    const c = payload?.climbs.find((k) => k.id === climbId);
    const w = payload?.walls.find((k) => k.id === wallId);
    if (!c || !w) return null;
    return { id: c.id, wallId: w.id, wallName: w.name, grade: /^V\d+$/.test(c.grade) ? c.grade : `V${c.gradeNumeric}`, hold: c.holdColor, hold2: c.holdColor2 };
  };
  const takes = () => canTake(checkIn, 'today', fixAtGym(cachedFix(), gymInfo(slug)), closed);
  const holdMenu = useHoldMenu({
    layerRef,
    side: sideOf(petalSide),
    climbOf,
    canFlash: (id) => mapLog.triesOf(id) === 0,
    canLog: me.data === undefined ? null : userId !== null,
    onPick: (action, climb) => {
      if (action === 'try') return mapLog.logTry(climb);
      const again = Boolean(sentOrQueued?.has(climb.id)) || mapLog.localSent.has(climb.id);
      game?.sent(climb, again ? null : tryOf(mapLog.triesOf(climb.id), action === 'flash'), !again && takes());
      mapLog.logSend(climb, action === 'flash');
    },
    onOpen: mapLog.warm,
    // Signed out or profile unfinished: a send is blocked with the sign-in note on the bar, nothing is logged.
    onBlocked: (climb) => mapLog.logSend(climb, false),
  });
  // At a gym playing Territory by the handicap the wall and its score show what the choice under the finger would do (owner 2026-12-29).
  const dialled = useMemo(() => {
    const climb = holdMenu.hotClimbId ? payload?.climbs.find((c) => c.id === holdMenu.hotClimbId) : null;
    const held = climb ? climbOf(climb.id, climb.wallId) : null;
    if (!game || !held || !payload?.gym.config.handicap) return null;
    const tries = mapLog.triesOf(held.id);
    const again = Boolean(sentOrQueued?.has(held.id)) || mapLog.localSent.has(held.id);
    const of = (onTry: number | null) => game.outcome(held, onTry, !again && takes());
    return { held, tries, of: [of(1), of(tryOf(tries, false)), of(tries + 2)] };
  }, [holdMenu.hotClimbId]);
  const dialMenu = holdMenu.menu && dialled
    ? { ...holdMenu.menu, from: holdMenu.menu.chip ? (holdMenu.menu.chip * 0.92) / 60 : undefined, accent: eyes.me ? myInk(eyes) : holdMenu.menu.accent, clear: true, does: dialled.of.map((o, i) => (!o || !holdMenu.menu!.enabled[i] ? null : i === 2 ? `then +${o.points}` : `+${o.points}`)) }
    : holdMenu.menu;
  useDialPreview(payload, eyes, dialled && game ? {
    wallId: dialled.held.wallId, climbId: dialled.held.id, before: dialled.of[1]?.before,
    after: holdMenu.hover === 0 || holdMenu.hover === 1 ? dialled.of[holdMenu.hover]?.after : null,
  } : null, game?.moment ? { id: game.moment.id, wallId: game.moment.wallId, takes: game.moment.points !== null && game.moment.before?.holder?.userId !== userId && game.moment.after?.holder?.userId === userId } : null, game?.layers);
  const triesNow = (id: string) => Math.max(mapLog.triesOf(id), mapLog.bar?.kind === 'try' && mapLog.bar.climb.id === id ? mapLog.bar.tries : 0);
  const tries = game && userId && payload?.gym.config.handicap ? triesNow : null;
  // The bar as it is now, for after the await: a newer send may own it by then and must not be dismissed.
  const barNow = useRef(mapLog.bar);
  barNow.current = mapLog.bar;
  // Map-first: the log stands in for the dock from when it shows until it has turned back into it. Its height keeps the queue pill above it.
  const [barUp, setBarUp] = useState(false);
  const [barHeight, setBarHeight] = useState(50);
  const openDetails = async () => {
    const climb = mapLog.bar?.climb;
    const outcome = await mapLog.openDetails();
    if (!outcome || sendFailed(outcome) || !climb) return;
    if (barNow.current?.kind === 'send' && barNow.current.climb.id === climb.id) mapLog.dismiss();
    void navigate({ to: '/climb/$id', params: { id: climb.id }, hash: 'rate', state: { from: 'map' } as never });
  };
  // Map-first: the camera's handle, whether it is moving (the HUD fades) and whether it has been moved off home (the recentre button),
  // and the zone a tap closed in on (its row is laid out first). Copied from lab/halftone-map/HalftoneMap.tsx.
  const mapApi = useRef<MapApi>(null);
  const [calm, setCalm] = useState(true);
  const [away, setAway] = useState(false);
  const calmTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // A tapped zone is let go once the camera settles back out at the gym view, after it has been in close (a pinch out).
  const focusLanded = useRef(false);
  const onMoving = useCallback((moving: boolean, isAway: boolean, k?: number) => {
    clearTimeout(calmTimer.current);
    if (k !== undefined && lastOverlay.current) {
      if (k >= climbsFrom(lastOverlay.current.open)) focusLanded.current = true;
      else if (focusLanded.current) {
        focusLanded.current = false;
        setFocusZone(null);
      }
    }
    if (moving) return setCalm(false);
    setAway(isAway);
    calmTimer.current = setTimeout(() => setCalm(true), 300);
  }, []);
  useEffect(() => () => clearTimeout(calmTimer.current), []);
  // A backstop for the HUD: a camera that missed a finger's lift never reports its settle, and the dock and gym pill would
  // stay hidden for good (the glass-all freeze, all-missed-lift.mjs; the camera itself is the map renderer's to fix). A
  // settle always comes within a second of the last touch (a fling glides 0.55 s, a pinch redraws after 0.22 s, then 0.3 s),
  // so with no touch, press, drag or wheel anywhere for 1.5 s the HUD comes back regardless.
  useEffect(() => {
    if (!mapFirst || calm) return;
    let timer = setTimeout(() => setCalm(true), HUD_BACKSTOP_MS);
    const poke = (e: Event) => {
      if (e.type === 'pointermove' && (e as PointerEvent).buttons === 0) return; // a mouse passing over is not a gesture
      clearTimeout(timer);
      timer = setTimeout(() => setCalm(true), HUD_BACKSTOP_MS);
    };
    for (const k of GESTURE_EVENTS) window.addEventListener(k, poke, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      for (const k of GESTURE_EVENTS) window.removeEventListener(k, poke, { capture: true });
    };
  }, [mapFirst, calm]);
  const [focusZone, setFocusZone] = useState<string | null>(null);
  // Map-first, close in: the wall being looked at (map/lookedAt.ts), named by the button at the top, which opens its zone card.
  const [looking, setLooking] = useState<string | null>(null);
  const [zoneAsk, setZoneAsk] = useState<ZoneAsk | null>(null);
  // Another gym lets go of the tapped zone: its id would dim the whole new map.
  useEffect(() => setFocusZone(null), [slug]);
  // The mock-up's recentre button lets go of the tapped zone as it glides home (HalftoneMap.tsx onHome: setFocus(null)).
  const goHome = useCallback(() => {
    setFocusZone(null);
    mapApi.current?.home();
  }, []);
  const lastOverlay = useRef<MapOverlay | null>(null);
  const sentOnMap = useMemo(() => {
    // Signed out, an off query still hands back the last player's list: their marks are not drawn for nobody.
    if (!signedIn) return undefined;
    if (mapLog.localSent.size === 0) return sentOrQueued;
    return sentOrQueued ? new Set([...sentOrQueued, ...mapLog.localSent]) : mapLog.localSent;
  }, [signedIn, sentOrQueued, mapLog.localSent]);
  const dockRows = layerRows(Boolean(me.data), gameOn && !playing, mapLayers, sentOnMap?.size ?? 0);
  // The climber's filter. Stale colours and tags are dropped in memory only; storage changes when they change it.
  const [storedFilter, setFilter] = useClimbFilter(slug);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Map-first has no control to see or clear a filter, so one saved before the switch narrows nothing (storage keeps it).
  const filter = useMemo(() => effectiveFilter(mapFirst ? cleared(storedFilter) : storedFilter, payload?.climbs ?? []), [mapFirst, storedFilter, payload]);
  // Closing the sheet puts focus back on the button that opened it.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !filtersOpen) document.querySelector<HTMLElement>('[data-open-filters]')?.focus({ preventScroll: true });
    wasOpen.current = filtersOpen;
  }, [filtersOpen]);
  const filterOn = activeCount(filter, Boolean(me.data));
  // Taken once per change of the filter or the climbs, not per climb.
  // Signed out, the last player's sends narrow nothing: this one value feeds every place the filter is matched or counted.
  const sentForFilter = signedIn ? sent.data : undefined;
  const shown = useMemo(
    () => (payload ? shownIds(payload.climbs, filter, { signedIn, sent: sentForFilter, now: Date.now() }) : undefined),
    [payload, filter, signedIn, sentForFilter],
  );
  // Climbs are named only once my sent list is known: one sent before does not win a wall.
  const targetOf = (wallId: string): Target | null => (sent.data && sentOnMap ? (game?.target(wallId, sentOnMap) ?? null) : null);
  const targetNow = useRef(targetOf);
  targetNow.current = targetOf;
  /** A count or a name was tapped: glide to that wall (at least as near as its grades need) or that whole structure. */
  const zoomTo = useCallback(
    (kind: 'wall' | 'structure', key: string, lost?: { ways: readonly { id: string }[] }) => {
      const o = lastOverlay.current;
      if (!o || !payload) return;
      const walls = payload.walls.filter((w) => (kind === 'wall' ? w.id === key : structureOf(slug, plasticName(w.name)).name === key));
      if (walls.length === 0) return;
      let atLeast = 0;
      let turn: { angle: number } | undefined;
      if (kind === 'wall') {
        // A lost wall turns to show every climb its panel names (three at most) for winning it back.
        const named = new Set(lost?.ways.slice(0, SHOWN).map((w) => w.id));
        const [byWall, include] = [climbsByWall(payload.climbs), (c: GymClimb) => !shown || shown.has(c.id)];
        let turned = turnToSee(payload.walls, byWall, key, o.angle, include, named.size > 0 ? named : undefined);
        // A wall I could take turns further only when none of the climbs that would do it is in sight; where it takes more than one, all of them.
        const win = lost ? null : targetNow.current(key);
        const ids = win?.ways.map((w) => w.climbId) ?? [];
        const sees = (id: string) => canSee(payload.walls, byWall, key, turned.angle, include, id);
        if (win && !(win.sends === 1 ? ids.some(sees) : ids.every(sees)))
          for (const must of win.sends === 1 ? ids.map((id) => [id]) : [ids]) {
            const t = turnToSee(payload.walls, byWall, key, turned.angle, include, new Set(must));
            if (t.seen === 0) continue;
            turned = t;
            break;
          }
        const { angle, runs } = turned;
        if (angle !== o.angle) turn = { angle };
        atLeast = Math.max(GRADES_AT, zoomFor(runs, angle) ?? GRADES_AT);
        // A long wall opens whole, its first and last climbs on the screen, with smaller marks if it must.
        atLeast = Math.max(CLIMBS_K, Math.min(atLeast, zoomToFit(runs, angle, o.size[0] - 28)));
        focusLanded.current = false;
        setFocusZone(key);
      } else setFocusZone(null);
      mapApi.current?.toWalls(walls, [14, 92, o.size[0] - 14, o.size[1] - (lost && !wide ? LOST_ROOM : 124)], atLeast, turn);
    },
    [payload, slug, shown, wide],
  );
  // Map-first: a tap on a wall does what the mock-up's does (HalftoneMap.tsx onTap, `goZone`): close in on that wall.
  // A tap on the bare floor lets go of the tapped zone, and its neighbours' climbs come back.
  const tapWall = useCallback(
    (id: string | null) => {
      if (id) zoomTo('wall', id);
      else setFocusZone(null);
    },
    [zoomTo],
  );
  // Esc lets go of it too, once no sheet, zone card or menu is up (that Esc closes those first).
  useEffect(() => {
    if (!focusZone) return;
    const onKey = (e: KeyboardEvent) =>
      e.key === 'Escape' && !document.querySelector('[data-sheet], [data-zone-card], [data-menu-scrim]') && setFocusZone(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusZone]);
  // The same narrowing for the lists: the wall sheet and the walls list read these, so they agree with the chips.
  const shownClimbs = useMemo(() => (payload && shown ? payload.climbs.filter((c) => shown.has(c.id)) : payload?.climbs), [payload, shown]);
  // Done/total counts ignore the Unsent choice (it only decides what is listed), so they never read as nothing topped.
  const progressClimbs = useMemo(() => {
    const ids = payload ? progressIds(payload.climbs, filter, { signedIn, sent: sentForFilter, now: Date.now() }) : undefined;
    return payload && ids ? payload.climbs.filter((c) => ids.has(c.id)) : payload?.climbs;
  }, [payload, filter, signedIn, sentForFilter]);
  // Clearing drops the narrowing choices and keeps how the climber likes rows ordered.
  const clearFilter = useCallback(() => setFilter(cleared(filter)), [setFilter, filter]);
  // One territory for the whole gym; older servers sent one per tier, and the first stands in.
  const territory = live.territory?.territory[0] ?? null;
  const layers = liveLayers;
  layersNow.current = layers;
  // Territory (map/territoryView.ts): who holds which wall, in their inks. `onlyOf`: the one climber whose walls are shown.
  const [onlyOf, setOnlyOf] = useState<string | null>(null);
  const wallIds = useMemo(() => (mapFirst && mapLayers.layer === 'territory' && payload ? new Set(payload.walls.map((w) => w.id)) : null), [mapFirst, mapLayers.layer, payload]);
  const [atWall, setAtWall] = useState<string | null>(null);
  const lostIt = useLostIt(slug, game && me.data && asked?.gym === slug ? payload?.walls.find((w) => w.id === asked.wall) : undefined, asked?.n ?? 0);
  const lostWall = lostIt && asked?.gym === slug && payload && game ? lostOn(payload, game.layers.find((l) => l.unit === asked.wall), eyes, targetOf(asked.wall)) : null;
  const lostShown = useRef(0);
  // It never comes up behind a sheet, where it could not be seen and would take a Back of its own; one opened over it leaves it be.
  const sheetOpen = useRouterState({ select: (s) => sheetOf(s.location.pathname) !== null });
  const lostHere = lostWall !== null && atWall === lostWall.wallId && (!sheetOpen || lostShown.current === asked?.n);
  // It makes room for the dial, a send playing and the log's own bar.
  const lost = lostHere && !dialled && !game?.moment && !mapLog.bar && !barUp ? lostWall : null;
  const closeLost = useCallback(() => setAsked(null), []);
  useBackLayers(lostHere ? 1 : 0, closeLost);
  useEffect(() => {
    if (!asked) return;
    if (lostHere) lostShown.current = asked.n;
    else if (lostIt === false || !territoryOn || asked.gym !== slug || lostShown.current === asked.n) setAsked(null);
  }, [asked, lostHere, lostIt, territoryOn, slug]);
  // The wall I took last, until I look at another one or send again.
  const [won, setWon] = useState<string | null>(null);
  useEffect(() => setWon(null), [atWall]);
  // The score is the held climb's wall while the dial is open, else the wall just taken, else the one being looked at, else my closest fight.
  const scoreWall = dialled?.held.wallId ?? won ?? atWall ?? game?.next ?? null;
  // Under it, the climb that wins me that wall: the easiest one in sight, or all of them where it takes more than one (owner
  // 2026-12-29: "guiding the user", not points). The choice under the finger, or the send playing, may already take it.
  const guideWall = game?.moment?.wallId ?? scoreWall;
  const target = useMemo(() => (guideWall ? targetOf(guideWall) : null), [guideWall, game?.target, sentOnMap, sent.data]);
  const [flagged, setFlagged] = useState<string | null>(null);
  const guide = ((): Guide | null => {
    const after = game?.moment ? game.moment.after : dialled && holdMenu.hover !== null && holdMenu.hover < 2 ? dialled.of[holdMenu.hover]?.after : undefined;
    const now = game?.moment ? game.moment.before : game?.layers.find((l) => l.unit === guideWall);
    if (!payload?.gym.config.handicap || !now?.holder || now.holder.userId === userId) return null;
    if (after?.holder?.userId === userId) return 'takes';
    if (!target) return null;
    const ways = target.sends > 1 ? target.ways : [target.ways.find((w) => w.climbId === flagged) ?? target.ways[0]!];
    return ways.flatMap((w) => payload.climbs.filter((c) => c.id === w.climbId).map((c) => ({ id: c.id, grade: gradeText(c.grade, c.gradeNumeric), hex: c.holdColor })));
  })();
  const flags = useMemo(() => {
    if (!eyes.me) return null;
    const [ink, hidden] = [myInk(eyes), Boolean(game?.moment)];
    if (lostWall) return { ids: lostWall.ways.slice(0, SHOWN).map((w) => w.id), all: true, ink, hidden };
    return target && { ids: target.ways.map((w) => w.climbId), all: target.sends > 1, ink, hidden };
  }, [me.data, game?.moment, lostWall?.ways.map((w) => w.id).join(), target]);
  const held = wallIds && shares(layers, wallIds, eyes);
  // Someone picked who has since lost their last wall is no longer picked.
  const onlyShown = held?.people.some((p) => p.id === onlyOf) ? onlyOf : null;
  // Kept between renders: new tops redraw every wall.
  const topInks = useMemo(
    () => (wallIds ? heldInks(layers, wallIds, { me: me.data ? { id: me.data.id, ink: me.data.ink } : null, hiddenIds: viewer.hiddenIds, nameFor: (_, shown) => shown }, onlyShown) : undefined),
    [wallIds, layers, me.data, viewer.hiddenIds, onlyShown],
  );
  const capture = useMemo((): CaptureContext | undefined => {
    if (!payload) return undefined;
    const names = new Map(payload.walls.map((w) => [w.id, w.name]));
    return {
      perSend: payload.gym.config.atTierPoints,
      // The short name the map header uses ("Silver Street"), not the payload's full one.
      gymName: info.name,
      wallNames: (id) => names.get(id) ?? id,
      inkHex: (userId: string, ink: InkId | null) => readableInk(climberHex(userId, ink, viewer)),
    };
  }, [payload, viewer, info.name]);
  const crewMap = live.territory?.crewMap;
  const derived = useMemo(() => {
    if (!payload) return null;
    return { bands: payload.gym.config.tierBands, byWall: climbsByWall(payload.climbs) };
  }, [payload]);
  const progressByWall = useMemo(() => (progressClimbs && payload && progressClimbs !== payload.climbs ? climbsByWall(progressClimbs) : derived?.byWall), [progressClimbs, payload, derived]);
  const shownByWall = useMemo(() => (shownClimbs && shown ? climbsByWall(shownClimbs) : derived?.byWall), [shownClimbs, shown, derived]);
  // Either query failing means what is on screen may be out of date. The saved map is as old as the older of the two.
  const missing = gym.error instanceof GymNotFoundError;
  const offline = (gym.isError && !missing) || (gameOn && live.failed);
  // Map-first's Offline pill: only a dropped connection (not a server error), and only over a map already drawn.
  const online = useOnline();
  const netDown = Boolean(payload) && (networkDown(online, gym.isError ? gym.error : null) || (gameOn && live.unreachable));
  // Losing the connection puts the sheet up: the offline notice and its retry live there.
  useEffect(() => {
    // Map-first has no offline notice yet: the old gym sheet must not open on it (it also takes the controls away).
    if (offline && !mapFirst) setZonesOpen(true);
  }, [offline]);
  const retry = useCallback(() => void Promise.all([gym.refetch(), refetch()]), [gym.refetch, refetch]);
  const since = live.lastUpdate > 0 && gym.dataUpdatedAt > 0 ? Math.min(gym.dataUpdatedAt, live.lastUpdate) : gym.dataUpdatedAt || live.lastUpdate || null;
  const ready = Boolean(payload && derived && payload.walls.length > 0);

  // The load-in: the first time the walls are drawn on this page load, they rise onto the floor, then
  // the ink prints and the sheet follows. The CSS holds the walls hidden until this starts.
  const reduced = useReducedMotion() ?? false;
  const mapRef = useRef<HTMLDivElement>(null);
  // Map-first, rule 3 (design/depth.ts): while a menu or sheet is up, the map behind it is dimmed and pushed back.
  const regionRef = useRef<HTMLDivElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  useBackdropDepth(regionRef, dimRef, reduced);
  const [intro, setIntro] = useState<'wait' | 'done'>(() => (loadInPlayed() ? 'done' : 'wait'));
  const reveal = useCallback(() => setIntro('done'), []);
  // `reveal` flips `intro` while the ink is still fading in: the effect must not list it, or its cleanup
  // would jump the fade to the end. It runs again only for a real change (ready, a replaced payload, motion).
  const introRef = useRef(intro);
  introRef.current = intro;
  useEffect(() => {
    if (introRef.current === 'done' || !ready) return;
    const root = mapRef.current;
    let frame = 0;
    let stop = () => {};
    let tries = 0;
    const start = () => {
      if (root && wallsDrawn(root)) stop = playLoadIn(root, reduced, reveal, mapFirst);
      else if (++tries < 120) frame = requestAnimationFrame(start);
      else reveal();
    };
    start();
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, [ready, payload, reduced, reveal, mapFirst]);
  // Map-first `?wall=<id>`: glide to that wall once, after the load-in. The map hands over its overlay (and with it the
  // camera's frame) during its render, into a ref, so it is looked for each frame until it is there (2 s at most).
  useEffect(() => {
    if (!glideWall) return;
    if (glideWall.gym !== slug) return setGlideWall(null);
    if (intro !== 'done') return;
    let frame = 0;
    let tries = 0;
    // Whether I lost this wall, and which climbs win it back, decide how it is framed: worth a short wait.
    const asking = game !== null && asked?.wall === glideWall.wall && (lostIt === undefined || (lostIt && (lostWall === null || !sent.data)));
    const go = () => {
      if (asking && tries < 40) {
        tries++;
        frame = requestAnimationFrame(go);
      } else if (lastOverlay.current && mapApi.current) {
        zoomTo('wall', glideWall.wall, lostWall?.wallId === glideWall.wall ? lostWall : undefined);
        setGlideWall(null);
      } else if (++tries < 120) frame = requestAnimationFrame(go);
      else setGlideWall(null);
    };
    go();
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the climbs that win it are read as they are when it glides
  }, [glideWall, slug, intro, zoomTo, asked?.wall, lostIt, game === null, lostWall === null, !sent.data]);

  const firstDay = useMemo(() => {
    const t = territory;
    const now = Date.now();
    const zone = live.territory?.timeZone;
    if (!t || !payload || !everythingOpen(t) || dayOfMonth(now, zone) !== 1) return undefined;
    return { month: monthName(t.gym.endsAt, zone), fresh: newThisWeek(payload.walls, payload.climbs, now) };
  }, [territory, payload, live.territory?.timeZone]);

  let body: React.ReactNode;
  if (gym.isPending)
    body = (
      <div className="relative h-full overflow-hidden">
        {bundled && <FloorOnly floor={bundled} />}
        <StatePanel name={bundled?.name ?? info.name} busy>
          <OfflineSlot>
            <StillLoading />
          </OfflineSlot>
        </StatePanel>
      </div>
    );
  else if (missing)
    body = (
      <div className="relative h-full overflow-hidden">
        <StatePanel name={info.name}>
          <p data-gym-missing className="mt-1 max-w-[34ch] text-[15px] leading-[1.4]">We don’t have this gym’s walls yet.</p>
        </StatePanel>
      </div>
    );
  else if (!payload || !derived)
    body = (
      <div className="relative h-full overflow-hidden">
        {bundled && <FloorOnly floor={bundled} />}
        <StatePanel name={bundled?.name ?? info.name}>
          <OfflineSlot>
            <OfflineNotice since={null} onRetry={retry} />
          </OfflineSlot>
        </StatePanel>
      </div>
    );
  else if (payload.walls.length === 0) {
    const floor = floorFromLines(payload.gym.name, payload.gym.floorLines, openingAngle(payload.gym.slug));
    body = (
      <div className="relative h-full overflow-hidden">
        {floor && <FloorOnly floor={floor} />}
        <StatePanel name={payload.gym.name}>
          <p className="mt-1 max-w-[34ch] text-[15px] leading-[1.4]">Walls appear here after the next sync from the gym’s set data.</p>
        </StatePanel>
      </div>
    );
  } else {
    const wall = selected ? payload.walls.find((w) => w.id === selected) : undefined;
    // On a phone the open wall's sheet covers the lower map: its controls step aside so the strip above the sheet
    // holds the lifted wall and its climb tile. The sections sheet does the same. The sheet's close brings them back.
    const hudAway = (Boolean(wall) || zonesOpen) && !wide;
    const wallLayer = wall ? layers.find((l) => l.unit === wall.id) : undefined;
    const wallAreaData = wall?.regionId ? territory?.areas.find((a) => a.regionId === wall.regionId) : undefined;
    const wallArea = wallAreaData
      ? { name: areaName(wallAreaData.name), line: view === 'crew' ? countsTowardLine(wallAreaData.name) : '' }
      : undefined;
    body = (
      <div ref={mapRef} data-loadin={intro === 'wait' ? 'pending' : undefined} className="relative h-full overflow-hidden">
        {/* On phones the sheet is modal: the map and its controls behind it are inert. */}
        {/* On the Log screen a wide screen's map stops at the list's side panel. */}
        <div ref={mapFirst ? regionRef : undefined} data-map-region className={`absolute inset-0 ${mapFirst ? 'will-change-transform ' : ''}${logging ? 'lg:right-[440px]' : ''}`} inert={Boolean(wall) && !wide && !logging}>
        <GymMap
          key={payload.gym.slug}
          payload={payload}
          layers={gameOn ? layers : NO_LAYERS}
          flips={gameOn ? flips : NO_FLIPS}
          selectedWallId={selected}
          onSelectWall={mapFirst ? tapWall : setSelected}
          onSelectClimb={mapFirst ? climbTap : selectClimb}
          payoff={payoff}
          onPayoffDone={endPayoff}
          settled={settled}
          viewer={viewer}
          pickedClimbId={picked}
          territory={gameOn ? (territory ?? undefined) : undefined}
          sides={sides}
          selectedAreaId={area}
          onSelectArea={logging ? (id) => id && setLogZone(id) : setArea}
          stale={offline}
          sheetUp={zonesOpen && !wall}
          bounties={gameOn && view === 'individual' ? myBounties : undefined}
          view={view}
          crewMap={gameOn ? live.territory?.crewMap : undefined}
          hudBottom={hudAway ? 0 : hudBottom}
          sentIds={sentOnMap}
          hold={holdMenu.hold}
          hotClimbId={holdMenu.hotClimbId}
          overlay={
            mapFirst
              ? (o) => {
                  lastOverlay.current = o;
                  return <><MapFirstLayer payload={payload} overlay={o} rows={view === 'individual'} focus={focusZone} selected={selected} hot={holdMenu.hotClimbId} sent={sentOnMap} flashed={sent.flashed} shown={shown} off={Boolean(tick || payoff)} onLook={(id) => { setLooking(id); setAtWall(id); }} layer={mapLayers.layer} popularity={mapLayers.popularity} friends={mapLayers.friends} projects={mapLayers.projects} flags={flags} onFlag={setFlagged} keepOff={lost ? null : game && scoreBox(o, game.layers, eyes, scoreWall, guide !== null)} tries={tries} />{game && <TerritoryLayer payload={payload} layers={game.layers} overlay={o} eyes={eyes} at={lost ? null : scoreWall} dialing={dialled !== null} guide={guide} moment={game.moment} won={won} onDone={(id, took) => { setWon(took); game.done(id); }} />}</>;
                }
              : undefined
          }
          rowMarks={mapFirst}
          bare={mapFirst}
          paint={mapFirst ? MAP_FIRST_PAINT : undefined}
          fill={mapFirst}
          crop={mapFirst ? MAP_FIRST_CROP : undefined}
          quiet={mapFirst}
          zoneTops={mapFirst}
          topInks={topInks}
          looks={game?.looks}
          api={mapApi}
          onMoving={mapFirst ? onMoving : undefined}
          onZoom={mapFirst ? zoomTo : undefined}
          focusWallId={mapFirst ? focusZone : null}
          shown={shown}
          chipsOff={Boolean(tick || payoff)}
          flatWalls={!gameOn}
          zoneLines={!gameOn}
          onZone={logging ? (id) => { if (selected) close(); setLogZone(id); } : undefined}
          freeArea={logging ? logFree : undefined}
          coverFrac={logging ? LOG_SHEET_FRAC : undefined}
          openZone={logging ? logZone : null}
          keyExtra={gameOn && view === 'individual' ? <IndividualKey layers={layers} viewer={viewer} bare /> : undefined}
          tools={
            !mapFirst && !wall && !zonesOpen && !logging ? (
              <>
                {(!gameOn || live.territory || offline) && <FilterButton count={filterOn} onClick={() => setFiltersOpen(true)} />}
                {(!gameOn || live.territory || offline) && <ToolButton icon="sections" label="Walls" data-open-zones onClick={() => setZonesOpen(true)} />}
              </>
            ) : undefined
          }
        />
        {gameOn && !mapFirst && (
        <div
          ref={hudRef}
          data-map-hud
          data-glass-layer
          aria-hidden={hudAway || undefined}
          className={`pointer-events-none absolute inset-x-0 top-0 px-3 pt-3 transition-opacity duration-150 lg:px-8 lg:pt-4 ${hudAway ? 'invisible opacity-0' : ''}`}
        >
          {/* Two rows at most: the view switch and its one-line status, then the crews. */}
          <div className="flex flex-col gap-2 lg:max-w-[680px]">
            <div className="flex items-center gap-3">
              {!PARKED.crews && (
                <div className="pointer-events-auto shrink-0">
                  <ViewSwitch view={view} onChange={setView} />
                </div>
              )}
              {view === 'crew' && <MapHeader text={crewMap ? crewHeader(crewMap, viewer.sideId, sides ?? {}) : 'Crew Map loading'} />}
              {view === 'individual' && viewer.userId && <MapHeader text={individualHeader(layers, viewer.userId)} />}
            </div>
            {view === 'individual' && live.lastUpdate > 0 && (
              <CrownLine line={crownLine(layers, viewer.userId, payload.gym.config.atTierPoints)} onOpen={() => setZonesOpen(true)} />
            )}
            {view === 'crew' && crewMap && (
              <div className="pointer-events-auto max-w-full self-start">
                <CrewLegend map={crewMap} viewerSide={viewer.sideId} sides={sides ?? {}} />
              </div>
            )}
          </div>
        </div>
        )}
        </div>
        {/* A focused climb: a tap anywhere on the map above the sheet lets go of it (the map itself is inert under a phone's sheet). */}
        {wall && picked && !wide && <button type="button" data-focus-off aria-label="Let go of the climb" onClick={() => setPicked(null)} className="absolute inset-0 cursor-default" />}
        {/* The petal menu floats over an open sheet (z-45: above sheets' 40, under glass menus' 50), its veil dimming
            the sheet too. Map-first, the log is over a sheet as well (z-42), so Undo can be reached; the old design's bar
            stays at the sheets' level. Both layers cover the same box. */}
        <div ref={layerRef} data-hold-layer className="pointer-events-none absolute inset-0 z-[45]">
          <PetalMenu menu={dialMenu} hover={holdMenu.hover} />
        </div>
        <div data-log-layer className={`pointer-events-none absolute inset-0 ${mapFirst ? 'z-[42]' : 'z-40'}`}>
          {!mapFirst ? (
            <LogBar bar={mapLog.bar} onUndo={mapLog.undo} onDetails={() => void openDetails()} />
          ) : (
            (barUp || mapLog.bar) && (
              <LogDock
                bar={mapLog.bar}
                calm={calm && !selected && !zonesOpen && !logging}
                rows={dockRows}
                layer={mapLayers.layer}
                onUndo={() => { if (mapLog.bar?.kind === 'send') game?.undone(); mapLog.undo(); }}
                onDetails={() => void openDetails()}
                onDismiss={mapLog.dismiss}
                onUp={setBarUp}
                onSize={setBarHeight}
              />
            )
          )}
        </div>
        {mapCapture && me.data && <MapCapture run={mapCapture} payload={payload} gymName={info.name} me={me.data.id} onDone={() => setMapCapture(null)} />}
        {logging && (
          <div className="pointer-events-none absolute inset-0 z-[5] [&>*]:pointer-events-auto">
            <Suspense fallback={null}>
              <LogList
                gymName={info.name}
                walls={payload.walls}
                pads={payload.gym.pads}
                byWall={shownByWall ?? derived.byWall}
                sent={sentForFilter}
                zoneId={logZone}
                wallId={selected}
                picked={picked}
                filter={filter}
                filterCount={filterOn}
                signedIn={signedIn}
                onFilter={setFilter}
                onFilters={() => setFiltersOpen(true)}
                onClear={() => {
                  close();
                  setLogZone(null);
                }}
                onRow={(c) => void navigate({ to: '/climb/$id', params: { id: c.id }, state: { from: 'map' } as never })}
                stakes={gameOn && viewer.userId ? wallStakes(payload.walls, layers, viewer.userId, payload.gym.config.atTierPoints, viewer.hiddenIds) : undefined}
                race={gameOn && viewer.userId && wall && wall.setStatus !== 'stripped' && wall.setStatus !== 'fresh' ? raceSentence(wallLayer && hideNames(wallLayer, viewer.hiddenIds), viewer, payload.gym.config.atTierPoints, wall.name).text : null}
              />
            </Suspense>
          </div>
        )}
        {gameOn && !mapFirst && (
          <Suspense fallback={null}>
            <SinceLastVisit onFlip={replayFlip} onQuiet={setReplayQuietFor} />
          </Suspense>
        )}
        <AnimatePresence>
          {!wall && zonesOpen && (!gameOn || live.territory || offline) && (
            <GymSheet
              onClose={() => setZonesOpen(false)}
              key="gym-sheet"
              gymName={payload.gym.name}
              territory={gameOn ? territory : null}
              sides={sides ?? {}}
              timeZone={live.territory?.timeZone}
              viewer={viewer}
              walls={payload.walls}
              bounties={gameOn ? myBounties : []}
              climbs={payload.climbs}
              shownClimbs={shownClimbs}
              progressClimbs={progressClimbs}
              sent={sentForFilter}
              signedIn={signedIn}
              onGymPage={signedIn && !offline ? () => void navigate({ to: '/gym/$slug', params: { slug: payload.gym.slug } }) : undefined}
              spray={signedIn && !offline ? <SprayWallLinks slug={payload.gym.slug} gymName={payload.gym.name} onOpen={(wallId) => void navigate({ to: '/spray/$wallId', params: { wallId } })} /> : undefined}
              onClearFilter={clearFilter}
              filtered={filterOn > 0}
              layerFor={(w) => layers.find((l) => l.unit === w.id)}
              perSend={payload.gym.config.atTierPoints}
              areaId={area}
              onArea={setArea}
              onWall={setSelected}
              offline={offline ? { since, onRetry: retry } : undefined}
              firstDay={gameOn ? firstDay : undefined}
              hold={intro === 'wait'}
              view={view}
              crewMap={gameOn ? live.territory?.crewMap : undefined}
              game={gameOn}
            />
          )}
          {wall && !logging && (
            // Keyed on the Suspense: AnimatePresence tracks its direct child for the sheet's exit.
            <Suspense key="sheet" fallback={null}>
              <WallSheet
                notice={offline ? <OfflineNotice short since={since} onRetry={retry} /> : undefined}
                wall={wall}
                timeZone={live.territory?.timeZone}
                climbs={shownByWall?.get(wall.id) ?? []}
                allClimbs={derived.byWall.get(wall.id) ?? []}
                progressClimbs={progressByWall?.get(wall.id) ?? []}
                allCount={(derived.byWall.get(wall.id) ?? []).filter((c) => !c.isFeature).length}
                filtered={filterOn > 0}
                order={filter.order}
                onClearFilter={clearFilter}
                layer={wallLayer}
                area={wallArea}
                sideName={(id) => sides?.[id]?.name ?? ''}
                bounties={myBounties.filter((b) => b.wallId === wall.id)}
                bands={derived.bands}
                perSend={payload.gym.config.atTierPoints}
                viewer={viewer}
                view={view}
                picked={picked}
                onPick={setPicked}
                onClose={close}
                onPayoff={startPayoff}
                onSettled={onSettled}
                onLogged={onLogged}
                onTickOutcome={onTickOutcome}
              />
            </Suspense>
          )}
        </AnimatePresence>
        {!gameOn && tagRun && me.data && <TagOnly key={tagRun.id} run={tagRun} userId={me.data.id} onDone={() => setTagRun(null)} />}
        <AnimatePresence onExitComplete={onTickGone}>{tick && <TickMoment key={tick.id} run={tick} onContinue={onContinue} capture={capture} />}</AnimatePresence>
        {filtersOpen && <FilterSheet filter={filter} base={storedFilter} climbs={payload.climbs} signedIn={signedIn} sent={sentForFilter} onChange={setFilter} onClose={() => setFiltersOpen(false)} />}
        {ask && <PushAskSheet state={ask} busy={push.busy} failed={askFailed} onTurnOn={() => void turnOnPush()} onNotNow={notNowPush} />}
        {toast && (
          <div role="status" data-bounty-toast className="pointer-events-none absolute inset-x-0 bottom-20 z-40 flex flex-col items-center gap-1 px-4">
            {toast.lines.map((l) => (
              <p key={l} className="rounded-full border border-hair-strong bg-tile px-4 py-2 text-[15px] font-semibold text-yours tabular-nums">
                {l}
              </p>
            ))}
          </div>
        )}
      </div>
    );
  }

  const lookingAt = looking ? payload?.walls.find((w) => w.id === looking) : undefined;
  const place = lookingAt && payload && { id: lookingAt.id, name: lookingAt.name, detail: zoneDetail(payload.climbs.filter((c) => c.wallId === lookingAt.id && graded(c)).length, lookingAt.setStatus === 'stripped', lookingAt.beingSet), score: wallIds ? wallScore(layers.find((l) => l.unitKind === 'wall' && l.unit === lookingAt.id), eyes) : [] };

  if (mapFirst)
    return (
      <div data-map-root className="flex min-h-0 flex-1 flex-col">
        {/* No app bar, no tab bar, no paper grain: the map is the screen, with two controls over it (map/MapFirstHud.tsx). */}
        <div className="relative min-h-0 flex-1">
          {body}
          {/* Dims the map while a menu or sheet is up (useBackdropDepth); under the controls, above the map. */}
          <div ref={dimRef} data-depth-dim aria-hidden="true" className="pointer-events-none absolute inset-0 z-[25] bg-black opacity-0 will-change-[opacity]" />
          {held && live.lastUpdate > 0 && !selected && !zonesOpen && !logging && <TerritoryBar shares={held} show={calm && !away} picked={onlyShown} onPick={setOnlyOf} />}
          {!selected && !zonesOpen && !logging && (
            <MapFirstHud
              calm={calm}
              away={away}
              barUp={barUp || mapLog.bar !== null}
              barOn={mapLog.bar !== null}
              barHeight={barHeight}
              onHome={goHome}
              onTurn={(dir) => mapApi.current?.turn(dir)}
              rows={dockRows}
              layer={mapLayers.layer}
              onLayer={(l) => { setOnlyOf(null); mapLayers.setLayer(l); }}
              onMenu={mapLayers.menuOpened}
              territory={playing ? { on: territoryOn, flip: flipTerritory } : undefined}
              place={place && { ...place, onOpen: (anchor) => setZoneAsk({ wallId: place.id, anchor }) }}
              offline={netDown}
              panelUp={lost !== null}
            />
          )}
          <AnimatePresence>{lost && <LostWall key={lost.wallId} lost={lost} onClose={closeLost} onClimb={(id) => climbTap(lost.wallId, id)} />}</AnimatePresence>
          {/* Every destination opens here as a glass sheet over the map, picked by the address (mapfirst/README.md). */}
          <SheetHost onWall={tapWall} ask={zoneAsk} sentHere={mapLog.localSent} />
        </div>
      </div>
    );

  return (
    <div data-map-root className="flex min-h-0 flex-1 flex-col">
      <Frame
        floating
        title={<GymPicker />}
        caption={gameOn ? <CheckInStatus compact /> : undefined}
        action={
          <>
            <TodayCapsule />
            {/* The bell shows once setup is finished (inbox/InboxBell.tsx), so its glass does too. */}
            {canLog && (
              <Glass as="span" mobileOnly className="vekt-cap-round">
                <InboxBell />
              </Glass>
            )}
          </>
        }
      >
        {body}
      </Frame>
      {/* Paper grain over the whole MAP screen, multiplied in. The plain map has none (owner 2026-12-12). */}
      {gameOn && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10"
          style={{ backgroundImage: 'url(/print/paper-grain.png)', backgroundSize: '256px', mixBlendMode: 'multiply', opacity: 0.4 }}
        />
      )}
    </div>
  );
}
