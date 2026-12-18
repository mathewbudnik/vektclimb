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
import { LensTrack } from '../design/LensTrack';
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
const DOCK = ['layers', 'you'] as const;
const LAYERS_PILL = 'h-[50px] gap-2 pr-5 pl-4 text-[15px] font-semibold whitespace-nowrap text-fg';
const YOU_PILL = 'h-[50px] gap-2 pr-5 pl-2 text-[15px] font-semibold text-fg';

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
}) {
  const navigate = useNavigate();
  const [from, setFrom] = useState<Box | null>(null);
  // Read by the dock's lens: once a hold has opened the menu, the press is the menu's and the dock slide picks nothing.
  const menuOpen = useRef(false);
  menuOpen.current = from !== null;
  const pill = useRef<HTMLButtonElement>(null);
  const on = rows.find((r) => r.id === layer);
  const openMenu = () => {
    if (!pill.current) return;
    menuOpen.current = true;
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
  // Faded out, a glass control is also hidden once the fade ends: WebKit painted a faded control's backdrop blur as a
  // black block over the sheet at full height (audit 2026-12-18, row 14).
  const seen = (on: boolean) => (on ? { visibility: 'visible' as const } : { transitionEnd: { visibility: 'hidden' as const } });
  return (
    <div data-hud data-map-first-hud data-calm={calm} data-sheet-up={sheetUp || undefined} className="pointer-events-none absolute inset-0 z-30">
      <motion.div className="absolute top-[max(14px,env(safe-area-inset-top))] left-4 flex items-center gap-2" animate={{ opacity: show ? 1 : 0, y: shift(-10), ...seen(show) }} transition={fade} style={{ pointerEvents: show ? 'auto' : 'none' }}>
        <GymPicker glass />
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
          animate={{ opacity: show ? 1 : 0, ...seen(show) }}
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
        animate={{ opacity: show ? 1 : 0, y: barUp ? DOCK_H - barHeight : shift(20), ...seen(show) }}
        transition={fade}
      >
        <QueuePill />
      </motion.div>
      <motion.div
        data-dock-bar
        data-dock-away={barUp || undefined}
        className="absolute bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2"
        animate={{ opacity: dock ? 1 : 0, y: barUp && !reduced ? 20 : shift(20), ...seen(dock) }}
        transition={dockFade}
        style={{ pointerEvents: dock ? 'auto' : 'none' }}
      >
        {/* The liquid glass lens rides a finger across the dock (2026-12-18, as the tab bar's): press a pill and it lifts
            and magnifies, slide to the other and let go to open that one. Nothing is picked at rest, so it fades after. */}
        <LensTrack
          items={DOCK}
          selected={-1}
          transient
          cancelWhen={() => menuOpen.current}
          onSlide={(i) => (DOCK[i] === 'layers' ? openMenu() : void navigate({ to: '/you' }))}
          rowClassName="flex items-center gap-2"
          lensClassName="vekt-dock-lens"
          touchAction="none"
          renderItem={(item, _i, mirror) => {
            const layersFace = (
              <>
                {layer === 'popularity' ? <Swatch className="h-[6px] w-6" /> : <RemixIcon name="sections" className="size-5" />}
                {mirror ? <span data-mirror-label={on ? on.label : 'Map layers'} /> : on ? on.label : 'Map layers'}
              </>
            );
            const youFace = (
              <>
                <span className="grid size-[34px] place-items-center rounded-full bg-white/[0.14] text-[13px]">
                  {initial ? mirror ? <span data-mirror-label={initial} /> : initial : <RemixIcon name="you" className="size-4" />}
                </span>
                {mirror ? <span data-mirror-label="You" /> : 'You'}
              </>
            );
            if (mirror)
              return item === 'layers' ? (
                <span key={item} className={`inline-flex items-center rounded-full ${LAYERS_PILL}`}>{layersFace}</span>
              ) : (
                <span key={item} className={`inline-flex items-center rounded-full ${YOU_PILL}`}>{youFace}</span>
              );
            return item === 'layers' ? (
              <GlassButton
                key={item}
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
                {layersFace}
              </GlassButton>
            ) : (
              <GlassButton key={item} data-control="you" shape="capsule" radius={25} onClick={() => void navigate({ to: '/you' })} className={YOU_PILL}>
                {youFace}
              </GlassButton>
            );
          }}
        />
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
