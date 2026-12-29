// Cutting a wall across, for the Territory map: a stretch of the wall, from one end to the other, shown in a second colour.
// The wall is cut straight across its length, so the edge between the two colours lines up over the front, the top and the back.
// Every piece is stored in its face's own frame (uv, or weights over a cap's corners), so it turns with the wall (turnDom.ts).
import { wallParts, type Face, type Part } from '@vekt/geometry';
import type { Pt } from './model';
import type { Weights } from './wallTops';

type WallShape = { polyline: Pt[]; parts?: Part[] | null };
/** A stretch of wall, 0 at its first end to 1 at its last, by length of wall. */
export type Stretch = [number, number];
export type Axis = { u: Pt; /** Where along `u` this much of the wall is behind. */ at: (share: number) => number; /** How much of the wall is behind a plan point. */ shareAt: (p: Pt) => number };

const axes = new WeakMap<Pt[], Axis>();
const STEPS = 12;

/** A wall's own length: the line between its two farthest corners, always read from the same end. */
export function axisOf(wall: WallShape): Axis {
  const kept = axes.get(wall.polyline);
  if (kept) return kept;
  const lines = wallParts(wall).map((p) => (p.kind === 'block' ? [...p.poly, p.poly[0]!] : p.line));
  const pts = lines.flat();
  let best = { d: -1, u: [1, 0] as Pt };
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const v: Pt = [pts[j]![0] - pts[i]![0], pts[j]![1] - pts[i]![1]];
      const d = Math.hypot(v[0], v[1]);
      if (d > best.d) best = { d, u: v[0] < 0 || (v[0] === 0 && v[1] < 0) ? [-v[0] / d, -v[1] / d] : [v[0] / d, v[1] / d] };
    }
  }
  const { u } = best;
  const t = (p: Pt) => p[0] * u[0] + p[1] * u[1];
  // Small steps along every side, each worth its length, in order along the wall.
  const bits = lines.flatMap((l) => l.slice(1).flatMap((b, i) => {
    const a = l[i]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) / STEPS;
    return Array.from({ length: STEPS }, (_, k) => ({ t: t([a[0] + ((b[0] - a[0]) * (k + 0.5)) / STEPS, a[1] + ((b[1] - a[1]) * (k + 0.5)) / STEPS]), len }));
  })).sort((a, b) => a.t - b.t);
  const all = bits.reduce((s, b) => s + b.len, 0) || 1;
  const [first, last] = [Math.min(...pts.map(t)) - 1, Math.max(...pts.map(t)) + 1];
  const axis: Axis = {
    u,
    at: (share) => {
      if (share <= 0) return first;
      if (share >= 1) return last;
      let run = 0;
      for (const b of bits) if ((run += b.len / all) >= share) return b.t;
      return last;
    },
    shareAt: (p) => bits.reduce((s, b) => s + (b.t < t(p) ? b.len : 0), 0) / all,
  };
  axes.set(wall.polyline, axis);
  return axis;
}

/** The piece of one face inside a stretch: corners in the face's frame, or weights over a block's cap. */
export type Piece = { uv: number[] } | { w: Weights[] };

/** The part of a face between two marks along the wall's axis (`axisOf(wall).at`), or null. */
export function pieceOf(wall: WallShape, f: Face, from: number, to: number): Piece | null {
  if (f.floor) return null;
  const { u } = axisOf(wall);
  const t = (p: Pt) => p[0] * u[0] + p[1] * u[1];
  if (f.ends) {
    const [a, b] = [t(f.ends[0]), t(f.ends[1])];
    if (Math.abs(b - a) < 1e-6) return a >= from && a <= to ? { uv: [0, 0, 1, 0, 1, 1, 0, 1] } : null;
    const [p, q] = [(from - a) / (b - a), (to - a) / (b - a)];
    const [x0, x1] = [Math.max(0, Math.min(p, q)), Math.min(1, Math.max(p, q))];
    return x1 - x0 < 1e-4 ? null : { uv: [x0, 0, x1, 0, x1, 1, x0, 1] };
  }
  const part = wallParts(wall)[Number.parseInt(f.key, 10)];
  if (part?.kind !== 'block') return null;
  const n = part.poly.length;
  let ring = part.poly.map((p, i) => ({ t: t(p), w: Array.from({ length: n }, (_, j) => (j === i ? 1 : 0)) as Weights }));
  for (const [mark, side] of [[from, 1], [to, -1]] as const) {
    ring = ring.flatMap((c, i) => {
      const next = ring[(i + 1) % ring.length]!;
      const [a, b] = [(c.t - mark) * side, (next.t - mark) * side];
      const k = a / (a - b);
      return [...(a >= 0 ? [c] : []), ...(a * b < 0 ? [{ t: mark, w: c.w.map((x, j) => x + (next.w[j]! - x) * k) }] : [])];
    });
  }
  return ring.length < 3 ? null : { w: ring.map((r) => r.w) };
}
