// The model answers a tap with three logit masks of the square it read. This picks the hold among them and traces its outline.
// Pure: everything is in mask pixels (MASK_SIDE across the square the model saw).
import { SPRAY_HOLD_POINTS_MAX } from '@vekt/shared';

/** The side of the masks the model answers with. */
export const MASK_SIDE = 256;

type XY = [number, number];

export type MaskQuery = {
  /** Three MASK_SIDE × MASK_SIDE masks, one after another; above 0 is inside. */
  logits: Float32Array;
  scores: ArrayLike<number>;
  tap: XY;
  /** How much of the mask covers the photo (the rest is padding). */
  used: [number, number];
  /** The area of the round outline a tap drops, and the largest area a hold may have. Both in mask px². */
  ringArea: number;
  maxArea: number;
  /** Sides where the photo goes on past the piece that was read: a shape touching one is cut off. */
  open: { left: boolean; top: boolean; right: boolean; bottom: boolean };
};

/** An answer smaller than this share of the round outline is a bolt, not a hold. */
const BOLT_SHARE = 0.05;
/** A larger answer replaces a bolt only if it is this much bigger and scores no more than BOLT_SCORE_GAP below it. */
const BOLT_GROWTH = 3;
const BOLT_SCORE_GAP = 0.15;
/** A tap on bare wall gets a poor score, the whole wall, or a ragged shape; holds in the spike scored 0.9 and up. */
const MIN_SCORE = 0.85;
/** The shape's area as a share of the area of the band stretched round it. */
const MIN_SOLIDITY = 0.7;
/** The masks are traced at twice their size, smoothing the edges. */
const UP = 2;
const SIDE = MASK_SIDE * UP;
const EPSILON_START = 1.2;
const EPSILON_STEP = 1.25;

type Shape = { pixels: Uint8Array; area: number; score: number };

/** Mask k at twice its size (bilinear), cut to the photo and thresholded. */
function upsample(q: MaskQuery, k: number, w: number, h: number): Uint8Array {
  const base = k * MASK_SIDE * MASK_SIDE;
  const at = (x: number, y: number) => q.logits[base + Math.min(MASK_SIDE - 1, Math.max(0, y)) * MASK_SIDE + Math.min(MASK_SIDE - 1, Math.max(0, x))]!;
  const out = new Uint8Array(SIDE * SIDE);
  for (let y = 0; y < h; y++) {
    const sy = (y + 0.5) / UP - 0.5;
    const y0 = Math.floor(sy);
    const fy = sy - y0;
    for (let x = 0; x < w; x++) {
      const sx = (x + 0.5) / UP - 0.5;
      const x0 = Math.floor(sx);
      const fx = sx - x0;
      const v = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
      if (v > 0) out[y * SIDE + x] = 1;
    }
  }
  return out;
}

/** The connected piece under the tap, or the largest piece when the tap itself is just outside the shape. */
function piece(mask: Uint8Array, tap: XY): { pixels: Uint8Array; area: number } | null {
  const seen = new Uint8Array(mask.length);
  const fill = (start: number): number[] => {
    const found = [start];
    seen[start] = 1;
    for (let n = 0; n < found.length; n++) {
      const i = found[n]!;
      const x = i % SIDE;
      for (const j of [x > 0 ? i - 1 : -1, x < SIDE - 1 ? i + 1 : -1, i - SIDE, i + SIDE]) {
        if (j >= 0 && j < mask.length && mask[j] === 1 && seen[j] === 0) {
          seen[j] = 1;
          found.push(j);
        }
      }
    }
    return found;
  };
  const tapped = Math.min(SIDE - 1, Math.floor(tap[1] * UP)) * SIDE + Math.min(SIDE - 1, Math.floor(tap[0] * UP));
  let best: number[] | null = mask[tapped] === 1 ? fill(tapped) : null;
  if (!best) {
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] === 0 || seen[i] === 1) continue;
      const found = fill(i);
      if (!best || found.length > best.length) best = found;
    }
  }
  if (!best) return null;
  const pixels = new Uint8Array(mask.length);
  for (const i of best) pixels[i] = 1;
  return { pixels, area: best.length };
}

/** The outer boundary of one 4-connected piece, along the pixel edges, clockwise on screen. */
function boundary(pixels: Uint8Array): XY[] {
  const filled = (x: number, y: number) => x >= 0 && y >= 0 && x < SIDE && y < SIDE && pixels[y * SIDE + x] === 1;
  const first = pixels.indexOf(1);
  const start: XY = [first % SIDE, Math.floor(first / SIDE)];
  let [x, y] = start;
  let dx = 1;
  let dy = 0;
  const out: XY[] = [start];
  for (;;) {
    x += dx;
    y += dy;
    if (x === start[0] && y === start[1]) return out;
    // The two pixels ahead of this corner, to the right and left of the way we are heading.
    const right = filled(x + (dx - dy - 1) / 2, y + (dy + dx - 1) / 2);
    const left = filled(x + (dx + dy - 1) / 2, y + (dy - dx - 1) / 2);
    const [px, py] = [dx, dy];
    if (!right) [dx, dy] = [-py, px];
    else if (left) [dx, dy] = [py, -px];
    if (dx !== px || dy !== py) out.push([x, y]);
  }
}

const offLine = (p: XY, a: XY, b: XY) => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  return Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / len;
};

/** Douglas–Peucker on an open line, without its last point. */
function thin(line: XY[], epsilon: number): XY[] {
  const a = line[0]!;
  const b = line[line.length - 1]!;
  let far = 0;
  let at = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const d = offLine(line[i]!, a, b);
    if (d > far) {
      far = d;
      at = i;
    }
  }
  return far <= epsilon ? [a] : [...thin(line.slice(0, at + 1), epsilon), ...thin(line.slice(at), epsilon)];
}

/** A closed outline with at most SPRAY_HOLD_POINTS_MAX points: split at the point farthest from the start, thin both halves. */
function simplify(ring: XY[]): XY[] {
  const a = ring[0]!;
  let split = 0;
  let far = 0;
  ring.forEach((p, i) => {
    const d = Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (d > far) {
      far = d;
      split = i;
    }
  });
  for (let epsilon = EPSILON_START; ; epsilon *= EPSILON_STEP) {
    const out = [...thin(ring.slice(0, split + 1), epsilon), ...thin([...ring.slice(split), a], epsilon)];
    if (out.length <= SPRAY_HOLD_POINTS_MAX) return out;
  }
}

const cross = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

const area = (ring: XY[]) => Math.abs(ring.reduce((sum, p, i) => sum + cross([0, 0], p, ring[(i + 1) % ring.length]!), 0)) / 2;

/** The convex hull (Andrew's monotone chain). */
function hull(points: XY[]): XY[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (line: XY[]) => {
    const out: XY[] = [];
    for (const p of line) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** The hold's outline in mask pixels, or null when no answer is a believable hold. */
export function outlineFromMasks(q: MaskQuery): XY[] | null {
  const w = Math.min(SIDE, Math.ceil(q.used[0] * UP));
  const h = Math.min(SIDE, Math.ceil(q.used[1] * UP));
  const scale = UP * UP;
  const shapes: Shape[] = [];
  for (let k = 0; k < 3; k++) {
    const found = piece(upsample(q, k, w, h), q.tap);
    if (found) shapes.push({ ...found, score: q.scores[k]! });
  }
  shapes.sort((a, b) => b.score - a.score);
  let chosen = shapes[0];
  // When the best answer is larger than any hold, the tap was on the wall: the answers below it are leftovers.
  if (!chosen || chosen.area > q.maxArea * scale || chosen.score < MIN_SCORE) return null;
  if (chosen.area < BOLT_SHARE * q.ringArea * scale) {
    const top = chosen;
    chosen = shapes.find((s) => s.area <= q.maxArea * scale && s.area >= BOLT_GROWTH * top.area && s.area >= BOLT_SHARE * q.ringArea * scale && s.score >= top.score - BOLT_SCORE_GAP);
    if (!chosen) return null;
  }
  const outline = boundary(chosen.pixels);
  const cut = outline.some(([x, y]) => (q.open.left && x <= UP) || (q.open.top && y <= UP) || (q.open.right && x >= w - UP) || (q.open.bottom && y >= h - UP));
  if (cut) return null;
  const points = simplify(outline);
  return points.length >= 3 && area(points) >= MIN_SOLIDITY * area(hull(points)) ? points.map(([x, y]): XY => [x / UP, y / UP]) : null;
}
