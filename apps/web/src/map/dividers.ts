// The dividers of the Territory map (owner 2026-12-29: "literally inside of the wall, and then it just kind of sticks out a
// little further"): a slab built through the wall wherever two zones meet, a little proud of both faces and of the top.
// Painting order alone cannot hide a slab correctly: a wall that curls round passes in front of its own end. So each slab is cut
// to what the nearer walls leave showing, one screen column at a time, and painted straight after the later of its two walls.
import { projector, wallParts, type Face, type Part, type View3 } from '@vekt/geometry';
import type { Pt } from './model';
import { lineDist } from './zoneEdgeGeometry';

/** How far a slab stands proud of each face, half its thickness along the wall, and how far it rises over the top (map units). */
const OUT = 2.2;
const HALF = 2.2;
const UP = 2;
/** Outlines of touching zones miss each other by up to this much (map units). */
const TOUCH = 4.5;
/** Two shared edges with middles closer than this are the same meeting point, seen from either wall. */
const SAME = 14;
/** A wall is about this thick: a shared edge drawn shorter still gets a slab through the whole wall. */
const WALL = 5;

type WallShape = { id: string; polyline: Pt[]; parts?: Part[] | null };
/** `a` to `b` runs across the wall, from outside one face to outside the other. */
export type Divider = { id: string; walls: [string, string]; a: Pt; b: Pt };
/** SVG path data for a slab's broad side, its end and its top; empty where nothing shows. */
export type DividerPaths = { side: string; end: string; top: string };
export type Standing = { wall: WallShape & { prism: { height: number } }; faces: Face[] };

const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/** One divider per place where two zones' walls meet. */
export function dividersOf(walls: readonly WallShape[]): Divider[] {
  const blocks = walls.flatMap((w) => wallParts(w).flatMap((p) => {
    if (p.kind !== 'block') return [];
    const closed = p.poly.length > 2 && dist(p.poly[0]!, p.poly[p.poly.length - 1]!) < 0.5;
    return [{ id: w.id, ring: closed ? p.poly.slice(0, -1) : p.poly }];
  }));
  const found: { a: Pt; b: Pt; mid: Pt; miss: number; walls: [string, string] }[] = [];
  for (const A of blocks) {
    for (const B of blocks) {
      if (A.id === B.id) continue;
      const outline = [...B.ring, B.ring[0]!];
      A.ring.forEach((a, i) => {
        const b = A.ring[(i + 1) % A.ring.length]!;
        const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const misses = [a, b, mid].map((p) => lineDist(p, outline));
        if (dist(a, b) <= 2 || misses.some((m) => m >= TOUCH)) return;
        const next = { a, b, mid, miss: misses.reduce((s, m) => s + m, 0), walls: [A.id, B.id] as [string, string] };
        const at = found.findIndex((f) => dist(f.mid, mid) < SAME);
        if (at < 0) found.push(next);
        else if (next.miss < found[at]!.miss) found[at] = next;
      });
    }
  }
  return found.map(({ a, b, walls: pair }) => {
    const len = dist(a, b);
    const grow = Math.max(0, WALL - len) / 2 + OUT;
    const u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    return { id: [...pair].sort().join('|'), walls: pair, a: [a[0] - u[0] * grow, a[1] - u[1] * grow], b: [b[0] + u[0] * grow, b[1] + u[1] * grow] };
  });
}

/** A straight edge on the screen: its height at column x. */
type Line = (x: number) => number;
const lineOf = (a: Pt, b: Pt): Line => (x) => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
/** Something that can stand in front, over columns x0 to x1. A block is its outline on the floor; a rib's side hangs between two edges. */
type Solid = { x0: number; x1: number } & ({ height: number; edges: { x0: number; x1: number; at: Line }[] } | { base: number; top: Line; under: Line });

function solidsOf(standing: readonly Standing[], view: View3): Solid[] {
  const p = projector(view);
  return standing.flatMap(({ wall, faces }) => [
    ...wallParts(wall).flatMap((part): Solid[] => {
      if (part.kind !== 'block') return [];
      const ring = part.poly.map(([x, y]) => p(x, y));
      const edges = ring.flatMap((a, i) => {
        const b = ring[(i + 1) % ring.length]!;
        return a[0] === b[0] ? [] : [{ x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), at: lineOf(a, b) }];
      });
      const xs = ring.map((q) => q[0]);
      return [{ x0: Math.min(...xs), x1: Math.max(...xs), height: wall.prism.height, edges }];
    }),
    ...faces.flatMap((f): Solid[] => {
      if (!/[lr]$/.test(f.key) || f.buried) return [];
      const [a, b, bt, at] = f.pts as [Pt, Pt, Pt, Pt];
      return Math.abs(a[0] - b[0]) < 1e-6 ? [] : [{ x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), base: f.depth, top: lineOf(at, bt), under: lineOf(a, b) }];
    }),
  ]);
}

const EPS = 1e-6;

/** What shows of an upright face standing on the floor from `a` to `b` (screen points), `top` high. */
function showing(a: Pt, b: Pt, top: number, solids: readonly Solid[]): string {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  if (x1 - x0 < 0.05) return '';
  const base = lineOf(a, b);
  const near = solids.filter((s) => s.x1 > x0 && s.x0 < x1);
  // Between two neighbouring cuts nothing starts, ends or crosses the face's own foot, so every edge is straight and in a fixed order.
  const cuts = [x0, x1];
  for (const s of near) {
    for (const e of 'edges' in s ? s.edges : [s]) {
      cuts.push(e.x0, e.x1);
      if (!('at' in e)) continue;
      const [l, r] = [e.at(x0) - base(x0), e.at(x1) - base(x1)];
      if (l * r < 0) cuts.push(x0 + ((x1 - x0) * l) / (l - r));
    }
  }
  const xs = cuts.filter((x) => x >= x0 && x <= x1).sort((l, r) => l - r).filter((x, i, all) => i === 0 || x - all[i - 1]! > 1e-3);
  let d = '';
  for (let i = 0; i < xs.length - 1; i++) {
    const [l, r] = [xs[i]!, xs[i + 1]!];
    const m = (l + r) / 2;
    const foot = base(m);
    let bands: [Line, Line][] = [[(x) => base(x) - top, base]];
    const cover = (from: Line, to: Line) => {
      bands = bands.flatMap(([u, v]): [Line, Line][] => {
        if (to(m) <= u(m) + EPS || from(m) >= v(m) - EPS) return [[u, v]];
        return [...(from(m) > u(m) + EPS ? [[u, from] as [Line, Line]] : []), ...(to(m) < v(m) - EPS ? [[to, v] as [Line, Line]] : [])];
      });
    };
    for (const s of near) {
      if (s.x0 > m || s.x1 < m) continue;
      if (!('edges' in s)) {
        if (s.base > foot) cover(s.top, s.under);
        continue;
      }
      // The wall's outline cuts this column in pairs: where the wall starts (far) and ends (near).
      const at = s.edges.filter((e) => e.x0 <= m && e.x1 >= m).map((e) => e.at).sort((p, q) => p(m) - q(m));
      for (let j = 0; j + 1 < at.length; j += 2) {
        const [back, front] = [at[j]!, at[j + 1]!];
        if (front(m) <= foot + EPS) continue;
        const from = back(m) > foot ? back : base;
        cover((x) => from(x) - s.height, base);
      }
    }
    for (const [u, v] of bands) d += `M${[[l, u(l)], [r, u(r)], [r, v(r)], [l, v(l)]].map((q) => `${q[0]!.toFixed(1)} ${q[1]!.toFixed(1)}`).join('L')}Z`;
  }
  return d;
}

/** Every divider at this view, cut to what shows of it. */
export function dividerPaths(dividers: readonly Divider[], standing: readonly Standing[], view: View3): Map<string, DividerPaths> {
  const p = projector(view);
  const solids = solidsOf(standing, view);
  const heights = new Map(standing.map((s) => [s.wall.id, s.wall.prism.height]));
  const depth = (q: Pt) => p(q[0], q[1])[1];
  return new Map(dividers.map((d) => {
    const top = (heights.get(d.walls[0]) ?? 0) + UP;
    const [far, near] = depth(d.a) <= depth(d.b) ? [d.a, d.b] : [d.b, d.a];
    const len = dist(far, near);
    // Half the slab's thickness, toward the broad side that faces the viewer.
    const h: Pt = [(-(near[1] - far[1]) / len) * HALF, ((near[0] - far[0]) / len) * HALF];
    const s = depth(h) >= depth([0, 0]) ? 1 : -1;
    const at = (q: Pt, k: 1 | -1, z = 0) => p(q[0] + h[0] * s * k, q[1] + h[1] * s * k, z);
    const cap = [at(far, -1, top), at(far, 1, top), at(near, 1, top), at(near, -1, top)];
    return [d.id, {
      side: showing(at(far, 1), at(near, 1), top, solids),
      end: showing(at(near, 1), at(near, -1), top, solids),
      top: `M${cap.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L')}Z`,
    }];
  }));
}

/** The dividers put into the walls' paint order, each straight after the later of its two walls. */
export function withDividers<W extends { id: string }>(order: readonly W[], dividers: readonly Divider[]): ({ wall: W } | { divider: Divider })[] {
  const at = new Map(order.map((w, i) => [w.id, i]));
  const after = new Map<number, Divider[]>();
  for (const d of dividers) {
    const [i, j] = [at.get(d.walls[0]), at.get(d.walls[1])];
    if (i !== undefined && j !== undefined) after.set(Math.max(i, j), [...(after.get(Math.max(i, j)) ?? []), d]);
  }
  return order.flatMap((wall, i) => [{ wall }, ...(after.get(i) ?? []).map((divider) => ({ divider }))]);
}
