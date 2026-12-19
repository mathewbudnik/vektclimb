// The map-first map's heat layer (owner 2026-12-14): one canvas, a halftone on the floor along the busy stretches of wall,
// with the walls cut out of it so the dots sit behind and around them. The heat follows the walls (owner 2026-12-16): it is
// worked out from each wall's footprint in map/wallHeat.ts, a band on the floor in front of each climbing face only (owner's
// pick C2, 2026-12-18: no dots up the faces, no ring round the marks). Lattice (45 degrees, 5.6 px) and ink ramp as
// lab/halftone-map/Halftone.tsx.
// It redraws when the settled view changes and, while the camera moves, from the live camera (map/liveOverlay.ts): every so
// often (at most every LIVE_REDRAW_MS, never more than half the time), and in between the last drawing is carried along by
// the affine map of the floor from the camera it was drawn at to the live one.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { project } from './geometry';
import { coversScreen, floorMatrix, type Cam, type LiveOverlay } from './liveOverlay';
import type { PlacedWall } from './viewWalls';
import type { Pt, View } from './model';
import type { GymHeat } from './wallHeat';

export type HeatPrint = {
  heat: GymHeat;
  /** The ink of a dot of heat `v` (0 to 1). */
  inkAt: (v: number) => string;
  box: [number, number, number, number];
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
  drawFloor(ctx, print, cam.angle, cam.view, size, dpr, painted);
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

/** Adds a polygon to the path, always the same way round: faces drawn opposite ways would cancel out where they overlap. */
function polygon(ctx: CanvasRenderingContext2D, pts: readonly Pt[]) {
  const area = pts.reduce((sum, [x, y], i) => {
    const [u, v] = pts[(i + 1) % pts.length]!;
    return sum + x * v - u * y;
  }, 0);
  const ring = area < 0 ? [...pts].reverse() : pts;
  ctx.moveTo(ring[0]![0], ring[0]![1]);
  for (const q of ring.slice(1)) ctx.lineTo(q[0], q[1]);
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

function drawFloor(ctx: CanvasRenderingContext2D, p: HeatPrint, angle: number, view: View, size: [number, number], dpr: number, painted: PlacedWall[]) {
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
  for (const { faces } of painted) for (const f of faces) if (!f.hidden) polygon(ctx, f.pts);
  ctx.fill();
  ctx.restore();
}
