// A climb mark's colours on the map-first map. Copied from lab/halftone-map/palette4.ts (round 4, the 'rich' palette the
// mock-up's marks use): each Plastic hold colour is sorted into a family and drawn at that family's own OKLCH value, so the
// marks are calm next to the glass and the wall colours, and no two families sit close together.
type LCH = [number, number, number];
export type Family = 'red' | 'salmon' | 'orange' | 'yellow' | 'green' | 'neon' | 'mint' | 'teal' | 'blue' | 'purple' | 'pink' | 'black' | 'grey' | 'white';

/**
 * [L, C, H°] in OKLCH: one shared mid lightness (0.66 to 0.74, yellow higher), chroma about 70% of each hue's room. Red, orange,
 * yellow and green are the owner's pick of 2026-12-19 ("Lime"): yellow and orange, and yellow and green, read apart at a glance.
 * Memorial's green is a neon slime, not a darker green (owner 2026-12-20), and its mint is a color of its own.
 */
const RICH: Record<Family, LCH> = {
  red: [0.645, 0.17, 25],
  salmon: [0.79, 0.09, 40],
  orange: [0.75, 0.16, 56],
  yellow: [0.89, 0.165, 109],
  green: [0.62, 0.13, 156],
  neon: [0.84, 0.25, 139],
  mint: [0.87, 0.09, 168],
  teal: [0.74, 0.1, 195],
  blue: [0.66, 0.14, 258],
  purple: [0.55, 0.15, 312],
  pink: [0.73, 0.15, 345],
  black: [0.3, 0, 0],
  grey: [0.6, 0.006, 280],
  white: [0.93, 0.004, 280],
};

const lin = (u: number) => (u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4);
export function hexToOklch(hex: string): LCH {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
function toLinearRgb([L, C, H]: LCH): [number, number, number] {
  const h = (H * Math.PI) / 180;
  const [a, b] = [C * Math.cos(h), C * Math.sin(h)];
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const inGamut = (c: LCH) => toLinearRgb(c).every((v) => v >= -1e-4 && v <= 1 + 1e-4);
/** The same colour with its chroma cut back until a phone screen (sRGB) can show it. */
function fit(c: LCH): LCH {
  let [lo, hi] = [0, c[1]];
  if (inGamut(c)) return c;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut([c[0], mid, c[2]])) lo = mid;
    else hi = mid;
  }
  return [c[0], lo, c[2]];
}
const css = ([L, C, H]: LCH) => `oklch(${L.toFixed(3)} ${C.toFixed(3)} ${H.toFixed(1)})`;

/** Which family a Plastic hold colour belongs to. */
export function familyOf(hex: string): Family {
  const [L, C, H] = hexToOklch(hex);
  if (C < 0.035) return L < 0.3 ? 'black' : L > 0.85 ? 'white' : 'grey';
  if (H < 8 || H >= 355) return L < 0.55 ? 'red' : 'pink';
  if (H < 38) return L > 0.75 && C < 0.15 ? 'salmon' : 'red';
  if (H < 68) return 'orange';
  if (H < 118) return 'yellow';
  if (H < 172) return C > 0.2 ? 'neon' : L > 0.85 ? 'mint' : 'green';
  if (H < 222) return 'teal';
  if (H < 290) return 'blue';
  if (H < 320) return 'purple';
  return L < 0.55 ? 'purple' : 'pink';
}

export type HoldLook = { background: string; color: string; edge: string; family: Family };
/** A climb mark's colours; `vivid` (the selected climb) has fuller chroma at the same lightness. */
export function holdLook(hex: string, vivid = false): HoldLook {
  const family = familyOf(hex);
  const base = RICH[family];
  const c = fit(vivid ? [base[0], base[1] * 1.35, base[2]] : base);
  return { background: css(c), color: c[0] > 0.64 ? '#16141C' : '#F4F3F7', edge: c[0] < 0.36 ? 'rgb(255 255 255 / 0.42)' : 'rgb(255 255 255 / 0.22)', family };
}
