// Pure geometry for Plastic's gym map. No I/O.
import type { Pt } from '@vekt/geometry';

export type { Pt };

/** A wall's slot on the gym map layer (Plastic's `gymMap.layers[].walls[]`). rotate is in degrees. */
export type Placement = { posX: number; posY: number; scaleX: number; scaleY: number; rotate: number };

const round1 = (n: number): number => Math.round(n * 10) / 10;

// Each wall's own drawing is 500x300. Plastic pivots it on that frame's centre.
const PIVOT: Pt = [250, 150];
// Fitted against five walls of the 2026-11-22 Silver Street capture (rotations 0, 91, 180):
// the pivot sits 1 px right and down of posX/posY + centre. Residual under 0.1 px.
const PIVOT_NUDGE: Pt = [1, 1];

/**
 * Where a point of a wall's own 500x300 drawing lands on the 1000x600 gym map layer.
 * Konva group: scale about the frame centre, rotate about it (degrees, clockwise with y down),
 * then put the centre at (posX, posY) + (251, 151). Output is rounded to 0.1 like the snapshots.
 */
export function placeOnLayer([x, y]: Pt, at: Placement): Pt {
  const rad = (at.rotate * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = (x - PIVOT[0]) * at.scaleX;
  const sy = (y - PIVOT[1]) * at.scaleY;
  return [
    round1(at.posX + PIVOT[0] + PIVOT_NUDGE[0] + sx * cos - sy * sin),
    round1(at.posY + PIVOT[1] + PIVOT_NUDGE[1] + sx * sin + sy * cos),
  ];
}

/** Parses Plastic's "x,y x,y …" point lists. Null or empty gives no points. */
export function parsePoints(s: string | null): Pt[] {
  if (!s) return [];
  return s
    .trim()
    .split(/\s+/)
    .map((pair) => pair.split(',').map(Number))
    .filter((p): p is [number, number] => p.length === 2 && p.every(Number.isFinite));
}
