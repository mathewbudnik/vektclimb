// The colours of a problem's marks. A mark is drawn as three strokes: a light halo, a dark halo, then the ink. The ink always sits
// against the dark halo and the dark halo against the light one, so a mark keeps 3:1 on a white, grey or black wall alike
// (problemInk.test.ts computes it). Colour is the second cue; shape and letters say the role first.
import type { SprayRole } from '@vekt/shared';

/** Light inks: 3:1 against the dimmed wall even for a pale photo (grey 220 under the dim is about grey 121). */
export const ROLE_INK: Record<SprayRole, string> = { start: '#b7f7c8', hand: '#ffffff', foot: '#a5f3fc', finish: '#fbcfe8' };
export const HALO_DARK = '#000000';
export const HALO_LIGHT = '#ffffff';
/** The ruling: the dimmed wall is 45% black. */
export const DIM_OPACITY = 0.45;

const channel = (v: number): number => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string): number => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map((i) => channel(parseInt(full.slice(i, i + 2), 16)));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
/** WCAG 2 contrast ratio of two #rgb or #rrggbb colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** What a wall of grey level `grey` (0 to 255) looks like under the dim. */
export function dimmedWall(grey: number): string {
  const v = Math.round(grey * (1 - DIM_OPACITY)).toString(16).padStart(2, '0');
  return `#${v}${v}${v}`;
}
