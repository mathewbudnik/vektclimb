// Round 4 hold palettes (owner 2026-12-14: Plastic's raw colours look "gross", round 2's calm ones "too dim"). Each hold
// colour is first sorted into a family, then drawn from the palette's own OKLCH value for that family. No imports, so
// `node palette4.ts` can print the table and the closest pairs.

export type Family = 'red' | 'salmon' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'purple' | 'pink' | 'black' | 'grey' | 'white';
export type PaletteId = 'rich' | 'jewel' | 'lit';
/** [L, C, H°] in OKLCH. C is the resting chroma; a selected mark is drawn at up to 1.35× it, clipped to the screen's gamut. */
type LCH = [number, number, number];

/**
 * The three palettes.
 * rich:  one shared mid lightness (0.66–0.74, yellow higher), chroma about 70% of each hue's room. Red pulled to coral,
 *        yellow to amber. Dark grade text.
 * jewel: lower lightness (0.42–0.56), chroma near the hue's room: ruby, copper, gold, emerald, sapphire, amethyst. Light
 *        text (gold keeps dark text).
 * lit:   rich's hues a step lighter and softer, drawn as a lit plastic hold: lighter at the top, darker at the foot, with
 *        a bright top edge, so the mark matches the glass around it.
 */
export const PALETTES: Record<PaletteId, Record<Family, LCH>> = {
  rich: {
    red: [0.67, 0.15, 30],
    salmon: [0.79, 0.09, 40],
    orange: [0.74, 0.14, 60],
    yellow: [0.83, 0.14, 86],
    green: [0.68, 0.13, 150],
    teal: [0.74, 0.1, 195],
    blue: [0.66, 0.14, 258],
    purple: [0.55, 0.15, 312],
    pink: [0.73, 0.15, 345],
    black: [0.3, 0, 0],
    grey: [0.6, 0.006, 280],
    white: [0.93, 0.004, 280],
  },
  jewel: {
    red: [0.53, 0.18, 24],
    salmon: [0.71, 0.1, 30],
    orange: [0.62, 0.15, 52],
    yellow: [0.74, 0.14, 80],
    green: [0.54, 0.12, 158],
    teal: [0.56, 0.09, 205],
    blue: [0.5, 0.17, 262],
    purple: [0.43, 0.16, 312],
    pink: [0.58, 0.19, 348],
    black: [0.23, 0, 0],
    grey: [0.5, 0.006, 280],
    white: [0.9, 0.004, 280],
  },
  lit: {
    red: [0.7, 0.13, 30],
    salmon: [0.81, 0.08, 40],
    orange: [0.77, 0.12, 62],
    yellow: [0.85, 0.12, 88],
    green: [0.71, 0.115, 152],
    teal: [0.77, 0.085, 196],
    blue: [0.69, 0.12, 258],
    purple: [0.58, 0.13, 312],
    pink: [0.76, 0.13, 345],
    black: [0.32, 0, 0],
    grey: [0.63, 0.006, 280],
    white: [0.94, 0.004, 280],
  },
};

// ----- colour maths (OKLab, Björn Ottosson) -----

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
export function fit(c: LCH): LCH {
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
/** Distance in OKLab: about 0.02 is a just-visible step; marks should be 0.06 or more apart. */
export function deltaE(p: LCH, q: LCH): number {
  const ab = ([L, C, H]: LCH) => [L, C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];
  const [a, b] = [ab(p), ab(q)];
  return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
}

/** Which family a Plastic hold colour belongs to. */
export function familyOf(hex: string): Family {
  const [L, C, H] = hexToOklch(hex);
  if (C < 0.035) return L < 0.3 ? 'black' : L > 0.85 ? 'white' : 'grey';
  if (H < 38 || H >= 355) return L > 0.75 && C < 0.15 ? 'salmon' : 'red';
  if (H < 68) return 'orange';
  if (H < 118) return 'yellow';
  if (H < 172) return 'green';
  if (H < 222) return 'teal';
  if (H < 290) return 'blue';
  return L < 0.55 ? 'purple' : 'pink';
}

export type HoldLook = { background: string; color: string; edge: string; family: Family };
/** A climb mark's colours under a palette; `vivid` for the selected climb (fuller chroma, same lightness). */
export function holdLook(pal: PaletteId, hex: string, vivid = false): HoldLook {
  const family = familyOf(hex);
  const base = PALETTES[pal][family];
  const c = fit(vivid ? [base[0], base[1] * 1.35, base[2]] : base);
  const color = c[0] > 0.64 ? '#16141C' : '#F4F3F7';
  const edge = c[0] < 0.36 ? 'rgb(255 255 255 / 0.42)' : 'rgb(255 255 255 / 0.22)';
  if (pal === 'lit') {
    const top = fit([Math.min(0.97, c[0] + 0.07), c[1], c[2]]);
    const foot = fit([c[0] - 0.08, c[1], c[2]]);
    return { background: `linear-gradient(180deg, ${css(top)}, ${css(c)} 55%, ${css(foot)})`, color, edge: 'rgb(255 255 255 / 0.5)', family };
  }
  return { background: css(c), color, edge, family };
}

// `node palette4.ts`: the table and each palette's closest pair, for the report.
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('palette4.ts')) {
  const fams = Object.keys(PALETTES.rich) as Family[];
  for (const pal of Object.keys(PALETTES) as PaletteId[]) {
    const cs = fams.map((f) => [f, fit(PALETTES[pal][f])] as const);
    const pairs = cs.flatMap(([f, c], i) => cs.slice(i + 1).map(([g, d]) => [`${f}/${g}`, deltaE(c, d)] as const)).sort((a, b) => a[1] - b[1]);
    console.log(pal, cs.map(([f, c]) => `${f} ${css(c)}`).join(' | '));
    console.log('  closest', pairs.slice(0, 5).map(([n, d]) => `${n} ${d.toFixed(3)}`).join(', '));
  }
  console.log('sst', ['#fc28fc', '#fffd38', '#389867', '#7f0f7e', '#fd9827', '#000000', '#376bfb', '#fc0d1b'].map((h) => `${h} ${familyOf(h)}`).join(', '));
}
