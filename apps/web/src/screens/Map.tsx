import type { GymPayload, GymSlug } from '@vekt/shared';
import { TIERS } from '@vekt/shared/tiers';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { AnimatePresence, useReducedMotion } from 'motion/react';
import { useRouter, useRouterState } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCrew } from '../crew/useCrew';
import { Frame } from '../design/Frame';
import { GymPicker } from '../gym/GymPicker';
import { useGym } from '../gym/GymContext';
import { InboxBell } from '../inbox/InboxBell';
import { readAsk, recordDone, recordNotNow, shouldAsk } from '../push/askPolicy';
import { PushAskSheet } from '../push/PushAskSheet';
import { usePush } from '../push/usePush';
import type { PayoffRun } from '../log/Payoff';
import { TickMoment, type TickRun } from '../log/TickMoment';
import { useLogQueue, type LogOutcome } from '../log/useLogQueue';
import { showsTakeLine, tickView } from '../log/tickView';
import { beatLine } from '../map/bountyCopy';
import type { Prediction } from '../map/logReaction';
import { useGymLive } from '../live/useGymLive';
import { GymMap } from '../map/GymMap';
import { GymSheet } from '../map/GymSheet';
import { areaName } from '../map/areaName';
import { logFromSearch, wallFromSearch, withoutLogParam, withoutWallParam } from '../map/wallParam';
import { pendingWall } from '../map/pendingMarks';
import { bandPhrase, countsTowardLine, dayOfMonth, everythingOpen, monthName, newThisWeek } from '../map/territoryCopy';
import { loadInPlayed, playLoadIn, wallsDrawn } from '../map/loadIn';
import { openingAngle } from '../map/camera';
import { FloorOnly, StatePanel, StillLoading, bundledFloorFor, floorFromLines } from '../map/MapStates';
import { OfflineNotice, OfflineSlot } from '../map/OfflineNotice';
import { bandLabel, climbsByWall, shownGym, tierOf, type TierName } from '../map/model';
import { CrewLegend, MapHeader } from '../map/CrewMapKey';
import { crewHeader, individualHeader } from '../map/crewMapView';
import { IndividualKey } from '../map/IndividualKey';
import { ToolButton } from '../map/ToolButton';
import { readBracketsOpen, readMapView, writeBracketsOpen, writeMapView } from '../map/mapViewStorage';
import type { MapView } from '../map/print';
import { TierSelector } from '../map/TierSelector';
import { ViewSwitch } from '../map/ViewSwitch';
import { CheckInStatus } from '../log/CheckInStatus';
import { useWide, WallSheet } from '../map/WallSheet';
import { SinceLastVisit } from '../replay/SinceLastVisit';
import { mapSides, useMyReports } from '../safety/useNameFor';
import { useMe } from '../session';
import { useSent } from '../sent/useSent';

/** The gym is not in the database (404): not a connection problem, so no retry and no offline notice. */
export class GymNotFoundError extends Error {}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (res.status === 404) throw new GymNotFoundError(`${url} → 404`);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

// Responses are validated against the shared zod schemas. The schemas load as their own
// chunk, in parallel with the request, so zod stays out of the main bundle.
const schemas = () => import('@vekt/shared');

export async function fetchGym(slug: GymSlug): Promise<GymPayload> {
  const [body, api] = await Promise.all([getJson(`/api/gyms/${slug}`), schemas()]);
  return shownGym(slug, api.GymPayloadSchema.parse(body));
}

export const noRetryIfMissing = (failures: number, error: Error) => !(error instanceof GymNotFoundError) && failures < 1;

export function MapScreen() {
  const { slug, info } = useGym();
  const search = useSearch({ from: '/' });
  const navigate = useNavigate();
  // The URL wins; without one the remembered choice holds, and Individual leads until Crew is picked.
  const view: MapView = search.view ?? readMapView();
  const setView = useCallback(
    (next: MapView) => {
      writeMapView(next);
      void navigate({ to: '/', search: { view: next }, replace: true });
    },
    [navigate],
  );
  const qc = useQueryClient();
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug), retry: noRetryIfMissing });
  const live = useGymLive(slug);
  const bundled = bundledFloorFor(slug);
  const me = useMe();
  const crew = useCrew(Boolean(me.data?.crewId));
  const reported = useMyReports(Boolean(me.data));
  const sent = useSent(slug, Boolean(me.data));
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
  const [tier, setTier] = useState<TierName>('BASE'); // until sign-in places the player
  // How low the map's controls reach, so a tapped wall is framed below them, never under them.
  // A callback ref: the controls mount after the map's first data, not with the screen.
  const [hudBottom, setHudBottom] = useState(0);
  const hudRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(() => setHudBottom(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Open on the player's own tier once we know it; after that the pills are theirs to change.
  const placed = useRef(false);
  const myTier = me.data?.tier.tier;
  useEffect(() => {
    if (placed.current || !myTier) return;
    placed.current = true;
    setTier(myTier);
  }, [myTier]);
  const [selected, setSelected] = useState<string | null>(null);
  // A push about one wall opens the map at `?wall=<id>`: open that wall's sheet once, then take the param off the URL.
  // A since-last-visit replay goes first: the sheet waits until it has ended, so the replay never plays over it.
  const router = useRouter();
  const wallParam = useRouterState({ select: (s) => wallFromSearch(s.location.search) });
  // Held with its gym: a switch of gym before it opens drops it, so it never opens on another gym's map.
  const [heldWall, setHeldWall] = useState<{ gym: GymSlug; wall: string } | null>(null);
  const [replayQuietFor, setReplayQuietFor] = useState<GymSlug | null>(null);
  useEffect(() => {
    if (!wallParam || !gym.data) return;
    if (gym.data.walls.some((w) => w.id === wallParam)) setHeldWall({ gym: slug, wall: wallParam });
    const { pathname, search } = router.state.location;
    void router.navigate({ to: pathname, search: withoutWallParam(search as Record<string, unknown>), replace: true } as never);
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
    if (replayQuietFor !== slug) return;
    setSelected(heldWall.wall);
    setHeldWall(null);
  }, [heldWall, replayQuietFor, slug]);
  /** The area the map is framing and the sheet is listing; null shows the gym. */
  const [area, setAreaState] = useState<string | null>(null);
  // The map opens whole: the zones sheet waits for the Zones button, or an area picked on the map.
  const [zonesOpen, setZonesOpen] = useState(false);
  const setArea = useCallback((id: string | null) => {
    setAreaState(id);
    if (id) setZonesOpen(true);
  }, []);
  const close = useCallback(() => setSelected(null), []);
  // The bracket switcher: hidden until asked for, then remembered.
  const [bracketsOpen, setBracketsOpen] = useState(readBracketsOpen);
  const showBrackets = useCallback((open: boolean) => {
    writeBracketsOpen(open);
    setBracketsOpen(open);
    // Hiding the others puts you back on your own bracket's map.
    if (!open && myTier) setTier(myTier);
  }, [myTier]);
  // The tab bar's Log button: the map asks where you climbed until a piece is tapped or the ask is closed.
  const logging = useRouterState({ select: (s) => logFromSearch(s.location.search) });
  const endLogging = useCallback(() => {
    const { pathname, search } = router.state.location;
    void router.navigate({ to: pathname, search: withoutLogParam(search as Record<string, unknown>), replace: true } as never);
  }, [router]);
  useEffect(() => {
    if (!logging) return;
    if (selected) endLogging();
    else setZonesOpen(false); // the whole map shows, so every piece can be tapped
  }, [logging, selected, endLogging]);
  /** The climb picked in the sheet; its tick lights on the wall. */
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [selected, tier]);
  const [payoff, setPayoff] = useState<PayoffRun | null>(null);
  const payoffSeq = useRef(0);
  // LOG → the map's reaction plays first, then the tick moment celebrates it; Continue closes it.
  const [tick, setTick] = useState<TickRun | null>(null);
  const pendingTick = useRef<TickRun | null>(null);
  const tickSeq = useRef(0);
  const onLogged = useCallback((run: Omit<TickRun, 'id'>) => {
    const id = ++tickSeq.current;
    pendingTick.current = { ...run, id };
    return id;
  }, []);
  /** The server's answer for a log: the tick moment shows its numbers, whether it is up yet or still waiting for the payoff. */
  const onTickOutcome = useCallback((id: number, outcome: LogOutcome) => {
    if (pendingTick.current?.id === id) pendingTick.current = { ...pendingTick.current, outcome };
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
  const { lateBounties } = useLogQueue();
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
    if (on || (typeof Notification !== 'undefined' && Notification.permission === 'denied')) {
      recordDone();
      setAsk(null);
    } else setAskFailed(true);
  }, [enable]);
  const notNowPush = useCallback(() => {
    recordNotNow(Date.now());
    setAsk(null);
  }, []);
  const startPayoff = useCallback(
    (wallId: string, points: number, prediction: Prediction, line: string | null) => setPayoff({ ...prediction, id: ++payoffSeq.current, wallId, points, line }),
    [],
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
  // Bounties are shown for your own tier only, and only on that tier's map.
  const myBounties = useMemo(() => (me.data && tier === me.data.tier.tier ? (gym.data?.bounties ?? []).filter((b) => b.tier === tier) : []), [gym.data, me.data, tier]);

  // Since-last-visit replay: it borrows the tier switch and the flip wipe, then puts the tier back.
  const [replayFlips, setReplayFlips] = useState<Map<string, number>>(() => new Map());
  const tierNow = useRef(tier);
  tierNow.current = tier;
  const tierBefore = useRef<TierName | null>(null);
  const replayTier = useCallback((t: TierName) => {
    tierBefore.current ??= tierNow.current;
    setTier(t);
  }, []);
  const replayFlip = useCallback((key: string) => setReplayFlips((m) => new Map(m).set(key, (m.get(key) ?? 0) + 1)), []);
  const replayDone = useCallback(() => {
    if (tierBefore.current) setTier(tierBefore.current);
    tierBefore.current = null;
  }, []);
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
  const tierTerritory = live.territory?.territory.find((t) => t.tier === tier) ?? null;
  const layers = useMemo(() => [...live.layers.values()], [live.layers]);
  const crewMap = live.territory?.crewMap;
  const derived = useMemo(() => {
    if (!payload) return null;
    const bands = payload.gym.config.tierBands;
    const labels = Object.fromEntries(TIERS.map((t) => [t, bandLabel(t, bands)])) as Record<TierName, string>;
    return { bands, labels, byWall: climbsByWall(payload.climbs) };
  }, [payload]);
  // Either query failing means what is on screen may be out of date. The saved map is as old as the older of the two.
  const missing = gym.error instanceof GymNotFoundError;
  const offline = (gym.isError && !missing) || live.failed;
  // Losing the connection puts the sheet up: the offline notice and its retry live there.
  useEffect(() => {
    if (offline) setZonesOpen(true);
  }, [offline]);
  const retry = useCallback(() => void Promise.all([gym.refetch(), refetch()]), [gym.refetch, refetch]);
  const since = live.lastUpdate > 0 && gym.dataUpdatedAt > 0 ? Math.min(gym.dataUpdatedAt, live.lastUpdate) : gym.dataUpdatedAt || live.lastUpdate || null;
  const ready = Boolean(payload && derived && payload.walls.length > 0);

  // The load-in: the first time the walls are drawn on this page load, they rise onto the floor, then
  // the ink prints and the sheet follows. The CSS holds the walls hidden until this starts.
  const reduced = useReducedMotion() ?? false;
  const mapRef = useRef<HTMLDivElement>(null);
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
      if (root && wallsDrawn(root)) stop = playLoadIn(root, reduced, reveal);
      else if (++tries < 120) frame = requestAnimationFrame(start);
      else reveal();
    };
    start();
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, [ready, payload, reduced, reveal]);

  const firstDay = useMemo(() => {
    const t = tierTerritory;
    const now = Date.now();
    const zone = live.territory?.timeZone;
    if (!t || !derived || !payload || !everythingOpen(t) || dayOfMonth(now, zone) !== 1) return undefined;
    const band = derived.bands.find((b) => b.tier === tier);
    if (!band) return undefined;
    const inBand = payload.climbs.filter((c) => tierOf(c.gradeNumeric, derived.bands) === tier);
    return { month: monthName(t.gym.endsAt, zone), band: bandPhrase(band), fresh: newThisWeek(payload.walls, inBand, now) };
  }, [tierTerritory, derived, payload, tier, live.territory?.timeZone]);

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
    const inTier = (c: GymPayload['climbs'][number]) => tierOf(c.gradeNumeric, derived.bands) === tier;
    const wallLayer = wall ? layers.find((l) => l.tier === tier && l.unit === wall.id) : undefined;
    const wallAreaData = wall?.regionId ? tierTerritory?.areas.find((a) => a.regionId === wall.regionId) : undefined;
    const wallArea = wallAreaData
      ? { name: areaName(wallAreaData.name), line: view === 'crew' ? countsTowardLine(wallAreaData.name) : '' }
      : undefined;
    body = (
      <div ref={mapRef} data-loadin={intro === 'wait' ? 'pending' : undefined} className="relative h-full overflow-hidden">
        {/* On phones the sheet is modal: the map and tier switch behind it are inert. */}
        <div data-map-region className="absolute inset-0" inert={Boolean(wall) && !wide}>
        <GymMap
          key={payload.gym.slug}
          payload={payload}
          layers={layers}
          flips={flips}
          tier={tier}
          selectedWallId={selected}
          onSelectWall={setSelected}
          payoff={payoff}
          onPayoffDone={endPayoff}
          settled={settled}
          viewer={viewer}
          pickedClimbId={picked}
          territory={tierTerritory ?? undefined}
          sides={sides}
          selectedAreaId={area}
          onSelectArea={setArea}
          stale={offline}
          sheetUp={zonesOpen && !wall}
          bounties={view === 'individual' ? myBounties : undefined}
          view={view}
          crewMap={live.territory?.crewMap}
          hudBottom={hudAway ? 0 : hudBottom}
          sentIds={sent.data}
          chipsOff={Boolean(tick || payoff)}
          ownTier={Boolean(me.data) && tier === me.data?.tier.tier}
          keyExtra={view === 'individual' ? <IndividualKey layers={layers.filter((l) => l.tier === tier)} viewer={viewer} bare /> : undefined}
          tools={
            !wall && !zonesOpen && (live.territory || offline) ? (
              <ToolButton icon="sections" label="Walls" data-open-zones onClick={() => setZonesOpen(true)} />
            ) : undefined
          }
        />
        <div
          ref={hudRef}
          data-map-hud
          aria-hidden={hudAway || undefined}
          className={`pointer-events-none absolute inset-x-0 top-0 px-3 pt-3 transition-opacity duration-150 lg:px-8 lg:pt-4 ${hudAway ? 'invisible opacity-0' : ''}`}
        >
          {/* Two rows at most: the view switch and its one-line status, then the tier pills or the crews. */}
          <div className="flex flex-col gap-2 lg:max-w-[680px]">
            <div className="flex items-center gap-3">
              <div className="pointer-events-auto shrink-0">
                <ViewSwitch view={view} onChange={setView} />
              </div>
              {view === 'crew' && <MapHeader text={crewMap ? crewHeader(crewMap, viewer.sideId, sides ?? {}) : 'Crew Map loading'} />}
              {view === 'individual' && viewer.userId && <MapHeader text={individualHeader(layers, viewer.userId, tier)} />}
            </div>
            {/* The Crew Map is the whole gym's sections: no grade band to pick. */}
            {/* One map, your bracket: the other brackets stay behind one button until the climber asks for them. */}
            {view === 'individual' &&
              (bracketsOpen ? (
                <div className="pointer-events-auto flex items-center gap-1">
                  <TierSelector tier={tier} onChange={setTier} bands={derived.labels} />
                  <button type="button" data-brackets-hide aria-label="Hide the other brackets" onClick={() => showBrackets(false)} className="vekt-press grid size-11 shrink-0 place-items-center text-fg">
                    <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
                      <path d="M1 1l14 14M15 1L1 15" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-bracket
                  aria-expanded={false}
                  aria-label={`${tier.charAt(0)}${tier.slice(1).toLowerCase()} bracket, ${derived.labels[tier]}. Show the other brackets`}
                  onClick={() => showBrackets(true)}
                  className="vekt-press pointer-events-auto flex min-h-11 items-center gap-1.5 self-start border border-hair-strong bg-tile px-3 text-[14px] shadow-sm"
                >
                  <span className="font-bold">{tier.charAt(0) + tier.slice(1).toLowerCase()}</span>
                  <span className="text-fg-muted">{derived.labels[tier]}</span>
                  <svg viewBox="0 0 12 12" className="ml-0.5 size-2.5 text-fg-muted" aria-hidden="true">
                    <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                </button>
              ))}
            {view === 'crew' && crewMap && (
              <div className="pointer-events-auto max-w-full self-start">
                <CrewLegend map={crewMap} viewerSide={viewer.sideId} sides={sides ?? {}} />
              </div>
            )}
          </div>
        </div>
        </div>
        {logging && !wall && (
          <div data-log-ask role="status" className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-16">
            <div className="pointer-events-auto flex items-center border border-hair-strong bg-tile pl-4 text-[15px] font-semibold">
              <span>Tap where you climbed</span>
              <button type="button" aria-label="Stop logging" onClick={endLogging} className="vekt-press grid size-11 place-items-center text-fg">
                <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
                  <path d="M1 1l14 14M15 1L1 15" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
            </div>
          </div>
        )}
        <SinceLastVisit onTier={replayTier} onFlip={replayFlip} onDone={replayDone} onQuiet={setReplayQuietFor} />
        <AnimatePresence>
          {!wall && zonesOpen && (live.territory || offline) && (
            <GymSheet
              onClose={() => setZonesOpen(false)}
              key="gym-sheet"
              gymName={payload.gym.name}
              tier={tier}
              territory={tierTerritory}
              sides={sides ?? {}}
              timeZone={live.territory?.timeZone}
              viewer={viewer}
              walls={payload.walls}
              bounties={myBounties}
              climbs={payload.climbs}
              layerFor={(w) => layers.find((l) => l.tier === tier && l.unit === w.id)}
              perSend={payload.gym.config.atTierPoints}
              areaId={area}
              onArea={setArea}
              onWall={setSelected}
              offline={offline ? { since, onRetry: retry } : undefined}
              firstDay={firstDay}
              hold={intro === 'wait'}
              view={view}
              crewMap={live.territory?.crewMap}
            />
          )}
          {wall && (
            <WallSheet
              key="sheet"
              notice={offline ? <OfflineNotice short since={since} onRetry={retry} /> : undefined}
              wall={wall}
              climbs={derived.byWall.get(wall.id) ?? []}
              tier={tier}
              inTier={inTier}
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
          )}
        </AnimatePresence>
        <AnimatePresence onExitComplete={onTickGone}>{tick && <TickMoment key={tick.id} run={tick} onContinue={onContinue} />}</AnimatePresence>
        {ask && <PushAskSheet state={ask} busy={push.busy} failed={askFailed} onTurnOn={() => void turnOnPush()} onNotNow={notNowPush} />}
        {toast && (
          <div role="status" data-bounty-toast className="pointer-events-none absolute inset-x-0 bottom-20 z-40 flex flex-col items-center gap-1 px-4">
            {toast.lines.map((l) => (
              <p key={l} className="rounded-full border border-hair-strong bg-tile px-4 py-2 text-[16px] font-bold text-yours tabular-nums">
                {l}
              </p>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div data-map-root className="flex min-h-0 flex-1 flex-col">
      <Frame title={<GymPicker />} caption={<CheckInStatus compact />} action={<InboxBell />}>
        {body}
      </Frame>
      {/* Paper grain over the whole MAP screen, multiplied in. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10"
        style={{ backgroundImage: 'url(/print/paper-grain.png)', backgroundSize: '256px', mixBlendMode: 'multiply', opacity: 0.4 }}
      />
    </div>
  );
}
