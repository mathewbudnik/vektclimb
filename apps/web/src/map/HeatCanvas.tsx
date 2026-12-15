// The map-first map's heat layer (owner 2026-12-14): one canvas, a halftone that radiates across the floor from the busy
// stretches, with the walls cut out of it so the dots sit behind and around them. Copied from lab/halftone-map/Halftone.tsx
// (`drawRadiate`, `drawFaces`) and the `halo` print in HalftoneMap.tsx: same lattice (45 degrees, 5.6 px), same reach, same ink
// ramp. It redraws when the settled view changes, not per frame (the overlay is not drawn while the camera turns), and the
// close-in halo of dots round each busy mark is printed on the wall faces in paint order, so a wall in front covers one behind.
import { useLayoutEffect, useRef } from 'react';
import { project } from './geometry';
import type { PlacedWall } from './viewWalls';
import type { Pt, View } from './model';

/** A point of the field: where a climb stands on the floor (plan units) and its heat, 0 to 1. */
export type HeatPoint = { x: number; y: number; w: number };
/** A mark close in: where it is on screen and its heat. */
export type HaloMark = { wallId: string; at: Pt; w: number };

export type HeatPrint = {
  points: HeatPoint[];
  /** The ink of a dot of heat `v` (0 to 1). */
  inkAt: (v: number) => string;
  box: [number, number, number, number];
  /** Close in: a ring of dots round each busy mark. Left out at the gym view. */
  halo: { marks: HaloMark[]; markD: number; ink: string } | null;
};

const TAU = Math.PI * 2;
const PITCH = 5.6;
/** A cold stretch throws nothing; the hottest throws about two and a half wall heights (walls are 40 units tall). */
const reach = (w: number) => 8 + 95 * w ** 1.1;

export function HeatCanvas({ view, size, angle, painted, print }: { view: View; size: [number, number]; angle: number; painted: PlacedWall[]; print: HeatPrint }) {
  const ref = useRef<HTMLCanvasElement>(null);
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
    const faces = painted.map((p) => ({ wallId: p.wall.id, faces: p.faces.filter((f) => !f.hidden) }));
    drawRadiate(ctx, print, angle, view, size, dpr, faces);
    if (print.halo) drawHalo(ctx, print.halo, view, dpr, faces);
  }, [view, size, angle, painted, print]);
  return <canvas ref={ref} data-heat-canvas className="pointer-events-none absolute inset-0" style={{ width: size[0], height: size[1] }} />;
}

type Faced = { wallId: string; faces: PlacedWall['faces'] }[];

function polygon(ctx: CanvasRenderingContext2D, pts: readonly Pt[]) {
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (const q of pts.slice(1)) ctx.lineTo(q[0], q[1]);
  ctx.closePath();
}

function drawRadiate(ctx: CanvasRenderingContext2D, p: HeatPrint, angle: number, view: View, size: [number, number], dpr: number, faces: Faced) {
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
  const cell = Math.max(1, ...p.points.map((q) => reach(q.w)));
  const buckets = new Map<string, HeatPoint[]>();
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
          const r = reach(q.w);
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
  const step = PITCH;
  // A 45° screen: rows offset by half a step.
  const byInk = new Map<string, Path2D>();
  const rowH = step * Math.SQRT1_2;
  for (let row = 0, y = 0; y <= size[1] + step; row++, y = row * rowH)
    for (let x = row % 2 ? step / 2 : 0; x <= size[0] + step; x += step) {
      const [px, py] = planAt(x, y);
      if (px < x0 || px > x1 || py < y0 || py > y1) continue;
      const v = field(px, py);
      if (v < 0.04) continue;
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
  // The walls stand on the floor: cut them out of it.
  ctx.save();
  ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  for (const { faces: fs } of faces) for (const f of fs) polygon(ctx, f.pts);
  ctx.fill();
  ctx.restore();
}

/** Close in: a halftone ring round each busy mark, printed on its wall's side faces (lab HalftoneMap.tsx `halo` + Halftone.tsx `drawFaces`). */
function drawHalo(ctx: CanvasRenderingContext2D, halo: NonNullable<HeatPrint['halo']>, view: View, dpr: number, faces: Faced) {
  const toPx = ([x, y]: Pt): Pt => [x * view.k + view.x, y * view.k + view.y];
  const step = 3.8;
  const [ux, uy] = [Math.SQRT1_2, Math.SQRT1_2];
  const [vx, vy] = [-uy, ux];
  const m = halo.markD / 2;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const { wallId, faces: fs } of faces) {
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
    const pins = halo.marks.filter((q) => q.wallId === wallId);
    if (pins.length === 0) continue;
    ctx.save();
    ctx.clip(path);
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    const [bx0, by0, bx1, by1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    // A lattice anchored to the screen's origin, not the wall: neighbouring walls' dots line up.
    const corners: Pt[] = [
      [bx0, by0],
      [bx1, by0],
      [bx0, by1],
      [bx1, by1],
    ];
    const us = corners.map(([x, y]) => (x * ux + y * uy) / step);
    const vs = corners.map(([x, y]) => (x * vx + y * vy) / step);
    const full = step * 0.62;
    const dots = new Path2D();
    for (let i = Math.floor(Math.min(...us)); i <= Math.ceil(Math.max(...us)); i++)
      for (let j = Math.floor(Math.min(...vs)); j <= Math.ceil(Math.max(...vs)); j++) {
        const x = i * step * ux + j * step * vx;
        const y = i * step * uy + j * step * vy;
        if (x < bx0 - step || x > bx1 + step || y < by0 - step || y > by1 + step) continue;
        let best = 0;
        for (const q of pins) {
          // From the mark's edge outward: a ring of dots a quarter to most of a mark wide.
          const r = m + halo.markD * (0.2 + 0.55 * q.w);
          const dd = Math.hypot(q.at[0] - x, q.at[1] - y);
          if (dd < r) best = Math.max(best, (0.2 + 0.6 * q.w) * Math.min(1, 0.3 + (r - dd) / (r - m)));
        }
        const rad = full * Math.sqrt(Math.min(1, best));
        if (rad < 0.45) continue;
        dots.moveTo(x + rad, y);
        dots.arc(x, y, rad, 0, TAU);
      }
    ctx.fillStyle = halo.ink;
    ctx.fill(dots);
    ctx.restore();
  }
  ctx.restore();
}
