// The Traffic heat (owner's pick C2, 2026-12-18, after two rounds of mock-ups): a band on the floor at the foot of each
// wall's climbing face, never behind the wall. It runs along the wall with the climbs (a busy climb warms its outline
// `spreadOf` each way, so busy neighbours run together into one band) and reaches further out where the wall is busier:
// 14 units off a quiet stretch, 90 off the busiest. The Arch, which people stand under, gets a round patch round each
// climb instead, kept inside its floor zone.
//
// Which face climbs (climbingSides). Nearly every wall is a panel about 4 units thick: two long sides joined by short end
// caps. The side its floor zone (wall.zone, Plastic's padded fall zone) lies in front of climbs, the whole side, round its
// bends too. A panel with no zone (Hummingbird 7, Comp Wall 13) climbs on the side its climbs are pinned to, and on the side
// facing the middle of the gym when that is a tie. A thicker block (Pearl's halves) climbs on the edges its zone lies in
// front of and the edges facing the same way.
//
// Nothing behind a wall. A stretch of band lights only the floor on the outer side of its own edge, and past the end of its
// climbing side it rounds off, fading to nothing along the line of the wall, so it never curls round a free end onto the
// back (runHeat). On top of that a floor point
// loses the heat where the back of a panel is nearer to it than any climbing face, and takes no heat from a face it cannot
// see past a climbing face (floorGuard): a busy band that reaches another wall stops there, a band does not reach round a
// bend of its own wall into a corner the face beyond hides, and the closed gaps behind the walls (inside Hummingbird,
// inside Geo) stay dark.
import { wallParts, type Part } from '@vekt/geometry';
import type { Pt } from './model';

/** A climb of heat `w` warms its wall this far each way along the outline (plan units): the busiest stretches reach furthest. */
export const spreadOf = (w: number) => 16 + 40 * w ** 1.5;
/** The outline is cut into pieces no longer than this; the heat is straight-line between their ends. */
const PIECE = 6;
/** How far out from the wall a stretch of heat `h` reaches: a third of a wall height when quiet, over two wall heights at the busiest (walls are 40 tall). */
export const reachOf = (h: number) => 14 + 76 * h;
/** How the floor fades out from the wall: full at the face, nothing at `reach`. */
export const falloff = (d: number, reach: number) => (d >= reach ? 0 : (1 - d / reach) ** 1.2);
/** How far the Arch's round patch reaches round a climb of heat `w`. */
export const archReachOf = (w: number) => 24 + 70 * w;
/** The Arch's patch fades out over this many units inside its zone's edge, and is nothing past it. */
const ZONE_FADE = 8;
/** Behind a panel the heat goes to nothing over this many units past the line where the back and a climbing face are equally near. */
const GUARD_FADE = 3;
/** Two walls' climbing faces whose ends are this close are set end to end: the band turns the corner from one to the other. */
const JOIN = 8;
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

/** The faces of a wall that climb, and the backs of its panels (their other side). The Arch's ribs have neither. */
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
    } else climbs.push(...chainsOf(ring, blockClimbs(ring, wall.zone, pins, middle)));
  }
  return { climbs, backs };
}

/**
 * A piece of a climbing face and its heat at each end. What meets it at each end: `bend` with the next edge's outward normal
 * where the face turns, `piece` where the next piece of the same edge goes on, `end` where the climbing side ends. `zone`
 * marks one of the Arch's climbs, a point whose heat is a round patch inside that zone.
 */
export type RunEnd = { kind: 'bend'; n: Pt } | { kind: 'piece' } | { kind: 'end' };
export type HeatRun = { a: Pt; b: Pt; ha: number; hb: number; n: Pt; ea: RunEnd; eb: RunEnd; zone?: Pt[] };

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

const PIECE_END: RunEnd = { kind: 'piece' };
const CHAIN_END: RunEnd = { kind: 'end' };
const endOf = (n: Pt | null): RunEnd => (n ? { kind: 'bend', n } : CHAIN_END);

/**
 * The runs along a wall's climbing faces that carry heat, from this wall's climbs (`spots`). `joined` gives the outward
 * normal of another wall's climbing face that starts where this one ends (walls set end to end, like Hummingbird's), so
 * the band turns the corner between them as it does round a bend of one wall.
 */
export function faceRuns(chains: Chain[], spots: WallSpot[], joined: (p: Pt) => Pt | null = () => null): HeatRun[] {
  const runs: HeatRun[] = [];
  for (const { edges, closed } of chains)
    edges.forEach((e, k) => {
      const before = k > 0 ? edges[k - 1]! : closed ? edges[edges.length - 1]! : null;
      const after = k < edges.length - 1 ? edges[k + 1]! : closed ? edges[0]! : null;
      const m = Math.max(1, Math.ceil(lenOf(e) / PIECE));
      const pts = Array.from({ length: m + 1 }, (_, j): Pt => [e.a[0] + ((e.b[0] - e.a[0]) * j) / m, e.a[1] + ((e.b[1] - e.a[1]) * j) / m]);
      const hs = pts.map((p) => alongHeat(spots, p));
      for (let j = 0; j < m; j++) {
        if (hs[j]! <= 0.01 && hs[j + 1]! <= 0.01) continue;
        const ea = j > 0 ? PIECE_END : endOf(before?.n ?? joined(e.a));
        const eb = j < m - 1 ? PIECE_END : endOf(after?.n ?? joined(e.b));
        runs.push({ a: pts[j]!, b: pts[j + 1]!, ha: hs[j]!, hb: hs[j + 1]!, n: e.n, ea, eb });
      }
    });
  return runs;
}

const toEdge = (p: Pt, poly: Pt[]) => Math.min(...poly.map((a, i) => segDist(p, a, poly[(i + 1) % poly.length]!).d));

/** The heat of one run at floor point `p`: its heat at the nearest point, faded with the distance out. Only on its own outer side. */
export function runHeat(r: HeatRun, p: Pt): number {
  if (r.zone) {
    if (!inPoly(p, r.zone)) return 0;
    const d = Math.hypot(p[0] - r.a[0], p[1] - r.a[1]);
    return r.ha * falloff(d, archReachOf(r.ha)) * Math.min(1, toEdge(p, r.zone) / ZONE_FADE);
  }
  const rel: Pt = [p[0] - r.a[0], p[1] - r.a[1]];
  const dx = r.b[0] - r.a[0];
  const dy = r.b[1] - r.a[1];
  const len = Math.hypot(dx, dy);
  const t = len === 0 ? 0 : dot(rel, [dx, dy]) / (len * len);
  const past = t < 0 ? r.ea : t > 1 ? r.eb : null;
  if (!past) {
    // Alongside the run: only the floor on its own outer side.
    if (dot(rel, r.n) < -0.5) return 0;
    const h = r.ha + (r.hb - r.ha) * t;
    return h * falloff(Math.hypot(rel[0] - t * dx, rel[1] - t * dy), reachOf(h));
  }
  // Past an end of the run. The next piece of the same edge takes over there. Round a bend of the face, all of the corner
  // between the two faces' outward normals (a sharp corner turns past a right angle, so some of it lies past the line of
  // this edge). Anywhere else, and past the end of the climbing side, the heat rounds off: full straight out from the face,
  // nothing along the line of the wall, so it never curls round onto the back; at a bend never behind the next face either.
  if (past.kind === 'piece') return 0;
  const at = t < 0 ? r.a : r.b;
  const h = t < 0 ? r.ha : r.hb;
  const d: Pt = [p[0] - at[0], p[1] - at[1]];
  const dist = Math.hypot(d[0], d[1]);
  let round = dist === 0 ? 1 : Math.max(0, dot(d, r.n) / dist);
  if (past.kind === 'bend') {
    if (inCorner(r.n, past.n, d)) round = 1;
    else if (dot(d, past.n) < -0.5) return 0;
  }
  return h * falloff(dist, reachOf(h)) * round;
}

const cross = (p: Pt, q: Pt) => p[0] * q[1] - p[1] * q[0];
/** Whether the way `d` lies between the two outward normals `n` and `m` of a corner (nowhere, when they are the same way). */
const inCorner = (n: Pt, m: Pt, d: Pt) => {
  const s = cross(n, m);
  if (Math.abs(s) < 1e-6) return false;
  return s > 0 ? cross(n, d) >= 0 && cross(d, m) >= 0 : cross(n, d) <= 0 && cross(d, m) <= 0;
};

/** The furthest a run's heat reaches from it. */
const reachOfRun = (r: HeatRun) => (r.zone ? archReachOf(r.ha) : reachOf(Math.max(r.ha, r.hb)));

/** The point of a run its heat at `p` comes from. */
const sourceOf = (r: HeatRun, p: Pt): Pt => {
  if (r.zone) return r.a;
  const dx = r.b[0] - r.a[0];
  const dy = r.b[1] - r.a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - r.a[0]) * dx + (p[1] - r.a[1]) * dy) / len2));
  return [r.a[0] + t * dx, r.a[1] + t * dy];
};
const turn = (a: Pt, b: Pt, c: Pt) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));

/** What a floor point may take heat from (floorGuard). */
export type FloorGuard = {
  /** 1 in front of the walls, 0 behind the back of a panel. */
  behind: (p: Pt) => number;
  /** Whether the straight line from `p` to `from`, a point on a climbing face, crosses a climbing face (another wall's, or another stretch of the same wall's). */
  blocked: (p: Pt, from: Pt) => boolean;
};

/**
 * Nothing behind a wall. `behind` is 1 where a floor point is nearer to a climbing face it stands in front of than to the
 * back of any panel, falling to 0 over GUARD_FADE where a back is the nearer. A point is behind a back only where its
 * nearest point on the back is not one of the back's two ends, so the floor beyond the end of a wall is left alone.
 * `blocked` keeps a band from carrying on through another wall to the floor on its far side, and from reaching round a
 * bend of its own wall into a corner the face beyond the bend hides.
 */
export function floorGuard(fronts: Chain[], backs: Chain[]): FloorGuard {
  const cell = 16;
  // Every edge within a run's furthest reach of a cell is filed in it, so the whole line from a point to its heat's source is.
  const reach = reachOf(1);
  const key = (i: number, j: number) => (i + 1000) * 4096 + (j + 1000);
  type Filed = { front: Edge[]; back: Chain[] };
  const cells = new Map<number, Filed>();
  const file = (pts: Pt[], add: (list: Filed) => void) => {
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    for (let i = Math.floor((Math.min(...xs) - reach) / cell); i <= Math.floor((Math.max(...xs) + reach) / cell); i++)
      for (let j = Math.floor((Math.min(...ys) - reach) / cell); j <= Math.floor((Math.max(...ys) + reach) / cell); j++) {
        let list = cells.get(key(i, j));
        if (!list) cells.set(key(i, j), (list = { front: [], back: [] }));
        add(list);
      }
  };
  for (const c of fronts) for (const e of c.edges) file([e.a, e.b], (l) => l.front.push(e));
  for (const c of backs) file([...c.edges.map((e) => e.a), c.edges[c.edges.length - 1]!.b], (l) => l.back.push(c));
  const cellOf = (p: Pt) => cells.get(key(Math.floor(p[0] / cell), Math.floor(p[1] / cell)));
  /** How far `p` is from the edge, how far along it (unclamped) its nearest point is, and how far out (along its normal). */
  const near = (p: Pt, e: Edge) => {
    const dx = e.b[0] - e.a[0];
    const dy = e.b[1] - e.a[1];
    const t = ((p[0] - e.a[0]) * dx + (p[1] - e.a[1]) * dy) / (dx * dx + dy * dy);
    const tc = Math.max(0, Math.min(1, t));
    const qx = p[0] - e.a[0] - tc * dx;
    const qy = p[1] - e.a[1] - tc * dy;
    return { d: Math.hypot(qx, qy), t, out: qx * e.n[0] + qy * e.n[1] };
  };
  return {
    behind: (p) => {
      const list = cellOf(p);
      if (!list || list.back.length === 0) return 1;
      let back = Infinity;
      for (const c of list.back) {
        let best = { d: Infinity, t: 0, out: 0 };
        let at = -1;
        c.edges.forEach((e, k) => {
          const q = near(p, e);
          if (q.d < best.d) (best = q), (at = k);
        });
        if ((at === 0 && best.t <= 0) || (at === c.edges.length - 1 && best.t >= 1) || best.out <= 0) continue;
        back = Math.min(back, best.d);
      }
      if (back === Infinity) return 1;
      let front = Infinity;
      for (const e of list.front) {
        const q = near(p, e);
        if (q.out > 0) front = Math.min(front, q.d);
      }
      return Math.max(0, Math.min(1, (back - front) / GUARD_FADE));
    },
    blocked: (p, from) => {
      for (const e of cellOf(p)?.front ?? []) {
        // The faces at `from` itself never count: its own, the one meeting it at a bend, and a wall set end to end with it.
        if (segDist(from, e.a, e.b).d < JOIN) continue;
        if (turn(p, from, e.a) * turn(p, from, e.b) < 0 && turn(e.a, e.b, p) * turn(e.a, e.b, from) < 0) return true;
      }
      return false;
    },
  };
}

/** The floor's heat at any plan point, from every run within reach (the hottest wins), bucketed so a point only looks at runs near it. */
export function floorField(runs: HeatRun[], guard?: FloorGuard): (x: number, y: number) => number {
  // Each run is filed in every small cell its own reach touches in front of it, with the most it can give anywhere in that
  // cell, best first, so a point reads one cell and stops at the first run that cannot beat what it has. The filing is done
  // once per heat; the lookups run for every dot of every redraw.
  const cell = 8;
  const half = cell * Math.SQRT1_2;
  const key = (i: number, j: number) => (i + 1000) * 4096 + (j + 1000);
  const cells = new Map<number, { r: HeatRun; most: number }[]>();
  for (const r of runs) {
    const h = Math.max(r.ha, r.hb);
    const reach = r.zone ? archReachOf(h) : reachOf(h);
    const out = reachOfRun(r);
    const bends = r.ea.kind === 'bend' || r.eb.kind === 'bend';
    const i0 = Math.floor((Math.min(r.a[0], r.b[0]) - out) / cell);
    const i1 = Math.floor((Math.max(r.a[0], r.b[0]) + out) / cell);
    const j0 = Math.floor((Math.min(r.a[1], r.b[1]) - out) / cell);
    const j1 = Math.floor((Math.max(r.a[1], r.b[1]) + out) / cell);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const c: Pt = [(i + 0.5) * cell, (j + 0.5) * cell];
        // Leave out a cell wholly past the run's reach, or wholly behind it (runHeat gives nothing there, unless round a bend).
        const d = segDist(c, r.a, r.b).d;
        if (d > out + half || (!bends && dot([c[0] - r.a[0], c[1] - r.a[1]], r.n) < -0.5 - half)) continue;
        const most = h * falloff(Math.max(0, d - half), reach);
        const list = cells.get(key(i, j));
        if (list) list.push({ r, most });
        else cells.set(key(i, j), [{ r, most }]);
      }
  }
  for (const list of cells.values()) list.sort((p, q) => q.most - p.most);
  return (x, y) => {
    const list = cells.get(key(Math.floor(x / cell), Math.floor(y / cell)));
    if (!list) return 0;
    const p: Pt = [x, y];
    let best = 0;
    for (const { r, most } of list) {
      if (most <= best) break;
      const v = runHeat(r, p);
      if (v > best && !guard?.blocked(p, sourceOf(r, p))) best = v;
    }
    // The back test is the dearer one: only where there is heat to lose.
    return best > 0 && guard ? Math.min(1, best) * guard.behind(p) : Math.min(1, best);
  };
}

const isArch = (w: Wall) => !!w.zone && (w.parts ?? []).some((p) => p.kind === 'rib');

/** The gym's heat: the floor field, worked out once per payload and heat, not per view. `spots` are every climb, its heat 0 when quiet. */
export type GymHeat = { field: (x: number, y: number) => number };
export function gymHeat(walls: Wall[], spots: (WallSpot & { wallId: string })[]): GymHeat {
  const xs = walls.flatMap((w) => w.polyline.map((p) => p[0]));
  const ys = walls.flatMap((w) => w.polyline.map((p) => p[1]));
  const middle: Pt = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const runs: HeatRun[] = [];
  const faced: { climbs: Chain[]; mine: WallSpot[] }[] = [];
  const backs: Chain[] = [];
  for (const w of walls) {
    const all = spots.filter((s) => s.wallId === w.id);
    const mine = all.filter((s) => s.w > 0.01);
    if (isArch(w)) {
      for (const s of mine) runs.push({ a: [s.x, s.y], b: [s.x, s.y], ha: s.w, hb: s.w, n: [0, 0], ea: CHAIN_END, eb: CHAIN_END, zone: w.zone! });
      continue;
    }
    const sides = climbingSides(
      w,
      all.map((s): Pt => [s.x, s.y]),
      middle,
    );
    faced.push({ climbs: sides.climbs, mine });
    backs.push(...sides.backs);
  }
  const fronts = faced.flatMap((f) => f.climbs);
  // Every open climbing face's two ends, for joining walls set end to end.
  const ends = fronts.flatMap((c) => (c.closed ? [] : [{ c, p: c.edges[0]!.a, n: c.edges[0]!.n }, { c, p: c.edges[c.edges.length - 1]!.b, n: c.edges[c.edges.length - 1]!.n }]));
  for (const { climbs, mine } of faced) {
    if (mine.length === 0) continue;
    const joined = (p: Pt) => ends.find((e) => !climbs.includes(e.c) && Math.hypot(e.p[0] - p[0], e.p[1] - p[1]) <= JOIN)?.n ?? null;
    runs.push(...faceRuns(climbs, mine, joined));
  }
  return { field: floorField(runs, floorGuard(fronts, backs)) };
}
