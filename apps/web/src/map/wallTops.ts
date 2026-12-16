// The coloured top of a map-first wall (owner 2026-12-14: "I essentially want the top of the wall to be colored that color ...
// evenly cut ... I like the gaps, where the zones are, but I want it to trace the top of the walls a bit better").
// The wall's own cap face is what is coloured, so it cannot hang off the wall at a corner, a rib or an overhang. IsoWall draws it
// (inside the wall's face, so a nearer wall still covers it); this file works out what to draw from the cap's corners.
//   thin cap  : the cap, less `GAP / 2` at each edge it shares with a neighbouring zone;
//   thick cap : (Pearl, a low island seen from above) the cap keeps its lighter top, and a RIM-unit band just inside its
//               outline is coloured, along every edge that is not shared with a neighbour, and cut back half a gap at each end.
// Both are in map units (only the gaps are screen px, at the zoom the map is drawn at), so a top scales with its wall: owner 2026-12-16, zooming out on a phone, the
// tops "shrink and grow", "come off the sides of the walls". A thin cap was grown to 4 px by a fixed-px stroke: mid-pinch the
// stroke shrank with the map, it grew back when the zoom settled, and where it was wider than the wall it hung over its sides.
// Corners are stored as weights over the cap's own corners, so the shape is the same at every turn of the camera
// (the projection is affine): the turn writes it again from the new corners without any geometry (turnDom.ts).
import { wallParts } from '@vekt/geometry';
import { accentFor, familyOfZone, plasticName, type GymSlug, type GymWall, type WallFamily } from '@vekt/shared';
import type { Pt } from './model';
import { isThin, lineDist } from './zoneEdgeGeometry';

/** Screen px between the coloured tops of two zones that meet. */
export const GAP = 8;
/** The coloured band inside a thick cap's outline, in map units: a thin wall's own thickness, so it reads as the same top. */
export const RIM = 4;

export type PartTop = { kind: 'rib' } | { kind: 'block'; thin: boolean; /** Edges of the outline (corner i to i + 1) shared with a neighbouring zone. */ shared: number[]; /** Corners of the outline, without a repeated last one. */ n: number };
export type WallTop = { colour: string; family: WallFamily; parts: PartTop[] };

const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);

/** The top of a zone a setter has stripped: a quiet grey a step above the plain caps, not the wall's colour (owner 2026-12-16). */
export const RESET_TOP = '#7A7A82';

/** Every zone with a colour family: its colour (grey while it is being reset) and, per part of the wall, how its cap is coloured. */
export function wallTops(slug: GymSlug, walls: GymWall[]): Map<string, WallTop> {
  const out = new Map<string, WallTop>();
  for (const w of walls) {
    const family = familyOfZone(slug, plasticName(w.name));
    if (!family) continue;
    const others = w.regionId === null ? [] : walls.filter((o) => o.id !== w.id && o.regionId === w.regionId).map((o) => o.polyline);
    const parts = wallParts(w).map((part): PartTop => {
      if (part.kind === 'rib') return { kind: 'rib' };
      const poly = part.poly.length > 2 && dist(part.poly[0]!, part.poly[part.poly.length - 1]!) < 0.5 ? part.poly.slice(0, -1) : part.poly;
      const n = poly.length;
      const shared = poly.flatMap((a, i) => {
        const b = poly[(i + 1) % n]!;
        return dist(a, b) >= 0.5 && others.some((o) => lineDist(a as Pt, o as Pt[]) < 3 && lineDist(b as Pt, o as Pt[]) < 3) ? [i] : [];
      });
      return { kind: 'block', thin: isThin(poly as Pt[]), shared, n };
    });
    out.set(w.id, { colour: w.setStatus === 'stripped' ? RESET_TOP : accentFor(family, 'medium'), family, parts });
  }
  return out;
}

/** A corner as weights over the cap's corners (they sum to 1): its place at any turn of the map is the weighted sum. */
export type Weights = number[];

const mix = (a: Weights, b: Weights, t: number): Weights => a.map((x, i) => x + (b[i]! - x) * t);

/** Where weights put a corner, given the cap's corners as drawn. */
export function place(w: Weights, pts: readonly (readonly [number, number])[]): [number, number] {
  let x = 0;
  let y = 0;
  for (let i = 0; i < w.length; i++) {
    const c = w[i]!;
    if (c === 0) continue;
    x += c * pts[i]![0];
    y += c * pts[i]![1];
  }
  return [x, y];
}

/** A thin cap's thickness: its area over half its perimeter (a strip of width w and length L gives wL / (w + L)). */
export function thickness(pts: readonly (readonly [number, number])[]): number {
  const n = pts.length;
  let a2 = 0;
  let per = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % n]!;
    a2 += p[0] * q[1] - q[0] * p[1];
    per += dist(p, q);
  }
  return per > 0 ? Math.abs(a2) / per : 0;
}

/**
 * The cap, less `inset` (in the cap's own units) at each listed end edge, as weights over its `n` corners. An end is cut
 * square across the strip: both rails are walked back `inset` from the end's two corners, round any bend, and the new
 * end joins the two points reached. `null` when the strip is too short to lose that, or has no end edge to cut.
 */
export function trimmedCap(pts: readonly (readonly [number, number])[], n: number, edges: readonly number[], inset: number): Weights[] | null {
  const cap = pts.slice(0, n);
  const unit = (i: number): Weights => cap.map((_, j) => (j === i ? 1 : 0));
  const on = (m: number, t: number): Weights => cap.map((_, j) => (j === m ? 1 - t : j === (m + 1) % n ? t : 0));
  // Per end: the corners it takes away, and the two corners that stand in for them.
  const cuts: { gone: Set<number>; first: number; add: Weights[] }[] = [];
  // Edges that follow one another (a chamfered end) are one end: the cut runs from the first one's start to the last one's finish.
  const ends = edges.filter((e) => !edges.includes((e + n - 1) % n)).map((e) => {
    let len = 1;
    while (edges.includes((e + len) % n) && len < n) len++;
    return { e, len };
  });
  for (const { e, len } of ends) {
    const gone = new Set<number>(Array.from({ length: len + 1 }, (_, i) => (e + i) % n));
    // Rail A runs back from corner e, rail B on from corner e + 1; `step` is the direction round the outline.
    const walk = (from: number, step: 1 | -1): Weights | null => {
      let left = inset;
      let at = from;
      for (let i = 0; i < n; i++) {
        const to = (at + step + n) % n;
        const len = dist(cap[at]!, cap[to]!);
        if (left < len) {
          const t = len > 0 ? left / len : 0;
          // The point is `t` of the way from `at` to `to`.
          return step === 1 ? on(at, t) : on(to, 1 - t);
        }
        left -= len;
        gone.add(to);
        at = to;
      }
      return null;
    };
    const a = walk(e, -1);
    const b = walk((e + len) % n, 1);
    if (!a || !b) return null;
    // The corners that stay start where the removed ones end: the first removed corner along the outline.
    let first = e;
    while (gone.has((first + n - 1) % n) && (first + n - 1) % n !== e) first = (first + n - 1) % n;
    cuts.push({ gone, first, add: [a, b] });
  }
  const removed = cuts.map((c) => c.gone);
  if (cuts.length === 0 || removed.some((g, i) => removed.some((h, j) => i < j && [...g].some((v) => h.has(v))))) return null;
  const out: Weights[] = [];
  for (let i = 0; i < n; i++) {
    const cut = cuts.find((c) => c.first === i);
    if (cut) out.push(...cut.add);
    if (!cuts.some((c) => c.gone.has(i))) out.push(unit(i));
  }
  // Two cuts that met on a short strip leave the outline turned inside out.
  const signed = (w: Weights[]) => {
    const q = w.map((v) => place(v, cap));
    return q.reduce((a, p, i) => a + p[0] * q[(i + 1) % q.length]![1] - q[(i + 1) % q.length]![0] * p[1], 0);
  };
  const was = signed(cap.map((_, i) => unit(i)));
  return out.length >= 3 && signed(out) * was > 0 ? out : null;
}

/**
 * The vertex runs of a thick cap's rim: each stretch of edges between two shared ones, as corner indices. A cap with no
 * shared edge is one closed run.
 */
export function rimRuns(n: number, shared: readonly number[]): { runs: number[][]; closed: boolean } {
  if (shared.length === 0) return { runs: [Array.from({ length: n }, (_, i) => i)], closed: true };
  const isShared = new Set(shared);
  const runs: number[][] = [];
  // Start just after a shared edge, so a run never wraps past the start.
  const first = (shared[shared.length - 1]! + 1) % n;
  let cur: number[] = [];
  for (let j = 0; j < n; j++) {
    const i = (first + j) % n;
    if (isShared.has(i)) {
      if (cur.length > 0) runs.push(cur);
      cur = [];
    } else cur = cur.length > 0 ? [...cur, (i + 1) % n] : [i, (i + 1) % n];
  }
  if (cur.length > 0) runs.push(cur);
  return { runs, closed: false };
}

/** A run of the outline (corner indices, one after another) less `inset` from both ends, as weights; `null` when it is too short for that. */
export function trimRun(pts: readonly (readonly [number, number])[], n: number, run: readonly number[], inset: number): Weights[] | null {
  const unit = (i: number): Weights => Array.from({ length: n }, (_, j) => (j === i ? 1 : 0));
  const between = (i: number, j: number, t: number): Weights => Array.from({ length: n }, (_, c) => (c === i ? 1 - t : c === j ? t : 0));
  const lens = run.slice(1).map((j, m) => dist(pts[run[m]!]!, pts[j]!));
  const total = lens.reduce((a, b) => a + b, 0);
  if (total <= 2 * inset) return null;
  const at = (d: number): { m: number; t: number } => {
    let left = d;
    for (let m = 0; m < lens.length; m++) {
      if (left <= lens[m]! || m === lens.length - 1) return { m, t: lens[m]! > 0 ? Math.min(1, left / lens[m]!) : 0 };
      left -= lens[m]!;
    }
    return { m: 0, t: 0 };
  };
  const [from, to] = [at(inset), at(total - inset)];
  const ends = (e: { m: number; t: number }) => between(run[e.m]!, run[e.m + 1]!, e.t);
  return [ends(from), ...run.slice(from.m + 1, to.m + 1).map(unit), ends(to)];
}

/** "j:w j:w ; j:w ..." (corner index : weight, one group per corner). */
export const encodeWeights = (ws: Weights[]): string =>
  ws.map((w) => w.flatMap((c, j) => (c > 1e-6 ? [`${j}:${+c.toFixed(4)}`] : [])).join(' ')).join(';');
export const decodeWeights = (s: string, n: number): Weights[] =>
  s.split(';').map((g) => {
    const w = new Array<number>(n).fill(0);
    for (const t of g.split(' ')) {
      const [j, c] = t.split(':');
      if (c !== undefined) w[Number(j)] = Number(c);
    }
    return w;
  });

/** Points attribute for a polygon from weights. */
export const pointsOf = (ws: Weights[], pts: readonly (readonly [number, number])[]): string =>
  ws.map((w) => place(w, pts).map((v) => v.toFixed(1)).join(',')).join(' ');
/** Path data for runs of weighted corners (each run its own subpath). */
export const pathOf = (runs: readonly (readonly Weights[])[], closed: boolean, pts: readonly (readonly [number, number])[]): string =>
  runs.map((r) => `${r.map((w, k) => `${k ? 'L' : 'M'}${place(w, pts).map((v) => v.toFixed(1)).join(' ')}`).join('')}${closed ? 'Z' : ''}`).join('');
/** Runs as one attribute: runs split by "|", corners by ";" (see encodeWeights). */
export const encodeRuns = (runs: readonly (readonly Weights[])[]): string => runs.map((r) => encodeWeights([...r])).join('|');
export const decodeRuns = (s: string, n: number): Weights[][] => s.split('|').map((r) => decodeWeights(r, n));
