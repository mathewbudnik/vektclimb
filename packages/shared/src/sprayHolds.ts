// S2: spray wall holds. A hold is a simple polygon on one published photo: 3 to 16 points, each [x, y] in 0..1 of the photo's
// width and height, 4 decimals. Area and crossings are judged in photo pixels (a tall photo would otherwise distort both), after
// rounding. Pure functions only: the worker validates a save with `parseHoldSet`, the phone edits and hit-tests with the rest.
import { z } from 'zod';

export const SPRAY_HOLDS_MAX = 600;
export const SPRAY_HOLD_POINTS_MIN = 3;
export const SPRAY_HOLD_POINTS_MAX = 16;
export const SPRAY_COORD_DECIMALS = 4;
export const SPRAY_HOLD_MIN_AREA_PX = 36;
export const SPRAY_HOLD_MAX_AREA_FRACTION = 0.1;
export const SPRAY_HOLDS_MAX_BYTES = 327_680;
export const SPRAY_HOLD_RING_POINTS = 8;
/** Of the photo's short side. */
export const SPRAY_HOLD_DEFAULT_RADIUS = 0.02;

/** A point as a fraction of the photo, 0..1 on each axis. */
export type Pt = readonly [number, number];
export type PhotoSize = { width: number; height: number };
export type SprayHold = { id: string; points: Pt[] };

/**
 * 3 to 16 pairs of finite numbers (JSON.parse turns 1e999 into Infinity). The 0..1 range is checked after rounding. One plain loop
 * instead of a schema node per number: a 600 x 16 save is 9,600 points, and the Workers Free plan allows 10 ms of CPU a request.
 */
const isPoints = (v: unknown): v is [number, number][] =>
  Array.isArray(v) &&
  v.length >= SPRAY_HOLD_POINTS_MIN &&
  v.length <= SPRAY_HOLD_POINTS_MAX &&
  v.every((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && typeof p[0] === 'number' && typeof p[1] === 'number');
export const SprayHoldSchema = z.strictObject({
  id: z.uuid(),
  points: z.custom<[number, number][]>(isPoints),
});
export const SprayHoldSaveSchema = z.strictObject({
  baseVersion: z.number().int().min(0),
  holds: z.array(SprayHoldSchema).max(SPRAY_HOLDS_MAX),
});
export const SprayHoldSetSchema = z.strictObject({
  photoId: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  version: z.number().int(),
  editable: z.boolean(),
  holds: z.array(SprayHoldSchema),
});
export type SprayHoldSet = z.infer<typeof SprayHoldSetSchema>;

export type HoldProblem = {
  /** Index of the hold in the set, or -1 when the problem is the body as a whole. */
  index: number;
  reason: 'shape' | 'range' | 'duplicate_id' | 'repeat' | 'small' | 'large' | 'crosses' | 'too_many';
};

const SCALE = 10 ** SPRAY_COORD_DECIMALS;
/** To 4 decimals; `-0` becomes `0`. */
export const roundCoord = (n: number): number => Math.round(n * SCALE) / SCALE + 0;
const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

export const toPx = (p: Pt, photo: PhotoSize): Pt => [p[0] * photo.width, p[1] * photo.height];
export const fromPx = (p: Pt, photo: PhotoSize): Pt => [p[0] / photo.width, p[1] / photo.height];

const pxOf = (points: Pt[], photo: PhotoSize): Pt[] => points.map((p) => toPx(p, photo));
const shoelace = (px: Pt[]): number => {
  let sum = 0;
  for (let i = 0, j = px.length - 1; i < px.length; j = i++) sum += px[j]![0] * px[i]![1] - px[i]![0] * px[j]![1];
  return Math.abs(sum) / 2;
};

/** Shoelace, absolute, in square photo pixels. */
export function polygonAreaPx(points: Pt[], photo: PhotoSize): number {
  return shoelace(pxOf(points, photo));
}

const cross = (o: Pt, a: Pt, b: Pt): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const within = (a: number, b: number, v: number): boolean => v >= Math.min(a, b) && v <= Math.max(a, b);
const onSegment = (a: Pt, b: Pt, p: Pt): boolean => within(a[0], b[0], p[0]) && within(a[1], b[1], p[1]);
/** Two closed segments share at least a point. */
function segmentsTouch(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  // Boxes that do not overlap cannot touch: most pairs of edges on a hold end here.
  if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0])) return false;
  if (Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])) return false;
  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  return (d1 === 0 && onSegment(a, b, c)) || (d2 === 0 && onSegment(a, b, d)) || (d3 === 0 && onSegment(c, d, a)) || (d4 === 0 && onSegment(c, d, b));
}

/**
 * Points on the 1e-4 grid, scaled by the photo's pixel size, as whole numbers: x * 1e4 * width is at most 1e4 * 4096 = 4.1e7, a product
 * of two of those is under 1.7e15 and a difference of two under 3.4e15, all below 2^53, so every orientation test below is exact.
 */
const gridOf = (points: Pt[], photo: PhotoSize): Pt[] =>
  points.map((p): Pt => [Math.round(p[0] * SCALE) * photo.width, Math.round(p[1] * SCALE) * photo.height]);

function simplePx(px: Pt[]): boolean {
  const n = px.length;
  if (n < 3) return false;
  // A point repeated apart from its neighbour makes two edges share it, which the edge test below catches; a neighbour repeat is checked here.
  for (let i = 0; i < n; i++) if (px[i]![0] === px[(i + 1) % n]![0] && px[i]![1] === px[(i + 1) % n]![1]) return false;
  for (let i = 0; i < n; i++) {
    const a = px[i]!;
    const b = px[(i + 1) % n]!;
    const c = px[(i + 2) % n]!;
    // Adjacent edges a-b and b-c: collinear and turning back means they overlap.
    if (cross(a, b, c) === 0 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0) return false;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsTouch(a, b, px[j]!, px[(j + 1) % n]!)) return false;
    }
  }
  return true;
}

/** No repeated point, no two non-adjacent edges that touch or cross, and no two adjacent edges that fold back over each other. */
export function isSimplePolygon(points: Pt[], photo: PhotoSize): boolean {
  return simplePx(gridOf(points, photo));
}

/** The first thing wrong with an outline whose coordinates are already rounded, or null. */
export function checkHold(points: Pt[], photo: PhotoSize): Exclude<HoldProblem['reason'], 'shape' | 'duplicate_id' | 'too_many'> | null {
  if (points.some(([x, y]) => !(x >= 0 && x <= 1 && y >= 0 && y <= 1))) return 'range';
  if (points.some((p, i) => {
    const q = points[(i + 1) % points.length]!;
    return p[0] === q[0] && p[1] === q[1];
  })) return 'repeat';
  const area = polygonAreaPx(points, photo);
  if (area < SPRAY_HOLD_MIN_AREA_PX) return 'small';
  if (area > SPRAY_HOLD_MAX_AREA_FRACTION * photo.width * photo.height) return 'large';
  return isSimplePolygon(points, photo) ? null : 'crosses';
}

const bodyProblem = (reason: HoldProblem['reason'], index = -1): { ok: false; problem: HoldProblem } => ({ ok: false, problem: { index, reason } });

/** A save body, checked: schema, then every coordinate rounded, then each hold, then duplicate ids. The first problem wins. */
export function parseHoldSet(raw: unknown, photo: PhotoSize): { ok: true; baseVersion: number; holds: SprayHold[] } | { ok: false; problem: HoldProblem } {
  const parsed = SprayHoldSaveSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.code === 'too_big' && issue.path.length === 1 && issue.path[0] === 'holds') return bodyProblem('too_many');
    const at = issue?.path[0] === 'holds' && typeof issue.path[1] === 'number' ? issue.path[1] : -1;
    return bodyProblem('shape', at);
  }
  const holds: SprayHold[] = parsed.data.holds.map((h) => ({ id: h.id, points: h.points.map(([x, y]): Pt => [roundCoord(x), roundCoord(y)]) }));
  for (let i = 0; i < holds.length; i++) {
    const reason = checkHold(holds[i]!.points, photo);
    if (reason) return bodyProblem(reason, i);
  }
  const seen = new Set<string>();
  for (let i = 0; i < holds.length; i++) {
    if (seen.has(holds[i]!.id)) return bodyProblem('duplicate_id', i);
    seen.add(holds[i]!.id);
  }
  return { ok: true, baseVersion: parsed.data.baseVersion, holds };
}

/** Area centroid, as a fraction of the photo. A flat outline falls back to the mean of its points. */
export function centroid(points: Pt[], photo: PhotoSize): Pt {
  const px = points.map((p) => toPx(p, photo));
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < px.length; i++) {
    const [x1, y1] = px[i]!;
    const [x2, y2] = px[(i + 1) % px.length]!;
    const w = x1 * y2 - x2 * y1;
    a += w;
    cx += (x1 + x2) * w;
    cy += (y1 + y2) * w;
  }
  if (Math.abs(a) < 1e-9) return [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length];
  return fromPx([cx / (3 * a), cy / (3 * a)], photo);
}

/** [minX, minY, maxX, maxY], as fractions of the photo. */
export function boundsOf(points: Pt[]): [number, number, number, number] {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Even-odd, in pixels. */
export function pointInPolygon(p: Pt, points: Pt[], photo: PhotoSize): boolean {
  const [x, y] = toPx(p, photo);
  const px = points.map((q) => toPx(q, photo));
  let inside = false;
  for (let i = 0, j = px.length - 1; i < px.length; j = i++) {
    const [xi, yi] = px[i]!;
    const [xj, yj] = px[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function distanceToOutlinePx(p: Pt, points: Pt[], photo: PhotoSize): number {
  const [x, y] = toPx(p, photo);
  let best = Infinity;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = toPx(points[i]!, photo);
    const [x2, y2] = toPx(points[(i + 1) % points.length]!, photo);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / len2));
    best = Math.min(best, Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)));
  }
  return best;
}

/** The hold a tap at `p` means: inside → the smallest-area hold containing it; else the nearest outline within `tolerancePx`; else null. */
export function holdAt(holds: SprayHold[], p: Pt, photo: PhotoSize, tolerancePx: number): SprayHold | null {
  let inner: SprayHold | null = null;
  let innerArea = Infinity;
  let near: SprayHold | null = null;
  let nearDist = tolerancePx;
  for (const h of holds) {
    if (pointInPolygon(p, h.points, photo)) {
      const area = polygonAreaPx(h.points, photo);
      if (area < innerArea) {
        inner = h;
        innerArea = area;
      }
    } else {
      const d = distanceToOutlinePx(p, h.points, photo);
      if (d <= nearDist) {
        near = h;
        nearDist = d;
      }
    }
  }
  return inner ?? near;
}

/** A round outline of `n` points about `center`, built in pixels (so it is round on screen on any photo), clamped into 0..1 and rounded. */
export function ringAt(center: Pt, radiusPx: number, photo: PhotoSize, n: number = SPRAY_HOLD_RING_POINTS): Pt[] {
  const [cx, cy] = toPx(center, photo);
  return Array.from({ length: n }, (_, i): Pt => {
    const a = (2 * Math.PI * i) / n - Math.PI / 2;
    const x = Math.min(photo.width, Math.max(0, cx + radiusPx * Math.cos(a)));
    const y = Math.min(photo.height, Math.max(0, cy + radiusPx * Math.sin(a)));
    return [roundCoord(x / photo.width), roundCoord(y / photo.height)];
  });
}

/** The outline grown (factor > 1) or shrunk about its centroid, each coordinate clamped into 0..1 and rounded. */
export function scaleAbout(points: Pt[], factor: number, photo: PhotoSize): Pt[] {
  const [cx, cy] = toPx(centroid(points, photo), photo);
  return points.map((p): Pt => {
    const [x, y] = toPx(p, photo);
    return [roundCoord(clamp01((cx + (x - cx) * factor) / photo.width)), roundCoord(clamp01((cy + (y - cy) * factor) / photo.height))];
  });
}

/** The whole outline moved by (dx, dy) as fractions of the photo, held back so every point stays in 0..1. */
export function moveBy(points: Pt[], dx: number, dy: number): Pt[] {
  const [minX, minY, maxX, maxY] = boundsOf(points);
  const sx = Math.min(1 - maxX, Math.max(-minX, dx));
  const sy = Math.min(1 - maxY, Math.max(-minY, dy));
  return points.map((p): Pt => [roundCoord(clamp01(p[0] + sx)), roundCoord(clamp01(p[1] + sy))]);
}
