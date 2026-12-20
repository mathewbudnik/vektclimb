// Close in, the one wall the map speaks for (owner 2026-12-19: too many names, zones and grades at once). Its climbs stay at
// full strength and its name sits in the button at the top; every other wall's climbs dim (ClimbRows `at`).
import type { MapOverlay } from './GymMap';
import { toScreen, type Pt } from './model';

/** How far a point is from a polygon: 0 inside it. */
export function faceDistance(pts: readonly Pt[], [x, y]: Pt): number {
  let inside = false;
  let least = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [a, b] = [pts[i]!, pts[j]!];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    least = Math.min(least, Math.hypot(x - a[0] - f * dx, y - a[1] - f * dy));
  }
  return inside ? 0 : least;
}

/** The wall whose climbing face is nearest the middle of the screen (a little above it: the dock takes the foot). Null with no face drawn. */
export function lookedAt({ painted, view, size }: Pick<MapOverlay, 'painted' | 'view' | 'size'>): string | null {
  const mid: Pt = [size[0] / 2, size[1] * 0.46];
  let best: string | null = null;
  let least = Infinity;
  for (const p of painted)
    for (const f of p.faces) {
      if (f.hidden || f.cap) continue;
      const pts = f.pts.map((q) => toScreen(view, q));
      const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length;
      const cy = pts.reduce((s, q) => s + q[1], 0) / pts.length;
      // Where two walls meet, or overlap, the one more in the middle wins.
      const d = faceDistance(pts, mid) + 0.05 * Math.hypot(cx - mid[0], cy - mid[1]);
      if (d < least) [best, least] = [p.wall.id, d];
    }
  return best;
}
