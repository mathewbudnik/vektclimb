// The house spring (k 350, c 34, m 1), same as `--spring` in tokens.css, as a GSAP ease.
// Soft but smooth and responsive (owner 2026-12-19, from four speeds to try: "softest feels the most natural"; "soft but smooth and responsive"):
// it starts at once and settles in ~340 ms, no overshoot you can see. It was k 200, c 26 (450 ms) from
// 2026-12-16, and k 1000, c 42 (290 ms with a 6 % bounce, which read as a snap) before that.

export const SPRING_S = 0.34;

const K = 350;
const C = 34;
const W0 = Math.sqrt(K);
const ZETA = C / (2 * W0);
const WD = W0 * Math.sqrt(1 - ZETA * ZETA);

/** Spring position at time `t` seconds (0 → 1). */
export function springAt(t: number): number {
  return 1 - Math.exp(-ZETA * W0 * t) * (Math.cos(WD * t) + ((ZETA * W0) / WD) * Math.sin(WD * t));
}

/** GSAP ease: progress p ∈ [0, 1] of a SPRING_S-long tween. Exactly 1 at the end. */
export const springEase = (p: number): number => (p >= 1 ? 1 : springAt(p * SPRING_S));
