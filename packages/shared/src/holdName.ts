/** Plastic's hold colours in words: the nearest of a small named set. */
const HOLD_NAMES: [string, [number, number, number]][] = [
  ['Red', [252, 13, 27]],
  ['Orange', [253, 152, 39]],
  ['Yellow', [255, 253, 56]],
  ['Green', [56, 152, 103]],
  ['Blue', [55, 107, 251]],
  ['Purple', [127, 15, 126]],
  ['Pink', [252, 40, 252]],
  ['Black', [0, 0, 0]],
  ['White', [255, 255, 255]],
  ['Grey', [128, 128, 128]],
  // Memorial City's own: without these its purple read Pink, its mint White and its slime green plain Green (2026-12-20).
  ['Purple', [176, 32, 244]],
  ['Neon green', [66, 223, 53]],
  ['Mint', [170, 240, 209]],
];
export function holdName(hex: string): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return '';
  const rgb = [1, 2, 3].map((i) => parseInt(m[i]!, 16));
  const dist = ([, c]: (typeof HOLD_NAMES)[number]) => c.reduce((n, v, i) => n + (v - rgb[i]!) ** 2, 0);
  return HOLD_NAMES.reduce((best, h) => (dist(h) < dist(best) ? h : best))[0];
}
