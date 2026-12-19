// The Traffic heat (owner's pick C2, 2026-12-18, then "no hard cuts on the walls, it should naturally blend around walls"):
// heat on the floor, hottest at the foot of each wall's climbing face, spreading out across the floor and round the walls.
//
// It spreads the way a person would walk. Every point of a climbing face starts with some reach (`reachOf` its heat), and the
// heat at a floor point is what is left of that reach after the shortest walk there (spreadHeat). Walls cannot be walked
// through, so a busy band stops at the next wall and the closed gaps behind walls (inside Hummingbird, inside Geo) stay dark.
// What is left falls by at most a set amount with each step, so open floor never has a hard edge: heat turns a corner, runs on
// from one wall to the next and rounds a wall's free end by fading. Steps behind a wall's back cost BEHIND times as much,
// so heat that turns round a free end is gone soon after. The Arch, which people stand under, is warmed from
// each climb's own spot, and steps outside its floor zone cost the same extra.
//
// Which face climbs (climbingSides). Nearly every wall is a panel about 4 units thick: two long sides joined by short end
// caps. The side its floor zone (wall.zone, Plastic's padded fall zone) lies in front of climbs, the whole side, round its
// bends too. A panel with no zone (Hummingbird 7, Comp Wall 13) climbs on the side its climbs are pinned to, and on the side
// facing the middle of the gym when that is a tie. A thicker block (Pearl's halves) climbs on the edges its zone lies in
// front of and the edges facing the same way.
import { wallParts, type Part } from '@vekt/geometry';
import type { Pt } from './model';

/** A climb of heat `w` warms its wall this far each way along the outline (plan units): the busiest stretches reach furthest. */
export const spreadOf = (w: number) => 16 + 40 * w ** 1.5;
/** How far the busiest stretch's heat walks (plan units): over two wall heights (walls are 40 tall). */
export const REACH = 90;
/** How the heat falls off over that walk; `reachOf` is its inverse, so a stretch of heat `h` is exactly `h` hot at its foot. */
const FALL = 1.2;
/** How far out from the wall a stretch of heat `h` reaches. */
export const reachOf = (h: number) => REACH * h ** (1 / FALL);
/** The heat where `left` of the reach is left. */
export const heatAt = (left: number) => (left <= 0 ? 0 : Math.min(1, left / REACH) ** FALL);
/** A step behind a wall's back, or outside the Arch's floor zone, uses up this many times its length. */
const BEHIND = 2.5;
/** An Arch climb pinned nearer than this to its zone's edge warms the floor less, down to nothing at the edge. */
const ZONE_EDGE = 8;
/** The floor grid the heat spreads over (plan units). */
const CELL = 2;
/** A climbing face warms the grid points this near it directly; the rest are reached by walking. */
const SEED = 3;
/** Two walls' outlines this close are shut: no heat walks through the crack between them. */
const CRACK = 4;
/** A panel's end caps are at most this long, and its two sides at most this far apart (Silver Street's are 3 to 8). */
const CAP = 10;
const DEPTH = 10;
/** A block's edge shorter than this never climbs for facing the zone's way (its corners). */
const MIN_EDGE = 8;
/** Where the floor zone is looked for in front of an edge: this far out, at these points along it. */
const PROBES = [3, 6, 10];
const ALONG = [0.1, 0.3, 0.5, 0.7, 0.9];

/** Distance from `p` to the segment a–b, how far along it the nearest point is (0 to 1), and which side `p` is on (the sign of the cross product). */
export function segDist(p: Pt, a: Pt, b: Pt): { d: number; t: number; side: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return { d: Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t, side: dx * (p[1] - a[1]) - dy * (p[0] - a[0]) };
}

export function inPoly([x, y]: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** A climb on the floor plan (at the foot of its wall) and its heat, 0 to 1. */
export type WallSpot = { x: number; y: number; w: number };
type Wall = { id: string; polyline: Pt[]; parts?: Part[] | null; zone?: Pt[] | null };

/** One edge of a block's outline; `n` is its outward unit normal (toward the floor). */
export type Edge = { a: Pt; b: Pt; n: Pt };
/** Edges end to end; a closed chain goes all the way round its block. */
export type Chain = { edges: Edge[]; closed: boolean };

const lenOf = (e: Edge) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
const dot = (p: Pt, q: Pt) => p[0] * q[0] + p[1] * q[1];
const mid = (e: Edge): Pt => [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];

/** A block's outline as edges, repeated points (the closing one too) left out. */
function ringOf(poly: Pt[]): Edge[] {
  const pts = poly.filter((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    return q[0] !== p[0] || q[1] !== p[1];
  });
  let area = 0;
  for (let i = 0; i < pts.length; i++) area += pts[i]![0] * pts[(i + 1) % pts.length]![1] - pts[(i + 1) % pts.length]![0] * pts[i]![1];
  // The inside of a ring with positive area is on the left of each edge (cross > 0), so the floor is on the right.
  const out = area > 0 ? -1 : 1;
  return pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, n: [(out * -(b[1] - a[1])) / len, (out * (b[0] - a[0])) / len] };
  });
}

/**
 * A panel's two long sides, split at its end caps: the pair of opposite edges that is shortest together, when both are caps
 * (at most CAP long) and every point of one side is within DEPTH of its mirror on the other. Null for a thicker block.
 */
function panelSides(ring: Edge[]): [Edge[], Edge[]] | null {
  const n = ring.length;
  if (n < 4 || n % 2) return null;
  const h = n / 2;
  let best = 0;
  for (let i = 1; i < h; i++) if (lenOf(ring[i]!) + lenOf(ring[i + h]!) < lenOf(ring[best]!) + lenOf(ring[best + h]!)) best = i;
  if (lenOf(ring[best]!) > CAP || lenOf(ring[best + h]!) > CAP) return null;
  for (let j = 0; j < h; j++) {
    const p = ring[(best + 1 + j) % n]!.a;
    const q = ring[(best - j + n) % n]!.a;
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > DEPTH) return null;
  }
  const side = (from: number) => Array.from({ length: h - 1 }, (_, j) => ring[(from + j) % n]!);
  return [side(best + 1), side(best + h + 1)];
}

/** How many of an edge's probe points in front of it lie in the zone. */
const zoneHits = (e: Edge, zone: Pt[]) =>
  PROBES.reduce((k, d) => k + ALONG.filter((t) => inPoly([e.a[0] + (e.b[0] - e.a[0]) * t + d * e.n[0], e.a[1] + (e.b[1] - e.a[1]) * t + d * e.n[1]], zone)).length, 0);
/** How squarely an edge faces `middle`, weighted by its length. */
const facing = (e: Edge, middle: Pt) => {
  const m = mid(e);
  const to: Pt = [middle[0] - m[0], middle[1] - m[1]];
  return (lenOf(e) * dot(e.n, to)) / (Math.hypot(to[0], to[1]) || 1);
};
const chainDist = (p: Pt, edges: Edge[]) => Math.min(...edges.map((e) => segDist(p, e.a, e.b).d));

/** Which of a panel's two sides climbs: the zone's, else the pins', else the one facing the middle of the gym. */
function climbingSide(sides: [Edge[], Edge[]], zone: Pt[] | null | undefined, pins: Pt[], middle: Pt): 0 | 1 {
  const votes: [(s: Edge[]) => number, (s: Edge[]) => number, (s: Edge[]) => number] = [
    (s) => (zone ? s.reduce((k, e) => k + zoneHits(e, zone), 0) : 0),
    (s) => pins.filter((p) => chainDist(p, s) < chainDist(p, s === sides[0] ? sides[1] : sides[0])).length,
    (s) => s.reduce((k, e) => k + facing(e, middle), 0),
  ];
  for (const vote of votes) {
    const [a, b] = sides.map(vote) as [number, number];
    if (a !== b) return a > b ? 0 : 1;
  }
  return 0;
}

/** Which edges of a thicker block climb: those its zone (else its pins, else the middle of the gym) is in front of, and the long edges facing the same way. */
function blockClimbs(ring: Edge[], zone: Pt[] | null | undefined, pins: Pt[], middle: Pt): boolean[] {
  let seed = ring.map((e) => (zone ? zoneHits(e, zone) > 0 : false));
  if (!seed.some(Boolean) && pins.length > 0) {
    seed = ring.map(() => false);
    for (const p of pins) {
      const ds = ring.map((e) => segDist(p, e.a, e.b).d);
      seed[ds.indexOf(Math.min(...ds))] = true;
    }
  }
  if (!seed.some(Boolean)) seed = ring.map((e) => facing(e, middle) > 0);
  const m: Pt = [0, 0];
  ring.forEach((e, i) => {
    if (!seed[i]) return;
    m[0] += e.n[0] * lenOf(e);
    m[1] += e.n[1] * lenOf(e);
  });
  const l = Math.hypot(m[0], m[1]);
  // Within about 78 degrees of the seed's own way.
  return ring.map((e, i) => seed[i]! || (l > 0 && lenOf(e) >= MIN_EDGE && dot(e.n, m) / l > 0.2));
}

/** The runs of consecutive flagged edges round a ring (one closed chain when every edge is flagged). */
function chainsOf(ring: Edge[], on: boolean[]): Chain[] {
  if (on.every(Boolean)) return [{ edges: ring, closed: true }];
  const start = on.indexOf(false);
  const chains: Chain[] = [];
  let cur: Edge[] = [];
  for (let k = 1; k <= ring.length; k++) {
    const i = (start + k) % ring.length;
    if (on[i]) cur.push(ring[i]!);
    else if (cur.length) (chains.push({ edges: cur, closed: false }), (cur = []));
  }
  return chains;
}

/** The faces of a wall that climb, and its backs (a panel's other side, a block's edges that do not climb). The Arch's ribs have neither. */
export function climbingSides(wall: Wall, pins: Pt[], middle: Pt): { climbs: Chain[]; backs: Chain[] } {
  const climbs: Chain[] = [];
  const backs: Chain[] = [];
  for (const part of wallParts(wall)) {
    if (part.kind !== 'block') continue;
    const ring = ringOf(part.poly);
    const sides = panelSides(ring);
    if (sides) {
      const k = climbingSide(sides, wall.zone, pins, middle);
      climbs.push({ edges: sides[k], closed: false });
      backs.push({ edges: sides[1 - k]!, closed: false });
    } else {
      const on = blockClimbs(ring, wall.zone, pins, middle);
      climbs.push(...chainsOf(ring, on));
      if (on.some(Boolean)) backs.push(...chainsOf(ring, on.map((c) => !c)).filter((c) => !c.closed));
    }
  }
  return { climbs, backs };
}

/** The outline heat at `p` from the wall's climbs: the hottest climb's, eased off with the straight-line distance to it. */
function alongHeat(spots: WallSpot[], p: Pt): number {
  let h = 0;
  for (const q of spots) {
    const ds = Math.hypot(q.x - p[0], q.y - p[1]);
    const spread = spreadOf(q.w);
    if (ds < spread) h = Math.max(h, q.w * (1 - (ds / spread) ** 2));
  }
  return h;
}

/** The wall outlines standing on the floor. The Arch's ribs are overhead: people walk under them. */
const blocksOf = (walls: Wall[]): Edge[][] => walls.flatMap((w) => wallParts(w).flatMap((p) => (p.kind === 'block' ? [ringOf(p.poly)] : [])));

/** Short lines shutting the cracks between outlines that (nearly) touch, such as walls set end to end. */
function cracks(rings: Edge[][]): [Pt, Pt][] {
  const out: [Pt, Pt][] = [];
  rings.forEach((ring, i) => {
    for (const { a: p } of ring)
      rings.forEach((other, j) => {
        if (i === j) return;
        for (const e of other) {
          const { d, t } = segDist(p, e.a, e.b);
          if (d > 0 && d <= CRACK) out.push([p, [e.a[0] + t * (e.b[0] - e.a[0]), e.a[1] + t * (e.b[1] - e.a[1])]]);
        }
      });
  });
  return out;
}

/**
 * Whether a floor point is behind a wall: on the outer side of its back (past its ends too, beyond the line of the wall),
 * and nearer to it than to any climbing face it stands in front of. Asked for every point the heat reaches, so it keeps to
 * plain numbers.
 */
function behindOf(fronts: Edge[], backs: Edge[][]): (p: Pt) => boolean {
  // Squared distance from p to the edge, below 0 when p is not on its outer side.
  const near = ([x, y]: Pt, { a, b, n }: Edge) => {
    const rx = x - a[0];
    const ry = y - a[1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, (rx * dx + ry * dy) / (dx * dx + dy * dy)));
    const d2 = (rx - t * dx) ** 2 + (ry - t * dy) ** 2;
    return rx * n[0] + ry * n[1] > 0 ? d2 : -d2;
  };
  return (p) => {
    let back = REACH * REACH;
    let found = false;
    for (const edges of backs) {
      let best = Infinity;
      for (const e of edges) {
        const d = near(p, e);
        // At a corner between two edges the point counts as outside when it is outside either.
        if (Math.abs(d) < Math.abs(best) - 1e-6 || (d > 0 && best < 0 && d < 1e-6 - best)) best = d;
      }
      if (best > 0 && best < back) {
        back = best;
        found = true;
      }
    }
    if (!found) return false;
    for (const e of fronts) {
      const d = near(p, e);
      if (d > 0 && d < back) return false;
    }
    return true;
  };
}

type Seed = { p: Pt; left: number };
type Grid = { x0: number; y0: number; nx: number; ny: number };

/**
 * Walks the heat out over the floor grid from its seeds and returns the reach left at each grid point: the most any seed can
 * bring there by the shortest walk round the walls, each step costing `cost(p)` times its length. Best first, like Dijkstra,
 * but each point is worked out from both its neighbours across and along (the fast marching method), so the heat spreads
 * in circles and not in the grid's diamonds.
 */
function spreadHeat({ x0, y0, nx, ny }: Grid, seeds: Seed[], lines: [Pt, Pt][], cost: (p: Pt) => number): Float32Array {
  // Steps a wall stands across: bit 1 from a point to the next along x, bit 2 to the next along y.
  const shut = new Uint8Array(nx * ny);
  for (const [a, b] of lines) {
    const p: Pt = [(a[0] - x0) / CELL, (a[1] - y0) / CELL];
    const q: Pt = [(b[0] - x0) / CELL, (b[1] - y0) / CELL];
    for (const [u, v, bit] of [
      [0, 1, 1],
      [1, 0, 2],
    ] as const) {
      const [lo, hi] = p[v] < q[v] ? [p, q] : [q, p];
      for (let k = Math.ceil(lo[v]); k < hi[v]; k++) {
        const m = Math.floor(lo[u] + ((k - lo[v]) / (hi[v] - lo[v])) * (hi[u] - lo[u]));
        const [i, j] = bit === 1 ? [m, k] : [k, m];
        shut[j * nx + i]! |= bit;
      }
    }
  }
  const left = new Float32Array(nx * ny);
  const done = new Uint8Array(nx * ny);
  // A heap of grid points, the most reach left on top; a point is pushed again whenever it gets more.
  const heap: [number, number][] = [];
  const push = (v: number, k: number) => {
    let i = heap.length;
    heap.push([v, k]);
    while (i > 0 && heap[(i - 1) >> 1]![0] < v) {
      heap[i] = heap[(i - 1) >> 1]!;
      i = (i - 1) >> 1;
    }
    heap[i] = [v, k];
  };
  const pop = (): number => {
    const top = heap[0]![1];
    const last = heap.pop()!;
    const n = heap.length;
    let i = 0;
    for (let c = 1; c < n; c = 2 * i + 1) {
      if (c + 1 < n && heap[c + 1]![0] > heap[c]![0]) c++;
      if (heap[c]![0] <= last[0]) break;
      heap[i] = heap[c]!;
      i = c;
    }
    if (n > 0) heap[i] = last;
    return top;
  };
  const raise = (k: number, v: number) => {
    if (v > left[k]!) push((left[k] = v), k);
  };
  for (const { p, left: v } of seeds) raise(Math.round((p[1] - y0) / CELL) * nx + Math.round((p[0] - x0) / CELL), v);
  const costs = new Float32Array(nx * ny);
  const from = (k: number, open: boolean) => (open && done[k] ? left[k]! : 0);
  const visit = (k: number) => {
    if (done[k]) return;
    const x = Math.max(from(k - 1, !(shut[k - 1]! & 1)), from(k + 1, !(shut[k]! & 1)));
    const y = Math.max(from(k - nx, !(shut[k - nx]! & 2)), from(k + nx, !(shut[k]! & 2)));
    const c = CELL * (costs[k]! ||= cost([x0 + (k % nx) * CELL, y0 + Math.floor(k / nx) * CELL]));
    raise(k, Math.abs(x - y) >= c ? Math.max(x, y) - c : (x + y - Math.sqrt(2 * c * c - (x - y) ** 2)) / 2);
  };
  while (heap.length > 0) {
    const k = pop();
    if (done[k]) continue;
    done[k] = 1;
    const i = k % nx;
    const j = Math.floor(k / nx);
    if (i < 1 || j < 1 || i > nx - 2 || j > ny - 2) continue;
    if (i > 1 && !(shut[k - 1]! & 1)) visit(k - 1);
    if (i < nx - 2 && !(shut[k]! & 1)) visit(k + 1);
    if (j > 1 && !(shut[k - nx]! & 2)) visit(k - nx);
    if (j < ny - 2 && !(shut[k]! & 2)) visit(k + nx);
  }
  return left;
}

const toEdge = (p: Pt, poly: Pt[]) => Math.min(...poly.map((a, i) => segDist(p, a, poly[(i + 1) % poly.length]!).d));

/** The Arch has overhead ribs: its climbs warm the floor under them. */
const isArch = (w: Wall) => !!w.zone && (w.parts ?? []).some((p) => p.kind === 'rib');

/** The gym's heat: the floor field, worked out once per payload and heat, not per view. `spots` are every climb, its heat 0 when quiet. */
export type GymHeat = { field: (x: number, y: number) => number };
export function gymHeat(walls: Wall[], spots: (WallSpot & { wallId: string })[]): GymHeat {
  const xs = walls.flatMap((w) => w.polyline.map((p) => p[0]));
  const ys = walls.flatMap((w) => w.polyline.map((p) => p[1]));
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const middle: Pt = [(minX + maxX) / 2, (minY + maxY) / 2];
  // Room for the furthest reach past the outermost walls.
  const pad = REACH + 2 * CELL;
  // The odd fractions keep grid points off the wall lines: a point exactly on a sloping wall would be open to both its sides.
  const grid: Grid = { x0: minX - pad - 1.37e-5, y0: minY - pad - 2.93e-5, nx: Math.ceil((maxX - minX + 2 * pad) / CELL) + 1, ny: Math.ceil((maxY - minY + 2 * pad) / CELL) + 1 };
  const { x0, y0, nx, ny } = grid;
  const rings = blocksOf(walls);
  /** Grid points inside a wall: no floor there. */
  const solid = new Uint8Array(nx * ny);
  /** Visits every grid point within `by` of a box round `pts`. */
  const around = (pts: Pt[], by: number, visit: (p: Pt, k: number) => void) => {
    const px = pts.map((p) => p[0]);
    const py = pts.map((p) => p[1]);
    for (let j = Math.max(1, Math.ceil((Math.min(...py) - by - y0) / CELL)); j <= Math.min(ny - 2, (Math.max(...py) + by - y0) / CELL); j++)
      for (let i = Math.max(1, Math.ceil((Math.min(...px) - by - x0) / CELL)); i <= Math.min(nx - 2, (Math.max(...px) + by - x0) / CELL); i++) visit([x0 + i * CELL, y0 + j * CELL], j * nx + i);
  };
  for (const ring of rings) {
    const poly = ring.map((e) => e.a);
    around(poly, 0, (p, k) => inPoly(p, poly) && (solid[k] = 1));
  }
  const seeds: Seed[] = [];
  const fronts: Edge[] = [];
  const backs: Edge[][] = [];
  const arches: { zone: Pt[]; seeds: Seed[] }[] = [];
  for (const w of walls) {
    const all = spots.filter((s) => s.wallId === w.id);
    const hot = all.filter((s) => s.w > 0.01);
    if (isArch(w)) {
      const under: Seed[] = [];
      for (const s of hot) {
        // A climb pinned at the very edge of the zone (the Arch's feet) has no floor of its own to warm.
        const h = inPoly([s.x, s.y], w.zone!) ? s.w * Math.min(1, toEdge([s.x, s.y], w.zone!) / ZONE_EDGE) : 0;
        around([[s.x, s.y]], SEED, (p, k) => !solid[k] && under.push({ p, left: reachOf(h) - Math.hypot(p[0] - s.x, p[1] - s.y) }));
      }
      if (under.length > 0) arches.push({ zone: w.zone!, seeds: under });
      continue;
    }
    const sides = climbingSides(
      w,
      all.map((s): Pt => [s.x, s.y]),
      middle,
    );
    backs.push(...sides.backs.map((c) => c.edges));
    for (const e of sides.climbs.flatMap((c) => c.edges)) {
      fronts.push(e);
      if (hot.length === 0) continue;
      around([e.a, e.b], SEED, (p, k) => {
        const { d, t } = segDist(p, e.a, e.b);
        if (solid[k] || d > SEED || t <= 0 || t >= 1 || dot([p[0] - e.a[0], p[1] - e.a[1]], e.n) < 0) return;
        const h = alongHeat(hot, [e.a[0] + t * (e.b[0] - e.a[0]), e.a[1] + t * (e.b[1] - e.a[1])]);
        if (h > 0) seeds.push({ p, left: reachOf(h) - d });
      });
    }
  }
  const behind = behindOf(fronts, backs);
  const lines = [...rings.flatMap((r) => r.map((e): [Pt, Pt] => [e.a, e.b])), ...cracks(rings)];
  const left = spreadHeat(grid, seeds, lines, (p) => (behind(p) ? BEHIND : 1));
  // The Arch's heat spreads on its own, so only it pays for leaving the Arch's zone; the hotter of the two shows.
  for (const arch of arches) spreadHeat(grid, arch.seeds, lines, (p) => (inPoly(p, arch.zone) ? 1 : BEHIND)).forEach((v, k) => v > left[k]! && (left[k] = v));
  return {
    field: (x, y) => {
      const u = (x - x0) / CELL;
      const v = (y - y0) / CELL;
      const i = Math.floor(u);
      const j = Math.floor(v);
      if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) return 0;
      // Between the four grid points round it, the ones inside a wall left out.
      let sum = 0;
      let weight = 0;
      for (let c = 0; c < 4; c++) {
        const k = (j + (c >> 1)) * nx + i + (c & 1);
        if (solid[k]) continue;
        const f = (c & 1 ? u - i : 1 - u + i) * (c >> 1 ? v - j : 1 - v + j);
        sum += f * left[k]!;
        weight += f;
      }
      return weight > 0 ? heatAt(sum / weight) : 0;
    },
  };
}
