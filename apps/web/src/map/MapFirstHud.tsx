// The map-first map's controls (owner 2026-12-14), and nothing else on the screen: the gym name in a glass pill top-left, and
// a dock of two glass pills at the foot, "Map layers" and "You". Classes and sizes copied from `R7Hud` in
// lab/halftone-map/R7.tsx, on the glass kit's buttons. Map layers opens nothing yet; You goes to the profile.
import { useNavigate } from '@tanstack/react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';
import { GymPicker } from '../gym/GymPicker';
import { useMe } from '../session';

/**
 * `calm`: the camera is at rest, so the pills show (they fade while it moves and come back 300 ms after it settles, as in the
 * lab). `away`: it settled off the home view, so the round "whole gym" button shows top right (lab: HalftoneMap.tsx `Hud`).
 */
export function MapFirstHud({ calm = true, away = false, onHome }: { calm?: boolean; away?: boolean; onHome?: () => void }) {
  const navigate = useNavigate();
  const me = useMe();
  const reduced = useReducedMotion() ?? false;
  const initial = me.data?.displayName?.trim().charAt(0).toUpperCase() ?? '';
  // Fast out (the map is moving), a touch slower back in; none at all with reduced motion.
  const fade = { duration: reduced ? 0 : calm ? 0.25 : 0.1 };
  return (
    <div data-hud data-map-first-hud data-calm={calm} className="pointer-events-none absolute inset-0 z-30">
      <motion.div className="absolute top-[max(14px,env(safe-area-inset-top))] left-4" animate={{ opacity: calm ? 1 : 0 }} transition={fade} style={{ pointerEvents: calm ? 'auto' : 'none' }}>
        <GymPicker glass />
      </motion.div>
      <AnimatePresence>
        {calm && away && onHome && (
          <motion.div
            key="home"
            className="absolute top-[max(14px,env(safe-area-inset-top))] right-4"
            initial={{ opacity: 0, scale: reduced ? 1 : 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.1 } }}
            transition={{ duration: reduced ? 0 : 0.25 }}
          >
            <GlassButton data-control="back" aria-label="Whole gym" onClick={onHome} className="size-11 text-[#F2F2F3]">
              <RemixIcon name="fit" className="size-[22px]" />
            </GlassButton>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div
        data-dock-bar
        className="absolute bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 items-center gap-2"
        animate={{ opacity: calm ? 1 : 0 }}
        transition={fade}
        style={{ pointerEvents: calm ? 'auto' : 'none' }}
      >
        <GlassButton data-control="layers" shape="capsule" radius={25} className="h-[50px] gap-2 pr-5 pl-4 text-[15px] font-semibold whitespace-nowrap text-[#F2F2F3]">
          <RemixIcon name="sections" className="size-5" />
          Map layers
        </GlassButton>
        <GlassButton data-control="you" shape="capsule" radius={25} onClick={() => void navigate({ to: '/profile' })} className="h-[50px] gap-2 pr-5 pl-2 text-[15px] font-semibold text-[#F2F2F3]">
          <span className="grid size-[34px] place-items-center rounded-full bg-white/[0.14] text-[13px]">{initial || <RemixIcon name="you" className="size-4" />}</span>
          You
        </GlassButton>
      </motion.div>
    </div>
  );
}
