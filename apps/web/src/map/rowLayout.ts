// Map-first climb rows (owner 2026-12-14): zoomed to a wall or zone, a zone's graded climbs sit on its face in ONE row,
// in Plastic's own wall order (`spatialIndex`), evenly spaced as the camera sees the row, never staggered or nudged
// off the wall. A row whose marks would touch at the current zoom shows its count instead. This is the approved
// mock-up's layout (round 5: lab/halftone-map/layout5.ts) as pure functions over the payload, with no module state.
import { buildFaces, pinOnParts, wallParts, type Face } from '@vekt/geometry';
import type { GymClimb, GymWall } from '@vekt/shared';
import { project } from './geometry';
import { graded, toScreen, type Pt, type View } from './model';
import type { PlacedWall } from './viewWalls';
import { pinSpot } from './viewWalls';
import { isThin, lineDist, oneSide } from './zoneEdgeGeometry';

/** Climbs show from this zoom in; below it the gym is walls and zones only (the mock-up's CLIMBS_K, in map px per plan unit). */
export const CLIMBS_K = 1.4;
/** A tapped zone opens at least this close (the mock-up's GRADES_AT), more if its row needs it. */
export const GRADES_AT = 2.3;
/** The camera's own limit on a phone (the short side of the screen over 60). */
export const MAX_K = 6.4;
/** The mark's height (19 to 24 px with zoom, the mock-up's big size) and the size a crowded view drops to. */
export const bigD = (k: number): number => Math.min(24, Math.max(19, k * 9.2));
export const SMALL_D = 17;
/** A mark is 1.55 times as wide as tall; one needs its size plus a clear 5 px all round. */
export const markWidth = (d: number): number => Math.round(d * 1.55);
const room = (d: number): [number, number] => [markWidth(d) + 5, d + 5];

/** One climb's place on its zone's face: a plan point and its height (half way up the face), and whether that face shows. */
export type Slot = { id: string; index: number; at: Pt; z: number; seen: boolean; s: number };
export type Run = {
  wallId: string;
  key: string;
  /** The climbs in wall order along the run. */
  slots: Slot[];
  /** Plan polylines of the faces toward the camera, where a count sits when the marks do not fit. */
  face: Pt[][];
  /** Plan polylines of the whole run. */
  top: Pt[][];
};
export type Placed = { id: string; wallId: string; run: string; index: number; at: Pt };
export type Rows = { placed: Placed[]; counted: Run[]; d: number };

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Distance along a chain of segments to the point nearest p. */
function along(segs: [Pt, Pt][], p: Pt): number {
  let best = Infinity;
  let at = 0;
  let run = 0;
  for (const [a, b] of segs) {
    const L = dist(a, b);
    const f = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L))) : 0;
    const d = dist(p, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    if (d < best) [best, at] = [d, run + f * L];
    run += L;
  }
  return at;
}

/**
 * Every zone's runs at one turn of the map: one per part of the wall (Arch has four; most zones one). `painted` is the
 * walls placed at this angle with every face, so the turned-away sides are known. `include` leaves climbs out of the
 * row before it is spaced (the climber's filter); a climb keeps its index in the wall's whole list.
 */
export function rowRuns(walls: GymWall[], byWall: ReadonlyMap<string, GymClimb[]>, painted: PlacedWall[], angle: number, include: (c: GymClimb) => boolean = () => true): Run[] {
  const faces = new Map(painted.map((p) => [p.wall.id, p.faces]));
  const proj = project({ angle });
  return walls.flatMap((w) => runsOfWall(w, walls, byWall.get(w.id) ?? [], faces.get(w.id) ?? [], proj, include));
}

function runsOfWall(w: GymWall, all: GymWall[], climbs: GymClimb[], faces: Face[], proj: (x: number, y: number, z?: number) => Pt, include: (c: GymClimb) => boolean): Run[] {
  if (climbs.length === 0) return [];
  const parts = wallParts(w);
  const h = w.prism.height;
  const hidden = new Set(faces.filter((f) => f.hidden).map((f) => f.key));
  // Zones in the same structure share edges; a wall with no region shares none.
  const others = w.regionId === null ? [] : all.filter((o) => o.id !== w.id && o.regionId === w.regionId).map((o) => o.polyline);
  const chains = parts.map((p, pi): { edges: [Pt, Pt, boolean][]; path: Pt[] } => {
    if (p.kind === 'rib') return { edges: p.line.slice(1).map((b, i): [Pt, Pt, boolean] => [p.line[i]!, b, true]), path: p.line };
    const poly = p.poly.length > 2 && dist(p.poly[0]!, p.poly[p.poly.length - 1]!) < 0.5 ? p.poly.slice(0, -1) : p.poly;
    // A thin wall reads as one line along its length: one long side, all drawn.
    if (isThin(poly)) {
      const side = oneSide(poly);
      return { edges: side.slice(1).map((b, i): [Pt, Pt, boolean] => [side[i]!, b, true]), path: side };
    }
    const n = poly.length;
    const skip = (i: number) => {
      const [a, b] = [poly[i]!, poly[(i + 1) % n]!];
      return dist(a, b) < 0.5 || others.some((o) => lineDist(a, o) < 3 && lineDist(b, o) < 3);
    };
    // Start just after a skipped edge (a wall's end, or the edge shared with the next zone), so the run starts at an end.
    let start = 0;
    for (let i = 0; i < n; i++) if (skip(i)) start = (i + 1) % n;
    const edges: [Pt, Pt, boolean][] = [];
    for (let j = 0; j < n; j++) {
      const i = (start + j) % n;
      if (!skip(i)) edges.push([poly[i]!, poly[(i + 1) % n]!, !hidden.has(`${pi}.${i}`)]);
    }
    return { edges, path: [...poly, poly[0]!] };
  });
  // Each climb on the part its pin is nearest, ordered by where the pin stands round that part.
  const lists: { id: string; index: number; t: number }[][] = chains.map(() => []);
  climbs.forEach((c, i) => {
    const s = pinSpot(w, i);
    if (!graded(c) || !include(c) || !s) return;
    let bi = 0;
    let bd = Infinity;
    chains.forEach((ch, k) => {
      const d = lineDist([s[0], s[1]], ch.path);
      if (d < bd) [bi, bd] = [k, d];
    });
    lists[bi]!.push({ id: c.id, index: i, t: along(chains[bi]!.edges.map(([a, b]) => [a, b]), [s[0], s[1]]) });
  });
  const zOf = (p: Pt, k: number) => pinOnParts(p, [parts[k]!], h)[2];
  return chains.flatMap((ch, k): Run[] => {
    const raw = lists[k]!;
    if (raw.length === 0) return [];
    // Plastic's own wall order (its spatial index), laid from the end its first pins stand nearest.
    const dir = raw.reduce((a, x) => a + (x.t - raw[0]!.t) * (x.index - raw[0]!.index), 0) >= 0 ? 1 : -1;
    const list = [...raw].sort((a, b) => dir * (a.index - b.index));
    // Spread evenly as the camera sees the run (its length on screen at half height), so a face turned toward the
    // camera or a rib's end dropping to the floor does not bunch its climbs.
    const samples: { p: Pt; z: number; seen: boolean; s: number }[] = [];
    let run = 0;
    for (const [a, b, seen] of ch.edges)
      for (let j = samples.length ? 1 : 0; j <= 8; j++) {
        const p: Pt = [a[0] + ((b[0] - a[0]) * j) / 8, a[1] + ((b[1] - a[1]) * j) / 8];
        const z = zOf(p, k);
        const last = samples.at(-1);
        if (last) run += dist(proj(p[0], p[1], z), proj(last.p[0], last.p[1], last.z));
        samples.push({ p, z, seen: j === 0 ? (last?.seen ?? seen) : seen, s: run });
      }
    // Every edge skipped (all too short, all shared with a neighbour, or a one-point rib): no marks, the zone shows its count.
    if (samples.length === 0) return [];
    const step = run / list.length;
    const slots = list.map((c, i): Slot => {
      const s = step * (i + 0.5);
      const j = Math.max(1, samples.findIndex((x) => x.s >= s));
      const [a, b] = [samples[j - 1]!, samples[j] ?? samples[j - 1]!];
      const f = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
      return { id: c.id, index: c.index, at: [a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f], z: a.z + (b.z - a.z) * f, seen: b.seen, s };
    });
    const chainsOf = (keep: (e: [Pt, Pt, boolean]) => boolean) => {
      const lines: Pt[][] = [];
      let cur: Pt[] = [];
      for (const e of ch.edges) {
        if (keep(e) && cur.length && dist(cur.at(-1)!, e[0]) < 0.01) cur.push(e[1]);
        else if (keep(e)) {
          if (cur.length > 1) lines.push(cur);
          cur = [e[0], e[1]];
        } else {
          if (cur.length > 1) lines.push(cur);
          cur = [];
        }
      }
      if (cur.length > 1) lines.push(cur);
      return lines;
    };
    return [{ wallId: w.id, key: `${w.id}:${k}`, slots, top: chainsOf(() => true), face: chainsOf((e) => e[2]) }];
  });
}

const clash = (a: Pt, b: Pt, [w, h]: [number, number]) => Math.abs(a[0] - b[0]) < w && Math.abs(a[1] - b[1]) < h;
/** The marks that show (their face is toward the camera), at the face's middle height, on screen. */
const screenSlots = (run: Run, proj: (x: number, y: number, z?: number) => Pt, view: View) => run.slots.filter((s) => s.seen).map((s) => ({ slot: s, at: toScreen(view, proj(s.at[0], s.at[1], s.z)) }));

const inside = (p: Pt, poly: Pt[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const hit = (f: { pts: Pt[]; box: number[] }, p: Pt) => p[0] >= f.box[0]! && p[0] <= f.box[2]! && p[1] >= f.box[1]! && p[1] <= f.box[3]! && inside(p, f.pts);
const boxOf = (pts: Pt[]) => {
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

/**
 * Whether screen point p of wall `id` is out of sight: not on one of that wall's own side faces (a few px to spare all
 * round, so not on an edge where the floor or another wall shows), or under a wall painted after it.
 */
export function coveredBy(painted: PlacedWall[], view: View): (id: string, p: Pt) => boolean {
  const order = new Map(painted.map((f, i) => [f.wall.id, i]));
  const boxes = painted.map(({ faces }) =>
    faces.filter((f) => !f.hidden).map((f) => {
      const pts = f.pts.map((q) => toScreen(view, q));
      return { pts, box: boxOf(pts), cap: f.cap };
    }),
  );
  return (id, p) => {
    const mine = order.get(id) ?? -1;
    const onOwn = (q: Pt) => boxes[mine]!.some((f) => !f.cap && hit(f, q));
    if (mine < 0 || ![p, [p[0] - 4, p[1]], [p[0] + 4, p[1]], [p[0], p[1] - 4], [p[0], p[1] + 4]].every((q) => onOwn(q as Pt))) return true;
    for (let i = mine + 1; i < painted.length; i++) for (const f of boxes[i]!) if (hit(f, p)) return true;
    return false;
  };
}

const selfFits = (pts: { at: Pt }[], r: [number, number]) => pts.every((p, i) => pts.every((q, j) => j <= i || !clash(p.at, q.at, r)));

/** How much a run's facing marks must be spread (in projected plan units) before they stop touching: larger means it fits later. */
function fitScale(run: Run, proj: (x: number, y: number, z?: number) => Pt, [w, h]: [number, number]): number {
  const pts = run.slots.filter((s) => s.seen).map((s) => proj(s.at[0], s.at[1], s.z));
  let k = 0;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const dx = Math.abs(pts[i]![0] - pts[j]![0]);
      const dy = Math.abs(pts[i]![1] - pts[j]![1]);
      k = Math.max(k, Math.min(dx ? w / dx : Infinity, dy ? h / dy : Infinity));
    }
  return k;
}

function layoutAt(runs: Run[], angle: number, view: View, size: [number, number], d: number, covered: (id: string, p: Pt) => boolean, focus: string | null): Rows {
  const proj = project({ angle });
  const r = room(d);
  const placed: Placed[] = [];
  const counted: Run[] = [];
  const laid = runs
    // A mark behind a nearer wall is hidden like one on a far face.
    // `all`: every mark on a face toward the camera. The row shows only once all of these fit together, even where some are
    // hidden for now, so a mark that comes out from an edge as the zoom grows never pushes a shown row back to its count.
    .map((run) => {
      const all = screenSlots(run, proj, view);
      return { run, all, pts: all.filter((p) => !covered(run.wallId, p.at)) };
    })
    .filter(({ pts }) => pts.some(({ at: [x, y] }) => x > -60 && x < size[0] + 60 && y > -60 && y < size[1] + 60));
  // The zone the climber tapped goes first, then the rows that fit on their own at the least zoom, so zooming in only
  // ever adds rows: a row that showed is never pushed back to its count by a neighbour that fits later (owner
  // 2026-12-15, "some climbs are appearing later than others"). This order does not depend on where the camera is.
  const need = new Map(laid.map(({ run }) => [run.key, fitScale(run, proj, r)]));
  laid.sort((a, b) => Number(b.run.wallId === focus) - Number(a.run.wallId === focus) || need.get(a.run.key)! - need.get(b.run.key)! || (a.run.key < b.run.key ? -1 : 1));
  for (const l of laid) {
    if (!selfFits(l.all, r) ||!l.pts.every((p) => placed.every((m) => !clash(p.at, m.at, r)))) {
      counted.push(l.run);
      continue;
    }
    for (const p of l.pts) placed.push({ id: p.slot.id, wallId: l.run.wallId, run: l.run.key, index: p.slot.index, at: p.at });
  }
  return { placed, counted, d };
}

/**
 * Lays every run out on screen at this view: at the big size once every row on screen fits at it, else at the small
 * size, so zooming in changes the size once and never back. A run whose marks would touch is in `counted` (its count
 * shows, and zooming in makes it fit).
 */
export function layoutRows(runs: Run[], painted: PlacedWall[], angle: number, view: View, size: [number, number], focus: string | null = null): Rows {
  const covered = coveredBy(painted, view);
  const big = layoutAt(runs, angle, view, size, bigD(view.k), covered, focus);
  if (!big.counted.length) return big;
  return layoutAt(runs, angle, view, size, SMALL_D, covered, focus);
}

/** The least zoom at which every run of a zone fits in one row on its own, or null past the camera's limit (the mock-up's `zoomFor`). */
export function zoomFor(runs: Run[], angle: number): number | null {
  const proj = project({ angle });
  const fits = (k: number, d: number) => runs.every((run) => selfFits(screenSlots(run, proj, { x: 0, y: 0, k }), room(d)));
  // The big size if the camera can get that close (up to 4.5), else the small size.
  for (let k = CLIMBS_K; k <= 4.5; k += 0.05) if (fits(k, bigD(k))) return k;
  for (let k = CLIMBS_K; k <= MAX_K; k += 0.05) if (fits(k, SMALL_D)) return k;
  return null;
}

/** Plan polylines to screen at the half height of a counted run's face: where its count sits, `frac` of the way along (the middle by default). */
export function countSpot(run: Run, angle: number, view: View, h: number, frac = 0.5): Pt | null {
  const lines = run.face.length ? run.face : run.top;
  const segs = lines.flatMap((l) => l.slice(1).map((b, i) => [l[i]!, b] as [Pt, Pt]));
  let u = segs.reduce((a, [p, q]) => a + dist(p, q), 0) * frac;
  const proj = project({ angle });
  for (const [p, q] of segs) {
    const L = dist(p, q);
    if (u <= L) return toScreen(view, proj(L ? p[0] + ((q[0] - p[0]) * u) / L : p[0], L ? p[1] + ((q[1] - p[1]) * u) / L : p[1], h / 2));
    u -= L;
  }
  return null;
}

/** A row count's box: 22 px tall, 30 px wide or its digits and padding (ClimbRows' count chip). */
export const countSize = (n: number): [number, number] => [Math.max(30, String(n).length * 7.4 + 12), 22];
const ALONG = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8];
/**
 * Where each counted run's count goes: the middle of its face, or the nearest place along it clear of every mark and every
 * count already set (3 px apart). The marks keep the places the layout gave them (the mock-up's); a count with no clear
 * place is left out, never drawn under a mark (the zone's name at this zoom carries its count). By run key.
 */
export function countSpots(rows: Rows, angle: number, view: View, heights: ReadonlyMap<string, number>): Map<string, Pt> {
  const out = new Map<string, Pt>();
  const set: { at: Pt; size: [number, number] }[] = [];
  const mark: [number, number] = [markWidth(rows.d), rows.d];
  const apart = (a: Pt, as: [number, number], b: Pt, bs: [number, number]) => Math.abs(a[0] - b[0]) >= (as[0] + bs[0]) / 2 + 3 || Math.abs(a[1] - b[1]) >= (as[1] + bs[1]) / 2 + 3;
  for (const run of rows.counted) {
    const size = countSize(run.slots.length);
    for (const f of ALONG) {
      const at = countSpot(run, angle, view, heights.get(run.wallId) ?? 0, f);
      if (!at || !rows.placed.every((m) => apart(at, size, m.at, mark)) || !set.every((c) => apart(at, size, c.at, c.size))) continue;
      out.set(run.key, at);
      set.push({ at, size });
      break;
    }
  }
  return out;
}
