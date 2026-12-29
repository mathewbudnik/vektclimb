// The map-first map's controls (owner 2026-12-14), and nothing else on the screen: the gym name in a glass pill top-left, and
// a dock of two glass pills at the foot, "Map layers" and "You". Classes and sizes copied from `R7Hud` in
// lab/halftone-map/R7.tsx, on the glass kit's buttons. Map layers opens the compact glass menu above the dock (the mock-up's
// `menus8.layers` without its "All layers" row), one layer at a time; the pill then names the layer on. You opens the You
// sheet over the map (/you, mapfirst/YouSheet.tsx). While any sheet is up the controls step aside, as R7Hud's do.
// After a quick log the dock turns into the log (map/hold/LogDock.tsx, `barUp`) and back. The log queue's glass pill
// (log/useLogQueue.tsx QueuePill) sits above the dock, or above the log while it shows.
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRef, useState } from 'react';
import { GlassButton } from '../design/GlassButton';
import { GlassMenu, boxOf, type Box } from '../design/GlassMenu';
import { readableInk } from './print';
import type { wallScore } from './territoryView';
import { RemixIcon } from '../design/remixIcons';
import { GymPicker } from '../gym/GymPicker';
import { QueuePill } from '../log/useLogQueue';
import { sheetOf } from '../mapfirst/routes';
import { useMe } from '../session';
import { SetterSwitch } from '../setter/SideSwitch';
import { DOCK_BOTTOM, DOCK_H, LAYERS_PILL, LayersFace, Swatch, YOU_PILL, YouFace, type LayerRow } from './dockFaces';
import { useWide } from './WallSheet';
import type { MapLayer } from './mapLayers';

/**
 * `calm`: the camera is at rest, so the pills show (they fade while it moves and come back 300 ms after it settles, as in the
 * lab). `away`: it settled off the home view, so the round "whole gym" button shows top right (lab: HalftoneMap.tsx `Hud`).
 * `barUp`: the log is drawn in the dock's place (map/hold/LogDock.tsx), so the dock is there but not seen; `barOn`: and it
 * is still saying something, so the dock takes no taps. `barHeight` is its height, so the queue pill stays above it.
 * `onTurn`: with a mouse or trackpad, two round buttons under the top-right corner turn the map 45° each way, since a
 * computer has no twist (owner 2026-12-16).
 */
export function MapFirstHud({
  calm = true,
  away = false,
  barUp = false,
  barOn = false,
  barHeight = DOCK_H,
  onHome,
  onTurn,
  rows = [],
  layer = null,
  onLayer,
  onMenu,
  territory,
  place,
  offline = false,
  panelUp = false,
}: {
  calm?: boolean;
  away?: boolean;
  barUp?: boolean;
  barOn?: boolean;
  barHeight?: number;
  onHome?: () => void;
  onTurn?: (dir: 1 | -1) => void;
  /** The layers this viewer can pick, in menu order. */
  rows?: LayerRow[];
  layer?: MapLayer | null;
  onLayer?: (l: MapLayer | null) => void;
  /** The menu was opened. */
  onMenu?: () => void;
  /** The Territory map's own row: held walls in their holders' colours, or the plain gym. Left out where there is no game. */
  territory?: { on: boolean; flip: () => void };
  /** The connection is down: the queue pill says Offline (D24). */
  offline?: boolean;
  /** The lost wall's panel is up (map/capture/LostWall.tsx): on a phone it is over the dock, which steps aside. */
  panelUp?: boolean;
  /** Close in, the wall being looked at: the button at the top names it in place of the gym, and opens its zone card. */
  place?: { name: string; detail: string; /** Territory: who holds it, with their points. */ score: ReturnType<typeof wallScore>; onOpen: (anchor: DOMRect) => void };
}) {
  const navigate = useNavigate();
  const [from, setFrom] = useState<Box | null>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const openMenu = () => {
    if (!pill.current) return;
    setFrom(boxOf(pill.current));
    onMenu?.();
  };
  const closeMenu = () => {
    setFrom(null);
    pill.current?.focus({ preventScroll: true });
  };
  const me = useMe();
  const reduced = useReducedMotion() ?? false;
  // A sheet is open over the map (mapfirst/routes.ts): the gym pill rises out and the dock drops out of its way (R7Hud).
  const sheetUp = useRouterState({ select: (s) => sheetOf(s.location.pathname) !== null });
  const show = calm && !sheetUp;
  // A wide screen's sheet is a panel on the left (design/sheetKit.tsx), so the map's top right stays in view: the turn
  // buttons and Whole gym stay with it.
  const wide = useWide();
  const sideUp = sheetUp && !wide;
  const showSide = calm && !sideUp;
  const footUp = sheetUp || (panelUp && !wide);
  const showFoot = calm && !footUp;
  const footShift = footUp && !reduced ? 20 : 0;
  // Under a sheet the hidden controls are inert too, so Tab and VoiceOver skip them. Not while the camera moves: a turn
  // button pressed from the keyboard must keep its focus.
  // Fast out (the map is moving), a touch slower back in; none at all with reduced motion.
  const fade = { duration: reduced ? 0 : show ? 0.15 : 0.1 };
  const shift = (y: number) => (sheetUp && !reduced ? y : 0);
  return (
    <div data-hud data-glass-layer data-map-first-hud data-calm={calm} data-sheet-up={sheetUp || undefined} className="pointer-events-none absolute inset-0 z-30">
      {/* Bounded short of the Whole gym button (44 px, 16 px in): a long place name truncates rather than pushing the Setter pill under it.
          Each side keeps clear of a notch or camera hole there in landscape (16 px in portrait, as before). */}
      <motion.div className="absolute top-[max(14px,env(safe-area-inset-top))] left-[max(16px,env(safe-area-inset-left))] flex max-w-[calc(100%-60px-max(16px,env(safe-area-inset-left))-max(16px,env(safe-area-inset-right)))] items-center gap-2" animate={{ opacity: show ? 1 : 0, y: shift(-10) }} transition={fade} inert={sheetUp} style={{ pointerEvents: show ? 'auto' : 'none' }}>
        {place ? (
          <GlassButton
            data-control="place"
            shape="capsule"
            radius={22}
            onClick={(e) => place.onOpen(e.currentTarget.getBoundingClientRect())}
            className="min-h-11 max-w-full min-w-0 flex-col items-start! justify-center gap-0.5 px-4 text-left text-[15px] leading-tight font-semibold whitespace-nowrap text-fg"
          >
            <span className="max-w-full truncate">
              {place.name} <span className="font-normal text-fg-muted">{place.detail}</span>
            </span>
            {place.score.length > 0 && (
              <span data-wall-score className="flex max-w-full gap-2.5 text-[12px] tabular-nums">
                {place.score.map((x) => (
                  <span key={x.id} className="flex min-w-0 gap-1" style={{ color: readableInk(x.hex) }}>
                    <span className="max-w-[130px] truncate">{x.name}</span> {x.points}
                  </span>
                ))}
              </span>
            )}
          </GlassButton>
        ) : (
          <GymPicker glass />
        )}
        {me.data && <SetterSwitch />}
      </motion.div>
      <AnimatePresence>
        {showSide && away && onHome && (
          <motion.div
            key="home"
            className="absolute top-[max(14px,env(safe-area-inset-top))] right-[max(16px,env(safe-area-inset-right))]"
            initial={{ opacity: 0, scale: reduced ? 1 : 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.1 } }}
            transition={{ duration: reduced ? 0 : 0.15 }}
          >
            <GlassButton data-control="back" aria-label="Whole gym" onClick={onHome} className="size-11 text-fg">
              <RemixIcon name="fit" className="size-[22px]" />
            </GlassButton>
          </motion.div>
        )}
      </AnimatePresence>
      {onTurn && (
        <motion.div
          data-turn-buttons
          className="absolute top-[calc(max(14px,env(safe-area-inset-top))+56px)] right-[max(16px,env(safe-area-inset-right))] hidden flex-col gap-2 pointer-fine:flex"
          animate={{ opacity: showSide ? 1 : 0 }}
          transition={fade}
          inert={sideUp}
          style={{ pointerEvents: showSide ? 'auto' : 'none' }}
        >
          <GlassButton data-control="turn-left" aria-label="Turn the map left" onClick={() => onTurn(-1)} className="size-11 text-fg">
            <RemixIcon name="turnLeft" className="size-[22px]" />
          </GlassButton>
          <GlassButton data-control="turn-right" aria-label="Turn the map right" onClick={() => onTurn(1)} className="size-11 text-fg">
            <RemixIcon name="turnRight" className="size-[22px]" />
          </GlassButton>
        </motion.div>
      )}
      <motion.div
        className="absolute left-1/2 -translate-x-1/2"
        style={{ bottom: `calc(${DOCK_BOTTOM} + ${DOCK_H + 10}px)`, pointerEvents: showFoot ? 'auto' : 'none' }}
        animate={{ opacity: showFoot ? 1 : 0, y: barUp ? DOCK_H - barHeight : footShift }}
        transition={fade}
        inert={footUp}
      >
        <QueuePill offline={offline} />
      </motion.div>
      <motion.div
        data-dock-bar
        data-dock-away={barUp || undefined}
        className="absolute left-1/2 -translate-x-1/2"
        animate={{ opacity: showFoot ? 1 : 0, y: footShift }}
        transition={fade}
        inert={footUp}
        style={{ bottom: DOCK_BOTTOM, pointerEvents: showFoot && !barOn ? 'auto' : 'none' }}
      >
        {/* Hidden and shown at once, in the same frame as the log that stands in for it. */}
        <div inert={barOn} className="flex items-center gap-2" style={{ opacity: barUp ? 0 : 1 }}>
          <GlassButton
            ref={pill}
            data-control="layers"
            data-layer-on={layer ?? undefined}
            aria-haspopup="dialog"
            shape="capsule"
            radius={25}
            onClick={openMenu}
            onHold={openMenu}
            className={LAYERS_PILL}
          >
            <LayersFace rows={rows} layer={layer} />
          </GlassButton>
          <GlassButton data-control="you" shape="capsule" radius={25} onClick={() => void navigate({ to: '/you' })} className={YOU_PILL}>
            <YouFace />
          </GlassButton>
        </div>
      </motion.div>
      {/* Portalled (design/GlassMenu.tsx); it grows out of the pill and opens above the dock. */}
      <AnimatePresence>
        {from && (
          <GlassMenu
            key="layers"
            from={from}
            label="Map layers"
            kind="radio"
            align="centre"
            width={272}
            dataAttr={{ 'data-layers-menu': '' }}
            groups={[...(territory ? [[{ id: 'territory-map', label: 'Territory', on: territory.on, icon: 'map' as const }]] : []), rows.map((r) => ({ id: r.id, label: r.label, on: r.id === layer, detail: r.swatch ? <Swatch className="h-[5px] w-6" /> : r.detail, icon: r.icon }))]}
            onPick={(id) => {
              if (id === 'territory-map') territory?.flip();
              else onLayer?.(id === layer ? null : (id as MapLayer));
              closeMenu();
            }}
            onClose={closeMenu}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
