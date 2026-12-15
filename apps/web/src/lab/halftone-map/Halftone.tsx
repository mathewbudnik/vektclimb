// The halftone layer: one canvas over the map, redrawn each time the camera settles (while it moves, the canvas rides
// the camera's layer as a picture, so the dots stay put on the floor). Two ways to print:
// - `floor`: a dot screen laid on the floor plan, so every dot is a little ellipse lying on the floor. Dot size follows
//   a field made of points (climbs) with a weight each. The walls are cut out of it, so dots sit behind and around them.
// - `face`: each wall's side faces get their own screen, in paint order (a wall in front covers the dots of the one
//   behind it). Per wall: an ink, a screen angle, a shape (dots, squares or lines) and a level at each point.
// Canvas, not SVG: the owner's rule (DESIGN.md 2026-12-13) keeps textures out of hand-drawn SVG.
import type { GymWall } from '@vekt/shared';
import { useLayoutEffect, useRef } from 'react';
import { project } from '../../map/geometry';
import type { Pt } from '../../map/model';
import type { WorldScene } from './HtMap';

export type Shape = 'dot' | 'square' | 'line';

/** A point of the field: plan position, weight (about 0 to 1) and, for hold-colour printing, its ink. */
export type FieldPoint = { x: number; y: number; w: number; ink?: string };

export type FloorPrint = {
  kind: 'floor';
  points: FieldPoint[];
  /** How far one point's heat spreads, plan units. */
  sigma: number;
  /** One ink for every dot, or 'hold' to print each dot in the ink of the point that heats it most. */
  ink: string | 'hold';
  /** Target distance between dots on screen, px. Snapped so the dots keep their places as the zoom changes. */
  pitch: number;
  /** Screen angle on the floor, degrees. */
  angle: number;
  shape: Shape;
  /** Higher saturates sooner (more of the floor goes solid). */
  gain: number;
  /** A faint dot everywhere on the floor, as unprinted paper shows the screen: 0 for none. */
  floorTone?: number;
  /** The ink of those faint dots. */
  toneInk?: string;
  /** The floor's own box (plan units) the screen fills. */
  box: [number, number, number, number];
};

export type FaceScreen = {
  ink: string | 'hold';
  angle: number;
  shape: Shape;
  pitch: number;
  level: (x: number, y: number) => { v: number; ink?: string };
};
export type FacePrint = {
  kind: 'face';
  screenOf: (wall: GymWall, toPx: (p: Pt) => Pt) => FaceScreen | null;
};

/**
 * Round 2 (owner 2026-12-14): heat that radiates out across the floor from the foot of each busy stretch. The lattice is
 * on the screen (round dots, the same pitch at every zoom, so they print sharp); each dot asks the floor under it how
 * hot it is. A point heats a disc of floor whose radius grows with its weight; inside it the heat falls off with distance.
 */
export type RadiatePrint = {
  kind: 'radiate';
  points: FieldPoint[];
  /** How far a point of weight `w` (0 to 1) throws heat, plan units. */
  reach: (w: number) => number;
  /** Screen px between dots. */
  pitch: number;
  /** The ink for a dot of heat `v` (0 to 1). */
  inkAt: (v: number) => string;
  /** Concentric bands instead of a smooth field. */
  rings?: boolean;
  box: [number, number, number, number];
};
/** A heavier top edge where a wall is busy: plan points (x, y, height) along the wall's top, with a weight each. */
export type EdgePrint = { kind: 'edge'; runs: { pts: [number, number, number][]; w: number }[]; ink: string };

export type Print = FloorPrint | FacePrint | RadiatePrint | EdgePrint;

const TAU = Math.PI * 2;

export function Halftone({ scene, prints, className }: { scene: WorldScene; prints: Print[]; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { view, size, angle, faces } = scene;
  useLayoutEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(size[0] * dpr);
    cv.height = Math.round(size[1] * dpr);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    const toPx = ([x, y]: Pt): Pt => [x * view.k + view.x, y * view.k + view.y];
    for (const p of prints) {
      if (p.kind === 'floor') drawFloor(ctx, p, angle, view, dpr, faces);
      else if (p.kind === 'radiate') drawRadiate(ctx, p, angle, view, size, dpr, faces);
      else if (p.kind === 'edge') drawEdge(ctx, p, angle, view, dpr);
      else drawFaces(ctx, p, faces, toPx, dpr);
    }
  }, [view, size, angle, faces, prints]);
  return <canvas ref={ref} data-halftone className={`pointer-events-none absolute inset-0 ${className ?? ''}`} style={{ width: size[0], height: size[1] }} />;
}

function drawFloor(ctx: CanvasRenderingContext2D, p: FloorPrint, angle: number, view: WorldScene['view'], dpr: number, faces: WorldScene['faces']) {
  const proj = project({ angle });
  // The floor's projection is affine: plan (x, y) → o + x·a + y·b. Setting that as the canvas transform lets the dots
  // be drawn in plan units, so each one lands as an ellipse lying on the floor.
  const o = proj(0, 0, 0);
  const ax = proj(1, 0, 0);
  const bx = proj(0, 1, 0);
  const a: Pt = [(ax[0] - o[0]) * view.k, (ax[1] - o[1]) * view.k];
  const b: Pt = [(bx[0] - o[0]) * view.k, (bx[1] - o[1]) * view.k];
  const unit = Math.sqrt(Math.abs(a[0] * b[1] - a[1] * b[0])); // screen px per plan unit, on average
  const step = 2 ** Math.round(Math.log2(p.pitch / unit));
  const [x0, y0, x1, y1] = p.box;

  // Points into buckets three sigmas wide: each lattice point only looks at its own bucket and the eight around it.
  const cell = p.sigma * 3;
  const buckets = new Map<string, FieldPoint[]>();
  for (const q of p.points) {
    const key = `${Math.floor(q.x / cell)},${Math.floor(q.y / cell)}`;
    const list = buckets.get(key);
    if (list) list.push(q);
    else buckets.set(key, [q]);
  }
  const s2 = 2 * p.sigma * p.sigma;
  const field = (x: number, y: number): [number, string | undefined] => {
    let h = 0;
    let best = 0;
    let ink: string | undefined;
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const list = buckets.get(`${cx + i},${cy + j}`);
        if (!list) continue;
        for (const q of list) {
          const d = (q.x - x) ** 2 + (q.y - y) ** 2;
          const e = q.w * Math.exp(-d / s2);
          h += e;
          if (e > best) [best, ink] = [e, q.ink];
        }
      }
    return [1 - Math.exp(-p.gain * h), ink];
  };

  ctx.save();
  ctx.setTransform(dpr * a[0], dpr * a[1], dpr * b[0], dpr * b[1], dpr * (o[0] * view.k + view.x), dpr * (o[1] * view.k + view.y));
  ctx.beginPath();
  ctx.rect(x0, y0, x1 - x0, y1 - y0);
  ctx.clip();
  const r = (p.angle * Math.PI) / 180;
  const [ux, uy] = [Math.cos(r), Math.sin(r)];
  const [vx, vy] = [-uy, ux];
  // The lattice covers the box whatever its angle: walk a square around the box's circle.
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const reach = Math.hypot(x1 - x0, y1 - y0) / 2;
  const n = Math.ceil(reach / step);
  const byInk = new Map<string, Path2D>();
  const pathOf = (ink: string) => {
    let path = byInk.get(ink);
    if (!path) byInk.set(ink, (path = new Path2D()));
    return path;
  };
  const full = step * 0.6;
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const x = mx + i * step * ux + j * step * vx;
      const y = my + i * step * uy + j * step * vy;
      if (x < x0 - step || x > x1 + step || y < y0 - step || y > y1 + step) continue;
      const [v0, hot] = field(x, y);
      const v = Math.max(v0, p.floorTone ?? 0);
      const rad = full * Math.sqrt(v);
      if (rad * unit < 0.45) continue;
      const toned = v0 <= (p.floorTone ?? 0) * 1.6;
      const ink = toned ? (p.toneInk ?? (p.ink === 'hold' ? '#55545C' : p.ink)) : p.ink === 'hold' ? (hot ?? '#55545C') : p.ink;
      addShape(pathOf(ink), p.shape, x, y, rad, step, ux, uy);
    }
  for (const [ink, path] of byInk) {
    ctx.fillStyle = ink;
    ctx.fill(path);
  }
  ctx.restore();

  // The walls stand on the floor: cut them out of it.
  ctx.save();
  ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  for (const { faces: fs } of faces) for (const f of fs) polygon(ctx, f.pts);
  ctx.fill();
  ctx.restore();
}

function drawFaces(ctx: CanvasRenderingContext2D, p: FacePrint, faces: WorldScene['faces'], toPx: (p: Pt) => Pt, dpr: number) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const { wall, faces: fs } of faces) {
    const side = fs.filter((f) => !f.cap);
    if (side.length === 0) continue;
    const path = new Path2D();
    const pts = side.flatMap((f) => f.pts.map(toPx));
    for (const f of side) {
      const q = f.pts.map(toPx);
      path.moveTo(q[0]![0], q[0]![1]);
      for (const pt of q.slice(1)) path.lineTo(pt[0], pt[1]);
      path.closePath();
    }
    // This wall covers whatever was printed behind it.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fill(path);
    ctx.globalCompositeOperation = 'source-over';
    const screen = p.screenOf(wall, toPx);
    if (!screen) continue;
    ctx.save();
    ctx.clip(path);
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    const [bx0, by0, bx1, by1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const r = (screen.angle * Math.PI) / 180;
    const [ux, uy] = [Math.cos(r), Math.sin(r)];
    const [vx, vy] = [-uy, ux];
    const step = screen.pitch;
    // A lattice anchored to the screen's origin, not the wall: neighbouring walls' dots line up.
    const corners: Pt[] = [
      [bx0, by0],
      [bx1, by0],
      [bx0, by1],
      [bx1, by1],
    ];
    const us = corners.map(([x, y]) => (x * ux + y * uy) / step);
    const vs = corners.map(([x, y]) => (x * vx + y * vy) / step);
    const byInk = new Map<string, Path2D>();
    const full = step * 0.62;
    for (let i = Math.floor(Math.min(...us)); i <= Math.ceil(Math.max(...us)); i++)
      for (let j = Math.floor(Math.min(...vs)); j <= Math.ceil(Math.max(...vs)); j++) {
        const x = i * step * ux + j * step * vx;
        const y = i * step * uy + j * step * vy;
        if (x < bx0 - step || x > bx1 + step || y < by0 - step || y > by1 + step) continue;
        const { v, ink } = screen.level(x, y);
        const rad = full * Math.sqrt(Math.min(1, v));
        if (rad < 0.45) continue;
        const key = screen.ink === 'hold' ? (ink ?? '#888') : screen.ink;
        let path2 = byInk.get(key);
        if (!path2) byInk.set(key, (path2 = new Path2D()));
        addShape(path2, screen.shape, x, y, rad, step, ux, uy);
      }
    for (const [ink, path2] of byInk) {
      ctx.fillStyle = ink;
      ctx.fill(path2);
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawRadiate(ctx: CanvasRenderingContext2D, p: RadiatePrint, angle: number, view: WorldScene['view'], size: [number, number], dpr: number, faces: WorldScene['faces']) {
  const proj = project({ angle });
  const o0 = proj(0, 0, 0);
  const ax = proj(1, 0, 0);
  const bx = proj(0, 1, 0);
  // Plan (x, y) → screen: o + x·a + y·b. Inverted, so each screen dot can find the floor under it.
  const a: Pt = [(ax[0] - o0[0]) * view.k, (ax[1] - o0[1]) * view.k];
  const b: Pt = [(bx[0] - o0[0]) * view.k, (bx[1] - o0[1]) * view.k];
  const o: Pt = [o0[0] * view.k + view.x, o0[1] * view.k + view.y];
  const det = a[0] * b[1] - a[1] * b[0];
  const planAt = (sx: number, sy: number): Pt => {
    const dx = sx - o[0];
    const dy = sy - o[1];
    return [(dx * b[1] - dy * b[0]) / det, (a[0] * dy - a[1] * dx) / det];
  };
  const reachMax = Math.max(1, ...p.points.map((q) => p.reach(q.w)));
  const cell = reachMax;
  const buckets = new Map<string, FieldPoint[]>();
  for (const q of p.points) {
    if (q.w <= 0.01) continue;
    const key = `${Math.floor(q.x / cell)},${Math.floor(q.y / cell)}`;
    const list = buckets.get(key);
    if (list) list.push(q);
    else buckets.set(key, [q]);
  }
  const [x0, y0, x1, y1] = p.box;
  const field = (x: number, y: number) => {
    // The hottest point wins, with a little of the rest added: a stretch radiates as itself, and neighbours do not
    // pile up into a solid block at the wall.
    let best = 0;
    let rest = 0;
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const list = buckets.get(`${cx + i},${cy + j}`);
        if (!list) continue;
        for (const q of list) {
          const r = p.reach(q.w);
          const d = Math.hypot(q.x - x, q.y - y);
          if (d >= r) continue;
          const e = q.w * (1 - d / r) ** 1.7;
          if (e > best) [best, rest] = [e, rest + best * 0.15];
          else rest += e * 0.15;
        }
      }
    return Math.min(1, best + rest * 0.5);
  };
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const step = p.pitch;
  // A 45° screen: rows offset by half a step.
  const byInk = new Map<string, Path2D>();
  const rowH = step * Math.SQRT1_2;
  for (let row = 0, y = 0; y <= size[1] + step; row++, y = row * rowH)
    for (let x = row % 2 ? step / 2 : 0; x <= size[0] + step; x += step) {
      const [px, py] = planAt(x, y);
      if (px < x0 || px > x1 || py < y0 || py > y1) continue;
      const v = field(px, py);
      if (v < 0.04) continue;
      if (p.rings && (v * 5) % 1 > 0.52) continue;
      const rad = step * 0.42 * Math.sqrt(v);
      if (rad < 0.5) continue;
      const ink = p.inkAt(v);
      let path = byInk.get(ink);
      if (!path) byInk.set(ink, (path = new Path2D()));
      path.moveTo(x + rad, y);
      path.arc(x, y, rad, 0, TAU);
    }
  for (const [ink, path] of byInk) {
    ctx.fillStyle = ink;
    ctx.fill(path);
  }
  ctx.restore();
  ctx.save();
  ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  for (const { faces: fs } of faces) for (const f of fs) polygon(ctx, f.pts);
  ctx.fill();
  ctx.restore();
}

function drawEdge(ctx: CanvasRenderingContext2D, p: EdgePrint, angle: number, view: WorldScene['view'], dpr: number) {
  const proj = project({ angle });
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.strokeStyle = p.ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const run of p.runs) {
    ctx.lineWidth = 1.2 + 2.6 * run.w;
    ctx.beginPath();
    run.pts.forEach(([x, y, z], i) => {
      const q = proj(x, y, z);
      const sx = q[0] * view.k + view.x;
      const sy = q[1] * view.k + view.y;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
  }
  ctx.restore();
}

function addShape(path: Path2D, shape: Shape, x: number, y: number, rad: number, step: number, ux: number, uy: number) {
  if (shape === 'dot') {
    path.moveTo(x + rad, y);
    path.arc(x, y, rad, 0, TAU);
    return;
  }
  // A square turned with the screen, or a dash along it as long as the lattice step (a line screen).
  const [hu, hv] = shape === 'square' ? [rad * 0.89, rad * 0.89] : [step * 0.5 + 0.2, rad * 0.62];
  const [vx, vy] = [-uy, ux];
  path.moveTo(x - ux * hu - vx * hv, y - uy * hu - vy * hv);
  path.lineTo(x + ux * hu - vx * hv, y + uy * hu - vy * hv);
  path.lineTo(x + ux * hu + vx * hv, y + uy * hu + vy * hv);
  path.lineTo(x - ux * hu + vx * hv, y - uy * hu + vy * hv);
  path.closePath();
}

function polygon(ctx: CanvasRenderingContext2D, pts: readonly Pt[]) {
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (const q of pts.slice(1)) ctx.lineTo(q[0], q[1]);
  ctx.closePath();
}
