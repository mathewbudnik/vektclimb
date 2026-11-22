// The house spring (k 1000, c 42, m 1), same as `--spring` in tokens.css, as a GSAP ease.
// Underdamped: settles in ~290 ms with ~6 % overshoot.

export const SPRING_S = 0.29;

const K = 1000;
const C = 42;
const W0 = Math.sqrt(K);
const ZETA = C / (2 * W0);
const WD = W0 * Math.sqrt(1 - ZETA * ZETA);

/** Spring position at time `t` seconds (0 → 1). */
export function springAt(t: number): number {
  return 1 - Math.exp(-ZETA * W0 * t) * (Math.cos(WD * t) + ((ZETA * W0) / WD) * Math.sin(WD * t));
}

/** GSAP ease: progress p ∈ [0, 1] of a SPRING_S-long tween. Exactly 1 at the end. */
export const springEase = (p: number): number => (p >= 1 ? 1 : springAt(p * SPRING_S));
