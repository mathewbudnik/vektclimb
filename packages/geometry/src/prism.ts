import { isoProject, simplifyPolyline, type Pt } from './iso';

export interface IsoPrism {
  height: number;
  /** Visible side faces, back to front. `shade` 0 faces the light (screen-left), 1 faces away. */
  faces: { d: string; shade: number }[];
  cap: string;
  footprint: string;
  /** Painter's depth: plan x + y of the outline's centroid. Draw larger depths later. */
  depth: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10 + 0;
const r2 = (n: number) => Math.round(n * 100) / 100 + 0;
const d = (pts: Pt[]) => `${pts.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join('')}Z`;

/**
 * Extrudes a Plastic wall outline into an isometric block. Plastic walls are closed
 * outlines of the wall's footprint; an open polyline is treated as a zero-thickness fin.
 * The viewer looks from +x, +y, +z, so a side face is visible when its outward normal
 * points toward +x + y. Faces come back sorted back to front for painter's order.
 */
export function buildIsoPrism(polyline: Pt[], height: number, simplifyTolerance = 1): IsoPrism {
  if (polyline.length < 2) throw new Error('buildIsoPrism: polyline needs ≥2 points');
  let ring = simplifyPolyline(polyline, simplifyTolerance);
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  const closed = ring.length > 2 && first[0] === last[0] && first[1] === last[1];
  if (!closed) ring = [...ring, ...[...ring].reverse().slice(1)];

  let area2 = 0;
  for (let i = 0; i < ring.length - 1; i++) area2 += ring[i]![0] * ring[i + 1]![1] - ring[i + 1]![0] * ring[i]![1];
  const turn = area2 >= 0 ? 1 : -1; // outward normal = turn · (dy, −dx)

  const faces: { d: string; shade: number; depth: number }[] = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i]!;
    const b = ring[i + 1]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    const nx = (turn * dy) / len;
    const ny = (turn * -dx) / len;
    if (nx + ny <= 1e-6) continue;
    faces.push({
      d: d([
        isoProject([a[0], a[1], 0]),
        isoProject([b[0], b[1], 0]),
        isoProject([b[0], b[1], height]),
        isoProject([a[0], a[1], height]),
      ]),
      // nx − ny is −1 facing +y (lit, screen-left) and 1 facing +x (shade, screen-right).
      shade: r2(Math.min(1, Math.max(0, (nx - ny + 1) / 2))),
      depth: a[0] + a[1] + b[0] + b[1],
    });
  }
  faces.sort((p, q) => p.depth - q.depth);

  const pts = closed ? ring.slice(0, -1) : ring;
  const depth = pts.reduce((s, [x, y]) => s + x + y, 0) / pts.length;
  return {
    height,
    faces: faces.map(({ d, shade }) => ({ d, shade })),
    cap: d(pts.map(([x, y]) => isoProject([x, y, height]))),
    footprint: d(pts.map(([x, y]) => isoProject([x, y, 0]))),
    depth: r1(depth),
  };
}
