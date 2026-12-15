// Round 6 (owner 2026-12-14): each structure's zone edges in its real wall colour, softened for the dark map.
// Sampled from docs/reference/sst-wall-colours (median of the wall pixels, OKLCH):
//   turquoise (Comp, Geo, Arch)  #4C9387  L0.61 C0.074 h181  (turquoise-wall-wide; the strip reads #548271, h169)
//   sky blue (Hummingbird, Wave) #577582  h198 in HSV, L0.53 C0.04 h232 in OKLCH  (blue-wall-close, lit panel)
//   white (Pearl)                #CFCAC4  L0.84 C0.010 h73
// Kept hue, raised lightness for a dark floor, and held chroma at 0.045 (soft) / 0.075 (medium), well under the hold
// marks (C 0.13 to 0.21), so the walls never read as another hold colour.
import { STRUCTURE } from './data';

export type Edge6 = 'soft' | 'medium' | 'top';
export type Tint = { edge: string; top: string };

const TURQUOISE = { soft: '#80A8A0', medium: '#79C1B4', top: '#579388' };
const BLUE = { soft: '#83A4B6', medium: '#7FBAD9', top: '#5D8DA7' };
const WHITE = { soft: '#BAB7B3', medium: '#DBD7D2', top: '#ADAAA6' };

const FAMILY: Record<string, typeof TURQUOISE> = { 'Comp Wall': TURQUOISE, Geo: TURQUOISE, Arch: TURQUOISE, Hummingbird: BLUE, 'Wave Wall': BLUE, Pearl: WHITE };

/** The zone-edge colour of a wall (zone) at a strength; the top-face tint for the 'top' strength. */
export function tintOf(wallId: string, e: Edge6): Tint {
  const f = FAMILY[STRUCTURE.get(wallId) ?? ''] ?? WHITE;
  return { edge: e === 'soft' ? f.soft : f.medium, top: f.top };
}

export const readR6 = (q: URLSearchParams): Edge6 => {
  const e = q.get('e');
  return e === 'soft' || e === 'top' ? e : 'medium';
};
