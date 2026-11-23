import { projector } from '@vekt/geometry';
import type { Ref } from 'react';

/** Which way screen-up points on the floor plan: plan −x projects straight up at the opening angle. */
export const northDeg = (angle: number) => {
  const [sx, sy] = projector({ angle })(-1, 0);
  return (Math.atan2(sx, -sy) * 180) / Math.PI;
};

/** A thin north arrow in ink. It turns with the map; a tap sends the map back to its opening angle. */
/** `arrowRef` lets the map turn the arrow every frame without rendering. */
export function Compass({ angle, onReset, arrowRef }: { angle: number; onReset: () => void; arrowRef: Ref<SVGSVGElement> }) {
  return (
    <button
      type="button"
      aria-label="Reset map direction"
      data-compass
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onReset}
      className="vekt-press absolute top-16 right-1 flex size-11 items-center justify-center text-fg"
    >
      <svg ref={arrowRef} viewBox="0 0 24 24" width={24} height={24} fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: `rotate(${northDeg(angle)}deg)` }}>
        <path d="M12 21V3M12 3L7.5 8.5M12 3l4.5 5.5" />
      </svg>
    </button>
  );
}
