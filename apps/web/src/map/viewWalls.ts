// Puts the payload's walls into the map's view. The server projects pins, label anchors and
// bounding boxes with the fixed iso formula; the map now draws through `projector`, so each is
// taken back to plan space and projected again, and the wall's faces come from `buildFaces`.
import { buildFaces, depthAt, pinOnParts, wallParts, type Face, type View3 } from '@vekt/geometry';
import type { GymWall } from '@vekt/shared';
import type { Box, Pt } from './model';
import { project } from './geometry';

const COS30 = Math.cos(Math.PI / 6);
/** Inverse of the server's iso formula: plan point under a server iso point at height z. */
const planOfServerIso = ([sx, sy]: Pt, z: number): Pt => {
  const a = sx / COS30;
  const b = 2 * (sy + z);
  return [(a + b) / 2, (b - a) / 2];
};

export type PlacedWall = { wall: GymWall; faces: Face[] };

const d = (pts: Pt[]) => `${pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')}Z`;

/** `all` also returns the turned-away sides (flagged `hidden`) in `faces`; the wall itself still describes what shows. */
export function placeWall(w: GymWall, view: View3, opts: { all?: boolean } = {}): PlacedWall {
  const h = w.prism.height;
  const every = buildFaces(wallParts(w), h, view, opts);
  const faces = every.filter((f) => !f.hidden);
  const proj = project(view);
  // server iso point at height z → plan → this view
  const re = (p: Pt, z: number): Pt => {
    const [x, y] = planOfServerIso(p, z);
    return proj(x, y, z);
  };
  // A rib's face rises off the floor toward its middle: its marks go up with it.
  const pins = w.iso.pins.map((p) => {
    if (!w.parts) return re(p, h / 2);
    const [x, y, z] = pinOnParts(planOfServerIso(p, h / 2), w.parts, h);
    return proj(x, y, z);
  });
  const labelAnchor = re(w.iso.labelAnchor, h);
  const all = [...faces.flatMap((f) => f.pts), ...pins, labelAnchor];
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const bbox: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const ring = w.polyline;
  const c: Pt = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
  return {
    faces: every,
    wall: {
      ...w,
      iso: { ...w.iso, pins, labelAnchor, bbox },
      prism: {
        ...w.prism,
        faces: faces.filter((f) => !f.cap).map((f) => ({ d: d(f.pts), shade: f.shade })),
        cap: faces.filter((f) => f.cap).map((f) => d(f.pts)).join(''),
        depth: depthAt(view, c[0], c[1]),
      },
    },
  };
}
