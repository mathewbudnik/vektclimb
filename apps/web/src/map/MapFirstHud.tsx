// The map-first map's controls (owner 2026-12-14), and nothing else on the screen: the gym name in a glass pill top-left, and
// a dock of two glass pills at the foot, "Map layers" and "You". Classes and sizes copied from `R7Hud` in
// lab/halftone-map/R7.tsx, on the glass kit's buttons. Map layers opens nothing yet; You goes to the profile.
import { useNavigate } from '@tanstack/react-router';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';
import { GymPicker } from '../gym/GymPicker';
import { useMe } from '../session';

export function MapFirstHud() {
  const navigate = useNavigate();
  const me = useMe();
  const initial = me.data?.displayName?.trim().charAt(0).toUpperCase() ?? '';
  return (
    <div data-hud data-map-first-hud className="pointer-events-none absolute inset-0 z-30">
      <div className="absolute top-[max(14px,env(safe-area-inset-top))] left-4">
        <GymPicker glass />
      </div>
      <div data-dock-bar className="absolute bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 items-center gap-2">
        <GlassButton data-control="layers" shape="capsule" radius={25} className="h-[50px] gap-2 pr-5 pl-4 text-[15px] font-semibold whitespace-nowrap text-[#F2F2F3]">
          <RemixIcon name="sections" className="size-5" />
          Map layers
        </GlassButton>
        <GlassButton data-control="you" shape="capsule" radius={25} onClick={() => void navigate({ to: '/profile' })} className="h-[50px] gap-2 pr-5 pl-2 text-[15px] font-semibold text-[#F2F2F3]">
          <span className="grid size-[34px] place-items-center rounded-full bg-white/[0.14] text-[13px]">{initial || <RemixIcon name="you" className="size-4" />}</span>
          You
        </GlassButton>
      </div>
    </div>
  );
}
