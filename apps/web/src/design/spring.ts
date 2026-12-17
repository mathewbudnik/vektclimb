// The house spring (k 200, c 26, m 1), same as `--spring` in tokens.css, as a GSAP ease.
// Calm (owner 2026-12-16: "gradual, responsive, but not jarringly snappy"): settles in ~450 ms, no overshoot you can see
// (0.07 %). It was k 1000, c 42: 290 ms with a 6 % bounce, which read as a snap.

export const SPRING_S = 0.45;

const K = 200;
const C = 26;
const W0 = Math.sqrt(K);
const ZETA = C / (2 * W0);
const WD = W0 * Math.sqrt(1 - ZETA * ZETA);

/** Spring position at time `t` seconds (0 → 1). */
export function springAt(t: number): number {
  return 1 - Math.exp(-ZETA * W0 * t) * (Math.cos(WD * t) + ((ZETA * W0) / WD) * Math.sin(WD * t));
}

/** GSAP ease: progress p ∈ [0, 1] of a SPRING_S-long tween. Exactly 1 at the end. */
export const springEase = (p: number): number => (p >= 1 ? 1 : springAt(p * SPRING_S));
