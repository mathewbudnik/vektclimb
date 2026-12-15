// Three sheet heights, after Apple Maps' place card (halftone-map lab round 7, lab/halftone-map/R7.tsx Sheet).
// Pure maths for a glass sheet's drag: where each height sits, and which one a drag or fling lands on.
// Not wired to a sheet yet: the map's sheets have fixed heights that the camera frames from (map/GymSheet.tsx).

export type Detent = 'small' | 'half' | 'full';
export const DETENTS: readonly Detent[] = ['small', 'half', 'full'];
/** Each height as a share of the screen. */
export const DETENT_FRACTION: Record<Detent, number> = { small: 0.26, half: 0.52, full: 0.93 };
/** How far ahead a fling is projected, in ms of its release speed. */
export const FLING_MS = 180;

/** How far down the sheet is pushed, in px, when it rests at `d` (0 = fully open). */
export const detentOffset = (d: Detent, vh: number): number => vh * (DETENT_FRACTION.full - DETENT_FRACTION[d]);

/**
 * Where a drag lets go: the offset at release plus the speed (px per ms, positive downward) projected ahead,
 * then the nearest height.
 */
export function snapDetent(offset: number, velocity: number, vh: number): Detent {
  const at = offset + velocity * FLING_MS;
  let best: Detent = 'small';
  for (const d of DETENTS) if (Math.abs(detentOffset(d, vh) - at) < Math.abs(detentOffset(best, vh) - at)) best = d;
  return best;
}
