// Rule 2 of docs/plan/apple-motion-rules.md (owner 2026-12-16): momentum. A fast flick goes further than a slow drag. What
// counts is the finger's speed as it lifts, not where it lifted: that speed is carried into the spring or glide that
// follows, and the place it settles is picked from where that speed would carry it (Apple's "project" from Designing
// Fluid Interfaces, WWDC 2018). Speeds here are px per ms; a spring wants px per s (x 1000).

/** How much of its speed a glide keeps each ms. SCROLL is iOS's normal scroll rate (sheets); MAP a little shorter. */
export const DECELERATION = { scroll: 0.998, map: 0.996 } as const;

/** The window (ms) of moves a release speed is measured over, back from the last move. */
export const VELOCITY_MS = 100;
/** A finger whose last move is older than this (ms) when it lifts had stopped: no fling (Android's VelocityTracker: 40). */
export const STOPPED_MS = 40;

/**
 * The finger's speed at release, px per ms: over its moves in the VELOCITY_MS before the last one, or 0 if it had
 * stopped (`now`, the lift, more than STOPPED_MS after the last move). Never the whole drag's average: a flick after a
 * pause is a flick.
 */
export function releaseVelocity(samples: readonly { t: number; y: number }[], now: number): number {
  const last = samples[samples.length - 1];
  if (!last || now - last.t > STOPPED_MS) return 0;
  const first = samples.find((s) => last.t - s.t <= VELOCITY_MS)!;
  return last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0;
}

/** Keeps the last VELOCITY_MS of moves (at least two) for releaseVelocity. */
export function addSample(samples: { t: number; y: number }[], t: number, y: number): void {
  samples.push({ t, y });
  while (samples.length > 2 && t - samples[0]!.t > VELOCITY_MS) samples.shift();
}

/** How far a release at `v` px per ms would glide at deceleration `rate` before stopping (Apple's projection). */
export const project = (v: number, rate: number = DECELERATION.scroll): number => (v * rate) / (1 - rate);

/** The index of the snap point (px) nearest to where a release at `at`, moving `v` px per ms, would glide to. */
export function pickSnap(points: readonly number[], at: number, v: number, rate: number = DECELERATION.scroll): number {
  const end = at + project(v, rate);
  let best = 0;
  points.forEach((p, i) => {
    if (Math.abs(p - end) < Math.abs(points[best]! - end)) best = i;
  });
  return best;
}

/** A glide stops once it is slower than this, px per ms. */
export const GLIDE_STOP = 0.02;

/**
 * A free glide after a release at `speed` px per ms (no snap point): it starts at exactly the finger's speed and slows
 * at `rate` each ms. `distance` px, `ms` long, and `ease` for a tween over that time (GSAP's ease signature: progress
 * 0..1 to 0..1). Slower than GLIDE_STOP: no glide.
 */
export function glide(speed: number, rate: number = DECELERATION.map): { distance: number; ms: number; ease: (p: number) => number } {
  const s = Math.abs(speed);
  if (s <= GLIDE_STOP) return { distance: 0, ms: 0, ease: (p) => p };
  const k = -Math.log(rate);
  const ms = Math.log(GLIDE_STOP / s) / Math.log(rate);
  const left = Math.exp(-k * ms); // the share of speed left at the end
  return { distance: (s * (1 - left)) / k, ms, ease: (p) => (p >= 1 ? 1 : (1 - Math.exp(-k * ms * p)) / (1 - left)) };
}
