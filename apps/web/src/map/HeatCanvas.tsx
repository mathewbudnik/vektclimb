// The map-first map's heat layer (owner 2026-12-14): one canvas, a halftone on the floor along the busy stretches of wall,
// with the walls cut out of it so the dots sit behind and around them. The heat follows the walls (owner 2026-12-16): it is
// worked out from each wall's footprint in map/wallHeat.ts, spreads along the wall and fades within about a wall height of it,
// and in the `face` style climbs the wall faces too. Lattice (45 degrees, 5.6 px) and ink ramp as lab/halftone-map/Halftone.tsx.
// It redraws when the settled view changes and, while the camera moves, from the live camera (map/liveOverlay.ts): every so
// often (at most every LIVE_REDRAW_MS, never more than half the time), and in between the last drawing is carried along by
// the affine map of the floor from the camera it was drawn at to the live one. The face dots and the close-in halo of dots round each
// busy mark are printed wall by wall in paint order, so a wall in front covers one behind.
import { wallParts } from '@vekt/geometry';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { project } from './geometry';
import { coversScreen, floorMatrix, type Anchor, type Cam, type LiveOverlay } from './liveOverlay';
import type { PlacedWall } from './viewWalls';
import type { Pt, View } from './model';
import { edgeHeatAt, faceHeat, type GymHeat, type HeatStyle } from './wallHeat';

/** A mark close in: its plan point and height (projected at whatever camera draws) and its heat. */
export type HaloMark = { wallId: string; p: Anchor; w: number };

export type HeatPrint = {
  heat: GymHeat;
  style: HeatStyle;
  /** The ink of a dot of heat `v` (0 to 1). */
  inkAt: (v: number) => string;
  box: [number, number, number, number];
  /** Close in: a ring of dots round each busy mark. Left out at the gym view. */
  halo: { marks: HaloMark[]; markD: number; ink: string } | null;
};

const TAU = Math.PI * 2;
const PITCH = 5.6;
/** The lattice: rows half a pitch apart on the slant, every other row offset by half a pitch. */
const ROW_H = PITCH * Math.SQRT1_2;

/**
 * How far the canvas reaches past each edge of the screen: while the map moves, the last drawing is carried by a
 * transform until the next redraw, and this keeps its edge off screen in between.
 */
const PAD = 72;

/** Draws the whole heat for one camera into the canvas, which keeps its backing store while its size is the same. */
function drawHeat(cv: HTMLCanvasElement, cam: Cam, size: [number, number], painted: PlacedWall[], print: HeatPrint) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const [w, h] = [Math.round((size[0] + 2 * PAD) * dpr), Math.round((size[1] + 2 * PAD) * dpr)];
  if (cv.width !== w) cv.width = w;
  if (cv.height !== h) cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  const faces = painted.map((p) => ({ wall: p.wall, faces: p.faces.filter((f) => !f.hidden) }));
  drawFloor(ctx, print, cam.angle, cam.view, size, dpr, faces);
  drawWalls(ctx, print, cam, dpr, faces);
}

/**
 * While the camera moves the heat is redrawn at most this often (and never for more than half the time): a redraw also
 * sends the whole canvas to the compositor again, which costs as much as drawing it. In between, the last drawing is
 * carried by the floor's affine map, which is exact for the floor's dots and close for the faces.
 */
const LIVE_REDRAW_MS = 120;
const DUTY = 0.5;

export function HeatCanvas({ view, size, angle, painted, print, live }: { view: View; size: [number, number]; angle: number; painted: PlacedWall[]; print: HeatPrint; live?: LiveOverlay }) {
  const ref = useRef<HTMLCanvasElement>(null);
  /** The camera the canvas was last drawn at, and how long that took. */
  const last = useRef<{ cam: Cam; ms: number; end: number } | null>(null);
  const args = useRef({ size, print });
  args.current = { size, print };
  useLayoutEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const cam = { view, angle };
    const t0 = performance.now();
    drawHeat(cv, cam, size, painted, print);
    const end = performance.now();
    last.current = { cam, ms: end - t0, end };
    cv.style.transform = '';
  }, [view, size, angle, painted, print]);
  useEffect(() => {
    if (!live) return;
    return live.subscribe(({ cam, painted: now }) => {
      const cv = ref.current;
      const l = last.current;
      if (!cv || !l) return;
      const t = performance.now();
      const m = floorMatrix(l.cam, cam);
      // Redraw every so often, and at once if the carried drawing's edge would come on screen (a fast pan or a pinch out).
      if (t - l.end >= Math.max(LIVE_REDRAW_MS, l.ms / DUTY - l.ms) || !coversScreen(m, args.current.size, PAD)) {
        drawHeat(cv, cam, args.current.size, now(), args.current.print);
        const end = performance.now();
        last.current = { cam, ms: end - t, end };
        cv.style.transform = '';
      } else {
        const [a, b, c, d, e, f] = m;
        cv.style.transform = `matrix(${a}, ${b}, ${c}, ${d}, ${e}, ${f})`;
      }
    });
  }, [live]);
  return <canvas ref={ref} data-heat-canvas className="pointer-events-none absolute" style={{ left: -PAD, top: -PAD, width: size[0] + 2 * PAD, height: size[1] + 2 * PAD, transformOrigin: `${PAD}px ${PAD}px` }} />;
}

type Faced = { wall: PlacedWall['wall']; faces: PlacedWall['faces'] }[];

function polygon(ctx: CanvasRenderingContext2D, pts: readonly Pt[]) {
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (const q of pts.slice(1)) ctx.lineTo(q[0], q[1]);
  ctx.closePath();
}

/** Adds a dot of heat `v` at (x, y) to its ink's path. */
function dot(byInk: Map<string, Path2D>, inkAt: (v: number) => string, x: number, y: number, v: number) {
  if (v < 0.04) return;
  const rad = PITCH * 0.42 * Math.sqrt(v);
  if (rad < 0.5) return;
  const ink = inkAt(v);
  let path = byInk.get(ink);
  if (!path) byInk.set(ink, (path = new Path2D()));
  path.moveTo(x + rad, y);
  path.arc(x, y, rad, 0, TAU);
}

function fillInks(ctx: CanvasRenderingContext2D, byInk: Map<string, Path2D>) {
  for (const [ink, path] of byInk) {
    ctx.fillStyle = ink;
    ctx.fill(path);
  }
}

/** Every lattice point in the screen box (CSS px), the same lattice the whole canvas uses. */
function lattice(x0: number, y0: number, x1: number, y1: number, visit: (x: number, y: number) => void) {
  // Anchored to the screen's corner whatever the range, so the dots don't shift as the range grows past it.
  for (let row = Math.ceil(y0 / ROW_H); row * ROW_H <= y1; row++) {
    const off = Math.abs(row) % 2 ? PITCH / 2 : 0;
    for (let x = off + Math.ceil((x0 - off) / PITCH) * PITCH; x <= x1; x += PITCH) visit(x, row * ROW_H);
  }
}

function drawFloor(ctx: CanvasRenderingContext2D, p: HeatPrint, angle: number, view: View, size: [number, number], dpr: number, faces: Faced) {
  const proj = project({ angle });
  const o0 = proj(0, 0, 0);
  const ax = proj(1, 0, 0);
  const bx = proj(0, 1, 0);
  // Plan (x, y) → screen: o + x·a + y·b. Inverted, so each screen dot can find the floor under it.
  const a: Pt = [(ax[0] - o0[0]) * view.k, (ax[1] - o0[1]) * view.k];
  const b: Pt = [(bx[0] - o0[0]) * view.k, (bx[1] - o0[1]) * view.k];
  const o: Pt = [o0[0] * view.k + view.x, o0[1] * view.k + view.y];
  const det = a[0] * b[1] - a[1] * b[0];
  const [x0, y0, x1, y1] = p.box;
  const byInk = new Map<string, Path2D>();
  lattice(-PAD, -PAD, size[0] + PAD + PITCH, size[1] + PAD + PITCH, (x, y) => {
    const dx = x - o[0];
    const dy = y - o[1];
    const px = (dx * b[1] - dy * b[0]) / det;
    const py = (a[0] * dy - a[1] * dx) / det;
    if (px < x0 || px > x1 || py < y0 || py > y1) return;
    dot(byInk, p.inkAt, x, y, p.heat.field(px, py));
  });
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, dpr * PAD, dpr * PAD);
  fillInks(ctx, byInk);
  ctx.restore();
  // The walls stand on the floor: cut them out of it.
  ctx.save();
  ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * (view.x + PAD), dpr * (view.y + PAD));
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  for (const { faces: fs } of faces) for (const f of fs) polygon(ctx, f.pts);
  ctx.fill();
  ctx.restore();
}

/** A block's side face: its key is `part.edge` (a rib's pieces end in a letter). */
const BLOCK_SIDE = /^(\d+)\.(\d+)$/;

/**
 * Wall by wall in paint order: the wall covers whatever was printed behind it, then (`face` style) its busy stretches print
 * up its side faces, and (close in) the halo of dots round each busy mark.
 */
function drawWalls(ctx: CanvasRenderingContext2D, p: HeatPrint, cam: Cam, dpr: number, faces: Faced) {
  const { view } = cam;
  const toPx = ([x, y]: Pt): Pt => [x * view.k + view.x, y * view.k + view.y];
  const proj = project({ angle: cam.angle });
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, dpr * PAD, dpr * PAD);
  for (const { wall, faces: fs } of faces) {
    if (fs.length === 0) continue;
    const whole = new Path2D();
    const sides = new Path2D();
    for (const f of fs) {
      const q = f.pts.map(toPx);
      for (const path of f.cap ? [whole] : [whole, sides]) {
        path.moveTo(q[0]![0], q[0]![1]);
        for (const pt of q.slice(1)) path.lineTo(pt[0], pt[1]);
        path.closePath();
      }
    }
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fill(whole);
    ctx.globalCompositeOperation = 'source-over';
    const edges = p.style === 'face' ? p.heat.edges.get(wall.id) : undefined;
    const pins = (p.halo?.marks.filter((q) => q.wallId === wall.id) ?? []).map((q) => ({ at: toPx(proj(...q.p)), w: q.w }));
    if (!edges && pins.length === 0) continue;
    ctx.save();
    ctx.clip(sides);
    if (edges) printFaces(ctx, p, wall, fs, edges, toPx);
    if (pins.length > 0) printHalo(ctx, p.halo!, fs, pins, toPx);
    ctx.restore();
  }
  ctx.restore();
}

/** The heat up a wall's block side faces: each lattice dot finds how far along the face's floor edge it is and how high. */
function printFaces(ctx: CanvasRenderingContext2D, p: HeatPrint, wall: PlacedWall['wall'], fs: PlacedWall['faces'], edges: Map<string, number[]>, toPx: (q: Pt) => Pt) {
  const parts = wallParts(wall);
  const byInk = new Map<string, Path2D>();
  for (const f of fs) {
    if (f.cap) continue;
    const m = BLOCK_SIDE.exec(f.key);
    const hs = m ? edges.get(f.key) : undefined;
    if (!m || !hs || parts[Number(m[1])]?.kind !== 'block' || Math.max(...hs) <= 0.04) continue;
    // A block side is [floor a, floor b, top b, top a]: screen = A + t·(B − A) + u·(top A − A).
    const [A, B, , T] = f.pts.map(toPx) as [Pt, Pt, Pt, Pt];
    const e: Pt = [B[0] - A[0], B[1] - A[1]];
    const g: Pt = [T[0] - A[0], T[1] - A[1]];
    const det = e[0] * g[1] - e[1] * g[0];
    if (Math.abs(det) < 1e-6) continue;
    const xs = [A[0], B[0], T[0], B[0] + g[0]];
    const ys = [A[1], B[1], T[1], B[1] + g[1]];
    // A dot centred just off the face still prints its part on the face (the clip trims the rest), so the floor's dots
    // and the face's meet without a dashed gap along the wall's foot.
    const mt = PITCH / 2 / Math.hypot(e[0], e[1]);
    const mu = PITCH / 2 / Math.hypot(g[0], g[1]);
    lattice(Math.min(...xs) - PITCH, Math.min(...ys) - PITCH, Math.max(...xs) + PITCH, Math.max(...ys) + PITCH, (x, y) => {
      const dx = x - A[0];
      const dy = y - A[1];
      const t = (dx * g[1] - dy * g[0]) / det;
      const u = (e[0] * dy - e[1] * dx) / det;
      if (t < -mt || t > 1 + mt || u < -mu || u > 1 + mu) return;
      dot(byInk, p.inkAt, x, y, faceHeat(edgeHeatAt(hs, t), Math.max(0, u)));
    });
  }
  fillInks(ctx, byInk);
}

/** Close in: a halftone ring round each busy mark, on its wall's side faces (lab HalftoneMap.tsx `halo` + Halftone.tsx `drawFaces`). */
function printHalo(ctx: CanvasRenderingContext2D, halo: NonNullable<HeatPrint['halo']>, fs: PlacedWall['faces'], pins: { at: Pt; w: number }[], toPx: (q: Pt) => Pt) {
  const step = 3.8;
  const [ux, uy] = [Math.SQRT1_2, Math.SQRT1_2];
  const [vx, vy] = [-uy, ux];
  const m = halo.markD / 2;
  const pts = fs.filter((f) => !f.cap).flatMap((f) => f.pts.map(toPx));
  if (pts.length === 0) return;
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
}
