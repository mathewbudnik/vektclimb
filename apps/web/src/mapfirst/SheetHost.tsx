// The map-first sheet host (owner 2026-12-14: no nested pages, every destination opens over the map). The one place the
// map screen shows a sheet. The address picks it (routes.ts; the contract is in README.md), so Back and links work; each
// sheet draws its own GlassSheet. The map stays mounted under it (router.tsx draws one MapScreen for the map and every
// sheet path), so the camera is where it was when the sheet closes. Close, a drag down past the smallest height, Escape
// and Back all land on the map's own history entry. A hold on a wall opens its zone card (useZoneHold.ts); Back closes it.
// `onWall` is the map's glide to a wall: the zone card's "Show its climbs" and the gym sheet's wall rows use it.
import { useRouter, useRouterState } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fieldKeepsEscape } from '../design/escape';
import { reportError } from '../errorReport';
import { GlassSheet, SheetRow, SheetRows, type Detent } from '../design/sheetKit';
import { useGym } from '../gym/GymContext';
import { useBackLayers } from '../map/backLayers';
import { StackHeader } from '../settings/sheetStack';
import { ClimbSheet, FeedSheet, GymSheet, InboxSheet, ProfileSheet, ProjectsSheet, SessionSheet, SettingsSheet, ZoneCard, retryFailedSheets } from './registry';
import { historyIndex, sheetKey, sheetOf, stepsToMap, type SheetRoute } from './routes';
import { useZoneHold } from './useZoneHold';
import { YouSheet } from './YouSheet';

type Router = ReturnType<typeof useRouter>;

/** The map's own history entry, kept across the map screen's remounts: closing a sheet goes back to it. */
let mapAt: number | null = null;
let firstMount = true;

/** A climb's sheet. Over another sheet it takes that sheet's place, so closing it still lands on the map. */
export function openClimb(router: Router, climbId: string): void {
  void router.navigate({ to: '/climb/$id', params: { id: climbId }, replace: sheetOf(router.state.location.pathname) !== null });
}

/** Map-first: a tap on a climb mark opens its sheet; the camera does not move. GymMap's `onSelectClimb` shape. */
export function useClimbTap(): (wallId: string, climbId: string) => void {
  const router = useRouter();
  return useCallback((_wallId: string, climbId: string) => openClimb(router, climbId), [router]);
}

function RouteSheet({ route, sentHere, onClose, onOpenClimb, onWall }: { route: SheetRoute; sentHere?: ReadonlySet<string>; onClose: () => void; onOpenClimb: (climbId: string) => void; onWall?: (wallId: string) => void }) {
  switch (route.kind) {
    case 'you':
      return <YouSheet onClose={onClose} />;
    case 'profile':
      return <ProfileSheet userId={route.userId} onClose={onClose} />;
    case 'feed':
      return <FeedSheet onClose={onClose} />;
    case 'projects':
      return <ProjectsSheet list={route.list} onClose={onClose} />;
    case 'inbox':
      return <InboxSheet onClose={onClose} />;
    case 'settings':
      return <SettingsSheet onClose={onClose} />;
    case 'climb':
      return <ClimbSheet climbId={route.climbId} sentHere={sentHere} onClose={onClose} onOpenClimb={onOpenClimb} />;
    case 'session':
      return <SessionSheet sessionId={route.sessionId} onClose={onClose} />;
    case 'gym':
      return <GymSheet slug={route.slug} onClose={onClose} onWall={onWall} />;
  }
}

/** A sheet or zone card that throws while drawing (or whose chunk would not load) shows this in its place; the map stays. */
class SheetError extends Component<{ onClose: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  // A chunk that would not load has now shown its error, so Try again or the next open loads it afresh.
  componentDidCatch(error: unknown) {
    retryFailedSheets();
    reportError(error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <SheetFailed onClose={this.props.onClose} onRetry={() => this.setState({ failed: false })} />;
  }
}

function SheetFailed({ onClose, onRetry }: { onClose: () => void; onRetry: () => void }) {
  const [detent, setDetent] = useState<Detent>('half');
  return (
    <GlassSheet name="error" detent={detent} setDetent={setDetent} onClose={onClose} header={<StackHeader title="Couldn’t open this" onClose={onClose} />}>
      <SheetRows>
        <SheetRow title="Try again" chevron={false} onTap={onRetry} data="sheet-retry" />
      </SheetRows>
    </GlassSheet>
  );
}

export type ZoneAsk = { wallId: string; anchor: DOMRect };

/** `ask`: a zone card asked for by the button at the top (the wall being looked at); a new object opens it. `sentHere`: for the climb sheet. */
export function SheetHost({ onWall, ask = null, sentHere }: { onWall?: (wallId: string) => void; ask?: ZoneAsk | null; sentHere?: ReadonlySet<string> }) {
  const router = useRouter();
  const { slug } = useGym();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const at = useRouterState({ select: (s) => historyIndex(s.location.state) });
  const route = useMemo(() => sheetOf(pathname), [pathname]);

  // Opened straight at a sheet (a link, a notification, a new tab): put the map's entry under it, so Back lands on the map.
  useLayoutEffect(() => {
    if (!firstMount) return;
    firstMount = false;
    const h = router.history;
    if (!sheetOf(h.location.pathname) || historyIndex(h.location.state) !== 0) return;
    const { href } = h.location;
    // Flushed one at a time: queued together, the history would fold the two into one push.
    h.replace('/');
    h.flush();
    h.push(href);
    h.flush();
    mapAt = 0;
  }, [router]);
  useEffect(() => {
    if (!route) mapAt = at;
  }, [route, at]);

  const close = useCallback(() => {
    const steps = stepsToMap(historyIndex(router.history.location.state), mapAt);
    if (steps) router.history.go(-steps);
    else void router.navigate({ to: '/', replace: true });
  }, [router]);

  const [zone, setZone] = useState<ZoneAsk | null>(null);
  useEffect(() => {
    if (ask) setZone(ask);
  }, [ask]);
  useZoneHold(useCallback((wallId: string, anchor: DOMRect) => setZone({ wallId, anchor }), []));
  const closeZone = useCallback(() => setZone(null), []);
  // The card gets a history entry of its own at the same address: Back closes it, and closing it by hand takes the entry off.
  useBackLayers(zone ? 1 : 0, closeZone);
  // A gym sheet's wall row: the sheet closes and the camera glides to that wall. Only for the gym on the map; another
  // gym's sheet keeps its rows as plain facts.
  const toWall = useCallback(
    (wallId: string) => {
      close();
      onWall?.(wallId);
    },
    [close, onWall],
  );
  const toClimb = useCallback(
    (climbId: string) => {
      setZone(null);
      openClimb(router, climbId);
    },
    [router],
  );

  // Escape closes the zone card, then the sheet. A menu that is open takes it first (it closes itself).
  const open = Boolean(route || zone);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[data-menu-scrim]') || fieldKeepsEscape(e)) return;
      if (zone) setZone(null);
      else close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, zone, close]);

  // Each time the sheet changes it is a new one, even back to a sheet that is still sliding away: brought back in
  // place, that sheet would keep the pages it left with and miss the ones its Back returns to.
  const shown = useRef<{ key: string | null; n: number }>({ key: null, n: 0 });
  const key = route ? sheetKey(route) : null;
  if (shown.current.key !== key) shown.current = { key, n: shown.current.n + 1 };

  return (
    <>
      <AnimatePresence>
        {route && (
          <Suspense key={`${key}#${shown.current.n}`} fallback={null}>
            {/* No box of its own (the sheet is fixed to the screen): it marks the sheets the host may close on a drag. */}
            <div data-sheet-host={route.kind} className="contents">
              <SheetError onClose={close}>
                <RouteSheet route={route} sentHere={sentHere} onClose={close} onOpenClimb={toClimb} onWall={onWall && route.kind === 'gym' && route.slug === slug ? toWall : undefined} />
              </SheetError>
            </div>
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {zone && (
          <Suspense key={`zone:${zone.wallId}`} fallback={null}>
            <SheetError onClose={closeZone}>
              <ZoneCard wallId={zone.wallId} anchor={zone.anchor} onClose={closeZone} onZone={onWall} />
            </SheetError>
          </Suspense>
        )}
      </AnimatePresence>
    </>
  );
}
