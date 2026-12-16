// The map camera, as pure maths. The camera looks at a plan point (cx, cy) that sits at the middle
// of the screen; `k` is the zoom and `angle` the turn. Plan space does not move when the map turns,
// so a turn, a zoom and a pan all compose without drift.
import { projector, type View3 } from '@vekt/geometry';
import { gymInfo, isGymSlug } from '@vekt/shared';
import { planAt, type Box, type Pt, type View } from './model';

export type Camera = { cx: number; cy: number; k: number; angle: number };

export const SNAP = Math.PI / 4;
/** The angle the map opens at, and the compass returns to. */
export const DEFAULT_ANGLE = Math.PI / 4;

/** A gym's opening angle: the default turned by its `mapTurns` (45° steps clockwise). Unknown gyms open at the default. */
export const openingAngle = (slug: string): number => (isGymSlug(slug) ? DEFAULT_ANGLE + gymInfo(slug).mapTurns * SNAP : DEFAULT_ANGLE);
/** Zoom stops once one wall of this many plan units fills the short side of the screen. */
const WALL_UNITS = 60;

/**
 * How close the camera is, in three named levels, from its zoom against the smallest zoom (the whole gym fits).
 * `zone`: climb marks open, from 2.4 times the fitting zoom (the zoom a tap on a zone's name lands on is 2.5).
 * `wall`: from the middle of the way there on a log scale (the square root of 2.4, about 1.55); `gym`: anything wider.
 */
export type ZoomLevel = 'gym' | 'wall' | 'zone';
export const ZONE_ZOOM = 2.4;
export const WALL_ZOOM = Math.sqrt(ZONE_ZOOM);
export function zoomLevel(k: number, minK: number): ZoomLevel {
  if (!(minK > 0)) return 'gym';
  if (k >= minK * ZONE_ZOOM) return 'zone';
  return k >= minK * WALL_ZOOM ? 'wall' : 'gym';
}

/** The nearest multiple of 45°. */
export const snapAngle = (a: number): number => Math.round(a / SNAP) * SNAP + 0;

/** `a` shifted by whole turns to the equivalent angle nearest `to`, so a tween takes the short way round. */
export const nearestTurn = (a: number, to: number): number => a - Math.round((a - to) / (2 * Math.PI)) * 2 * Math.PI;

/** The translate and scale that draw this camera on a screen of this size. */
export function viewOf(c: Camera, screen: [number, number]): View {
  const [px, py] = projector({ angle: c.angle })(c.cx, c.cy);
  return { k: c.k, x: screen[0] / 2 - px * c.k, y: screen[1] / 2 - py * c.k };
}

/** The camera that draws this view at this angle. */
export function cameraOf(v: View, angle: number, screen: [number, number]): Camera {
  const [cx, cy] = planAt([(screen[0] / 2 - v.x) / v.k, (screen[1] / 2 - v.y) / v.k], angle);
  return { cx, cy, k: v.k, angle };
}

/** The plan point under a screen point. */
export function planUnder(c: Camera, screen: [number, number], p: Pt): Pt {
  const v = viewOf(c, screen);
  return planAt([(p[0] - v.x) / v.k, (p[1] - v.y) / v.k], c.angle);
}

/** The camera at zoom `k` and `angle` that draws plan point `plan` at screen point `at`: pan, pinch and twist in one. */
export function hold(screen: [number, number], plan: Pt, at: Pt, k: number, angle: number): Camera {
  const [qx, qy] = projector({ angle })(plan[0], plan[1]);
  return cameraOf({ k, x: at[0] - qx * k, y: at[1] - qy * k }, angle, screen);
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Zoom runs from the gym fitting the screen (`limits.min` overrides that) to one 60-unit wall
 * filling the short side. The middle of the screen stays inside the world box, so the gym can
 * never be panned off. `world` is the projected world box at `c.angle`.
 */
export function clampCamera(c: Camera, world: Box, screen: [number, number], limits: { min?: number; max?: number } = {}): Camera {
  const fit = Math.min(screen[0] / (world[2] - world[0]), screen[1] / (world[3] - world[1]));
  const min = limits.min ?? fit;
  const max = Math.max(min, limits.max ?? Math.min(screen[0], screen[1]) / WALL_UNITS);
  const k = clamp(c.k, min, max);
  const [px, py] = projector({ angle: c.angle })(c.cx, c.cy);
  const x = clamp(px, world[0], world[2]);
  const y = clamp(py, world[1], world[3]);
  if (x === px && y === py) return k === c.k ? c : { ...c, k };
  const [cx, cy] = planAt([x, y], c.angle);
  return { cx, cy, k, angle: c.angle };
}

/** The camera that frames a plan polygon in a screen, `pad` px clear on every side. */
export function fitTo(plan: Pt[], view: View3, screen: [number, number], pad: number): Camera {
  const proj = projector(view);
  const p = plan.map(([x, y]) => proj(x, y));
  const x0 = Math.min(...p.map((q) => q[0]));
  const x1 = Math.max(...p.map((q) => q[0]));
  const y0 = Math.min(...p.map((q) => q[1]));
  const y1 = Math.max(...p.map((q) => q[1]));
  const k = Math.min((screen[0] - 2 * pad) / Math.max(x1 - x0, 1e-6), (screen[1] - 2 * pad) / Math.max(y1 - y0, 1e-6));
  const [cx, cy] = planAt([(x0 + x1) / 2, (y0 + y1) / 2], view.angle);
  return { cx, cy, k, angle: view.angle };
}

/**
 * A pinch turns the map once its fingers have twisted this far (about 6°), so a plain zoom stays level. It was 14°,
 * which read as the map being slow to answer a twist (owner 2026-12-12).
 */
export const TWIST_GATE = 0.1;

/** How far a pinch's total twist turns the map: nothing inside the gate, then degree for degree, so engaging never jumps. */
export const twistPast = (total: number): number => (Math.abs(total) <= TWIST_GATE ? 0 : total - Math.sign(total) * TWIST_GATE);

const wrapPi = (d: number) => d - Math.round(d / (2 * Math.PI)) * 2 * Math.PI;

/** Two fingers on the map: how far apart they are, the point between them, the angle of the line through them, the twist so far and how much of it the map has taken. */
export type Pinch = { d: number; mid: Pt; a: number; twist: number; turned: number };

/** The pinch that starts with fingers at `a` and `b`. */
export const pinchOf = (a: Pt, b: Pt): Pinch => ({ d: Math.hypot(a[0] - b[0], a[1] - b[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], a: Math.atan2(b[1] - a[1], b[0] - a[0]), twist: 0, turned: 0 });

/**
 * The fingers moved to `a` and `b`. The plan point that was between them stays between them (so the map pans with
 * them and zooms toward them), the zoom follows how far they spread, and the map turns with their twist, any number
 * of times round.
 */
export function pinchStep(c: Camera, screen: [number, number], last: Pinch, a: Pt, b: Pt): { camera: Camera; pinch: Pinch } {
  const now = pinchOf(a, b);
  const twist = last.twist + wrapPi(now.a - last.a);
  const turned = twistPast(twist);
  const k = last.d > 0 && now.d > 0 ? c.k * (now.d / last.d) : c.k;
  return { camera: hold(screen, planUnder(c, screen, last.mid), now.mid, k, c.angle + turned - last.turned), pinch: { ...now, twist, turned } };
}

/** The finger's speed in px/ms over the last 100 ms before `now`; zero if it was resting. */
export function flingVelocity(samples: { t: number; p: Pt }[], now: number): Pt {
  const recent = samples.filter((s) => now - s.t <= 100);
  if (recent.length < 2) return [0, 0];
  const a = recent[0]!;
  const b = recent[recent.length - 1]!;
  const dt = b.t - a.t;
  return dt > 0 ? [(b.p[0] - a.p[0]) / dt, (b.p[1] - a.p[1]) / dt] : [0, 0];
}

/**
 * The camera along a glide from `a` to `b` (owner 2026-12-15: a tapped zone "snapped"; a linear zoom on the house spring did
 * 80 % of a 6x zoom in the first 80 ms). The zoom runs on a log scale, the same ratio each step, about the one plan point that
 * stays put on screen, so the map zooms into where it is going instead of sliding and zooming at once. A turn, or a glide that
 * hardly zooms, runs straight.
 */
export function glidePath(a: Camera, b: Camera): (u: number) => Camera {
  const r = a.k / b.k;
  const straight = (u: number): Camera => ({ cx: a.cx + (b.cx - a.cx) * u, cy: a.cy + (b.cy - a.cy) * u, k: a.k + (b.k - a.k) * u, angle: a.angle + (b.angle - a.angle) * u });
  if (a.angle !== b.angle || Math.abs(1 - r) < 0.05) return straight;
  const P: Pt = [(b.cx - r * a.cx) / (1 - r), (b.cy - r * a.cy) / (1 - r)];
  return (u) => {
    if (u <= 0) return a;
    const k = a.k * (b.k / a.k) ** u;
    return { cx: P[0] - (P[0] - a.cx) * (a.k / k), cy: P[1] - (P[1] - a.cy) * (a.k / k), k, angle: a.angle };
  };
}

/** A critically damped spring (no overshoot, as iOS's default): eases in, a quarter of the way at 100 ms of 600, 80 % by 300 ms, settles softly. */
const GLIDE_A = 6;
const GLIDE_END = 1 - (1 + GLIDE_A) * Math.exp(-GLIDE_A);
export const glideEase = (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : (1 - (1 + GLIDE_A * p) * Math.exp(-GLIDE_A * p)) / GLIDE_END);
/** How long a glide to a zone, or home, takes, s. */
export const GLIDE_S = 0.6;
