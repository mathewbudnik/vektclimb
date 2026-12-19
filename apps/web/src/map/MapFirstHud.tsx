// The map-first map's controls (owner 2026-12-14), and nothing else on the screen: the gym name in a glass pill top-left, and
// a dock of two glass pills at the foot, "Map layers" and "You". Classes and sizes copied from `R7Hud` in
// lab/halftone-map/R7.tsx, on the glass kit's buttons. Map layers opens the compact glass menu above the dock (the mock-up's
// `menus8.layers` without its "All layers" row), one layer at a time; the pill then names the layer on. You opens the You
// sheet over the map (/you, mapfirst/YouSheet.tsx). While any sheet is up the controls step aside, as R7Hud's do.
// After a quick log the log bar takes the dock's place (`barUp`): the dock drops out until the bar has gone. The log queue's
// glass pill (log/useLogQueue.tsx QueuePill) sits above the dock, or above the bar while it shows.
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRef, useState } from 'react';
import { GlassButton } from '../design/GlassButton';
import { GlassMenu, boxOf, type Box } from '../design/GlassMenu';
import { readableInk } from './print';
import type { wallScore } from './territoryView';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { GymPicker } from '../gym/GymPicker';
import { QueuePill } from '../log/useLogQueue';
import { sheetOf } from '../mapfirst/routes';
import { useMe } from '../session';
import { SetterSwitch } from '../setter/SideSwitch';
import { IR_BAR, type MapLayer } from './mapLayers';

/** One row of the layers menu: the mock-up's label on the left, a quiet detail and an icon on the right. */
export type LayerRow = { id: MapLayer; label: string; detail?: string; swatch?: boolean; icon: RemixName };

const Swatch = ({ className = '' }: { className?: string }) => <span aria-hidden="true" data-ir-swatch className={`inline-block rounded-full align-middle ${className}`} style={{ background: IR_BAR }} />;

/** The dock's foot, which the log bar (map/hold/LogBar.tsx) shares, and the dock's height. */
const DOCK_BOTTOM = 'max(20px,env(safe-area-inset-bottom))';
const DOCK_H = 50;

/**
 * `calm`: the camera is at rest, so the pills show (they fade while it moves and come back 300 ms after it settles, as in the
 * lab). `away`: it settled off the home view, so the round "whole gym" button shows top right (lab: HalftoneMap.tsx `Hud`).
 * `barUp`: the log bar is in the dock's place; `barHeight` is its height, so the queue pill stays above it.
 * `onTurn`: with a mouse or trackpad, two round buttons under the top-right corner turn the map 45° each way, since a
 * computer has no twist (owner 2026-12-16).
 */
export function MapFirstHud({
  calm = true,
  away = false,
  barUp = false,
  barHeight = 64,
  onHome,
  onTurn,
  rows = [],
  layer = null,
  onLayer,
  onMenu,
  place,
}: {
  calm?: boolean;
  away?: boolean;
  barUp?: boolean;
  barHeight?: number;
  onHome?: () => void;
  onTurn?: (dir: 1 | -1) => void;
  /** The layers this viewer can pick, in menu order. */
  rows?: LayerRow[];
  layer?: MapLayer | null;
  onLayer?: (l: MapLayer | null) => void;
  /** The menu was opened. */
  onMenu?: () => void;
  /** Close in, the wall being looked at: the button at the top names it in place of the gym, and opens its zone card. */
  place?: { name: string; detail: string; /** Territory: who holds it, with their points. */ score: ReturnType<typeof wallScore>; onOpen: (anchor: DOMRect) => void };
}) {
  const navigate = useNavigate();
  const [from, setFrom] = useState<Box | null>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const on = rows.find((r) => r.id === layer);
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
  const initial = me.data?.displayName?.trim().charAt(0).toUpperCase() ?? '';
  // A sheet is open over the map (mapfirst/routes.ts): the gym pill rises out and the dock drops out of its way (R7Hud).
  const sheetUp = useRouterState({ select: (s) => sheetOf(s.location.pathname) !== null });
  const show = calm && !sheetUp;
  const dock = show && !barUp;
  // Fast out (the map is moving), a touch slower back in; none at all with reduced motion.
  const fade = { duration: reduced ? 0 : show ? 0.25 : 0.1 };
  const dockFade = { duration: reduced ? 0 : dock ? 0.25 : 0.1 };
  const shift = (y: number) => (sheetUp && !reduced ? y : 0);
  return (
    <div data-hud data-map-first-hud data-calm={calm} data-sheet-up={sheetUp || undefined} className="pointer-events-none absolute inset-0 z-30">
      <motion.div className="absolute top-[max(14px,env(safe-area-inset-top))] left-4 flex items-center gap-2" animate={{ opacity: show ? 1 : 0, y: shift(-10) }} transition={fade} style={{ pointerEvents: show ? 'auto' : 'none' }}>
        {place ? (
          <GlassButton
            data-control="place"
            shape="capsule"
            radius={22}
            onClick={(e) => place.onOpen(e.currentTarget.getBoundingClientRect())}
            className="min-h-11 flex-col items-start! justify-center gap-0.5 px-4 text-left text-[15px] leading-tight font-semibold whitespace-nowrap text-fg"
          >
            <span>
              {place.name} <span className="font-normal text-fg-muted">{place.detail}</span>
            </span>
            {place.score.length > 0 && (
              <span data-wall-score className="flex gap-2.5 text-[12px] tabular-nums">
                {place.score.map((x) => (
                  <span key={x.id} className="flex gap-1" style={{ color: readableInk(x.hex) }}>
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
        {show && away && onHome && (
          <motion.div
            key="home"
            className="absolute top-[max(14px,env(safe-area-inset-top))] right-4"
            initial={{ opacity: 0, scale: reduced ? 1 : 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.1 } }}
            transition={{ duration: reduced ? 0 : 0.25 }}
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
          className="absolute top-[calc(max(14px,env(safe-area-inset-top))+56px)] right-4 hidden flex-col gap-2 pointer-fine:flex"
          animate={{ opacity: show ? 1 : 0 }}
          transition={fade}
          style={{ pointerEvents: show ? 'auto' : 'none' }}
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
        style={{ bottom: `calc(${DOCK_BOTTOM} + ${DOCK_H + 10}px)`, pointerEvents: show ? 'auto' : 'none' }}
        animate={{ opacity: show ? 1 : 0, y: barUp ? DOCK_H - barHeight : shift(20) }}
        transition={fade}
      >
        <QueuePill />
      </motion.div>
      <motion.div
        data-dock-bar
        data-dock-away={barUp || undefined}
        className="absolute bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 items-center gap-2"
        animate={{ opacity: dock ? 1 : 0, y: barUp && !reduced ? 20 : shift(20) }}
        transition={dockFade}
        style={{ pointerEvents: dock ? 'auto' : 'none' }}
      >
        <GlassButton
          ref={pill}
          data-control="layers"
          data-layer-on={layer ?? undefined}
          aria-haspopup="dialog"
          shape="capsule"
          radius={25}
          onClick={openMenu}
          onHold={openMenu}
          className="h-[50px] gap-2 pr-5 pl-4 text-[15px] font-semibold whitespace-nowrap text-fg"
        >
          {layer === 'popularity' ? <Swatch className="h-[6px] w-6" /> : <RemixIcon name="sections" className="size-5" />}
          {on ? on.label : 'Map layers'}
        </GlassButton>
        <GlassButton data-control="you" shape="capsule" radius={25} onClick={() => void navigate({ to: '/you' })} className="h-[50px] gap-2 pr-5 pl-2 text-[15px] font-semibold text-fg">
          <span className="grid size-[34px] place-items-center rounded-full bg-white/[0.14] text-[13px]">{initial || <RemixIcon name="you" className="size-4" />}</span>
          You
        </GlassButton>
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
            groups={[rows.map((r) => ({ id: r.id, label: r.label, on: r.id === layer, detail: r.swatch ? <Swatch className="h-[5px] w-6" /> : r.detail, icon: r.icon }))]}
            onPick={(id) => {
              onLayer?.(id === layer ? null : (id as MapLayer));
              closeMenu();
            }}
            onClose={closeMenu}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
