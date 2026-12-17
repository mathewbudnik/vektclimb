// One hold palette for every screen (owner 2026-12-16: "the same colors through and throughout"). Plastic stores
// whatever hex a gym picked (Silver Street's neon set, Memorial's own); each hex is sorted into a family and drawn in that
// family's one paint, so a pink climb is the same pink on the map, the setter charts and lists, the log and the feed.
// The paints are the map's (round 4 'rich' palette, lab/halftone-map/palette4.ts): one mid lightness, chroma about 70 %
// of each hue's room, so the marks sit calm on the dark page. apps/web/src/styles/tokens.css mirrors them as --hold-*.

export type HoldFamily = 'red' | 'salmon' | 'orange' | 'yellow' | 'green' | 'mint' | 'teal' | 'blue' | 'purple' | 'pink' | 'black' | 'grey' | 'white';

/** A family's paint: `fill` for marks, bars and dots, `vivid` for the selected climb, `ink` for a grade on either, `edge` an inset line. */
export type HoldPaint = { fill: string; vivid: string; ink: string; edge: string };

const DARK_INK = '#16141C';
const LIGHT_INK = '#F4F3F7';
const EDGE = 'rgb(255 255 255 / 0.22)';
/** Black is 1.4:1 on the page, so it carries a brighter edge wherever it is drawn. */
const DARK_EDGE = 'rgb(255 255 255 / 0.42)';

/**
 * Each family's paint, worked out once from OKLCH (in the comments) so CSS, SVG and tests can use it as it is; `vivid`
 * is the same colour with 1.35 times the chroma, cut back to what a phone screen can show. Dark ink on L above 0.64.
 * Pink sits at hue 330, nearer the tape's magenta (328) than the old 345, so a pink app accent (#FF4FA3) stays apart from it.
 * Each paint sorts back into its own family (salmon at hue 36, black under L 0.32), so a paint can stand in for a hold.
 */
export const HOLD_PAINT: Record<HoldFamily, HoldPaint> = {
  red: { fill: '#E26D5C', vivid: '#F95542', ink: DARK_INK, edge: EDGE }, // 0.67 0.15 30
  salmon: { fill: '#EEA693', vivid: '#FE9E83', ink: DARK_INK, edge: EDGE }, // 0.79 0.09 36
  orange: { fill: '#EA9344', vivid: '#F88B00', ink: DARK_INK, edge: EDGE }, // 0.74 0.14 60
  yellow: { fill: '#F0C04E', vivid: '#F8BD00', ink: DARK_INK, edge: EDGE }, // 0.83 0.14 86
  green: { fill: '#56AE6C', vivid: '#25B559', ink: DARK_INK, edge: EDGE }, // 0.68 0.13 150
  mint: { fill: '#98E8C9', vivid: '#7BEEC5', ink: DARK_INK, edge: EDGE }, // 0.87 0.09 168
  teal: { fill: '#50BFBE', vivid: '#00C3C3', ink: DARK_INK, edge: EDGE }, // 0.74 0.10 195
  blue: { fill: '#5992E7', vivid: '#4390FF', ink: DARK_INK, edge: EDGE }, // 0.66 0.14 258
  purple: { fill: '#8E53B0', vivid: '#9841C5', ink: LIGHT_INK, edge: EDGE }, // 0.55 0.15 312
  pink: { fill: '#DB7CD4', vivid: '#EC68E3', ink: DARK_INK, edge: EDGE }, // 0.72 0.16 330
  black: { fill: '#2E2E2E', vivid: '#2E2E2E', ink: LIGHT_INK, edge: DARK_EDGE }, // 0.30 0 0
  grey: { fill: '#97989C', vivid: '#97989D', ink: DARK_INK, edge: EDGE }, // 0.68 0.006 280
  white: { fill: '#E7E7EA', vivid: '#E7E7EB', ink: DARK_INK, edge: EDGE }, // 0.93 0.004 280
};

/** A family in words, for filters, screen readers and the feed. */
export const HOLD_NAME: Record<HoldFamily, string> = {
  red: 'Red',
  salmon: 'Salmon',
  orange: 'Orange',
  yellow: 'Yellow',
  green: 'Green',
  mint: 'Mint',
  teal: 'Teal',
  blue: 'Blue',
  purple: 'Purple',
  pink: 'Pink',
  black: 'Black',
  grey: 'Grey',
  white: 'White',
};

/** `#rrggbb` from a 6- or 3-digit hex with or without `#`, or null when it isn't one. */
function normal(hex: string | null | undefined): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex?.trim() ?? '');
  if (!m) return null;
  return `#${m[1]!.length === 3 ? [...m[1]!].map((ch) => ch + ch).join('') : m[1]!}`;
}

const lin = (u: number) => (u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4);
/** A `#rrggbb` colour as OKLCH: [L 0..1, C, H in degrees]. */
export function hexToOklch(hex: string): [number, number, number] {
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

/**
 * Which family a gym's hold colour belongs to, or null when it isn't a hex colour. Purple and pink share hues (Silver
 * Street's purple and pink are both near 328), so below 320 is purple at any lightness and above it the dark one is
 * purple. Hot pinks run on past 0 to about 3 and true reds start near 13, so the cut sits at 8. A light, soft green is
 * mint (Memorial has mint and green).
 */
export function holdFamily(hex: string | null | undefined): HoldFamily | null {
  const h = normal(hex);
  if (!h) return null;
  const [L, C, H] = hexToOklch(h);
  if (C < 0.035) return L < 0.32 ? 'black' : L > 0.85 ? 'white' : 'grey';
  if (H < 8 || H >= 355) return L < 0.55 ? 'red' : 'pink';
  if (H < 38) return L > 0.75 && C < 0.15 ? 'salmon' : 'red';
  if (H < 68) return 'orange';
  if (H < 118) return 'yellow';
  if (H < 172) return L > 0.85 && C < 0.12 ? 'mint' : 'green';
  if (H < 222) return 'teal';
  if (H < 290) return 'blue';
  if (H < 320) return 'purple';
  return L < 0.55 ? 'purple' : 'pink';
}

/** A hold colour's name ("Pink"), or '' when it isn't a hex colour. */
export const holdName = (hex: string): string => {
  const f = holdFamily(hex);
  return f ? HOLD_NAME[f] : '';
};

/** The family a name stands for ("Pink", "grey"), or null: the feed sends some holds by name. */
export const holdFamilyNamed = (name: string): HoldFamily | null =>
  (Object.keys(HOLD_NAME) as HoldFamily[]).find((f) => HOLD_NAME[f].toLowerCase() === name.trim().toLowerCase()) ?? null;

export type HoldLook = { background: string; color: string; edge: string; family: HoldFamily };
/** A climb mark's colours; `vivid` (the selected climb) has fuller chroma at the same lightness. Not a hex colour: grey. */
export function holdLook(hex: string, vivid = false): HoldLook {
  const family = holdFamily(hex) ?? 'grey';
  const p = HOLD_PAINT[family];
  return { background: vivid ? p.vivid : p.fill, color: p.ink, edge: p.edge, family };
}

/** A hold's paint as a CSS background, split corner to corner at `angle` for a two-colour hold; null with no colour. */
export function holdFill(hex: string | null | undefined, hex2?: string | null, angle = 135): string | null {
  const a = holdFamily(hex);
  if (!a) return null;
  const b = holdFamily(hex2);
  return b && b !== a ? `linear-gradient(${angle}deg, ${HOLD_PAINT[a].fill} 50%, ${HOLD_PAINT[b].fill} 50%)` : HOLD_PAINT[a].fill;
}
