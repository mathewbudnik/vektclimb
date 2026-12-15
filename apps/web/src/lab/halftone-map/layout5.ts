// Round 5 (owner 2026-12-14 on round 4: "all on the wall ... read left to right ... in order on the wall"; "more obvious
// indicators that show where all the zones are"). Each zone in the data (Plastic calls them walls: "Zone 21", "Portside")
// gets one row of climbs at half the wall's height, in order along it, evenly spaced. A thin wall (most zones) reads as
// one line along its length, its climbs on it in Plastic's own wall order (spatial index). A thick block (Pearl) goes
// round its outside, skipping the edge it shares with the next zone; a face turned away from the camera keeps its
// climbs (they show when the map turns, and a "+n far side" says so) while a face toward it draws them. Nothing is stacked or nudged: a run whose climbs would
// touch at the current zoom shows its count instead, and tapping its zone zooms in until they fit.
import { buildFaces, pinOnParts, wallParts, type Face } from '@vekt/geometry';
import type { GymWall } from '@vekt/shared';
import { project } from '../../map/geometry';
import { graded, toScreen, type Pt, type View } from '../../map/model';
import { pinSpot } from '../../map/viewWalls';
import { BY_WALL, PAYLOAD, STRUCTURE } from './data';

type Proj = (x: number, y: number, z?: number) => Pt;

/** Climbs show from this zoom in; below it the gym is walls and zones only. */
export const CLIMBS_K = 1.4;
/** The camera's own limit on a phone (screen's short side / 60). */
export const MAX_K = 6.4;
/** Round 4's squircle height (19–24 with zoom), and the floor a crowded view drops to (17 tall, 26 wide). */
export const bigD = (k: number) => Math.min(24, Math.max(19, k * 9.2));
export const SMALL_D = 17;
/** The room one squircle needs: its width plus a clear gap of 5 px, and its height plus 5. */
const room = (d: number): [number, number] => [Math.round(d * 1.55) + 5, d + 5];

/** One climb's place: a plan point at half height on edge `edge` of its part, and whether that face shows. */
export type Slot = { id: string; index: number; at: Pt; z: number; seen: boolean; s: number };
export type Run = {
  wallId: string;
  key: string;
  /** The climbs in wall order, round the outline. */
  slots: Slot[];
  /** Plan polylines of the zone's top edge: the outline less its ends and shared edges (for the zone treatments). */
  top: Pt[][];
  /** Plan polylines of the faces toward the camera (where a count sits when the climbs do not fit). */
  face: Pt[][];
};

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function segDist(p: Pt, a: Pt, b: Pt): number {
  const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  const f = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2)) : 0;
  return dist(p, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
}
const lineDist = (p: Pt, line: Pt[]) => Math.min(...line.slice(1).map((b, i) => segDist(p, line[i]!, b)));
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
const area = (poly: Pt[]) => Math.abs(poly.reduce((s, p, i) => s + p[0] * poly[(i + 1) % poly.length]![1] - poly[(i + 1) % poly.length]![0] * p[1], 0)) / 2;
const perimeter = (poly: Pt[]) => poly.reduce((s, p, i) => s + dist(p, poly[(i + 1) % poly.length]!), 0);
/** A thin wall (out along one face and back along the other) is under about 9 units thick on average. */
const isThin = (poly: Pt[]) => area(poly) / (perimeter(poly) / 2) < 9;
/**
 * One long side of a thin wall. Its outline runs out along one face, across a short end, back along the other face and
 * across the other end: the side is the stretch between the two short ends that sit furthest apart round the outline.
 */
function oneSide(poly: Pt[]): Pt[] {
  const n = poly.length;
  const len = (i: number) => dist(poly[i]!, poly[(i + 1) % n]!);
  const total = poly.reduce((a, _, i) => a + len(i), 0);
  const ends = poly.map((_, i) => i).filter((i) => len(i) > 0 && len(i) < 8);
  let best: [number, number] | null = null;
  let score = -1;
  for (const i of ends)
    for (const j of ends) {
      if (j <= i) continue;
      let a = 0;
      for (let k = i + 1; k < j; k++) a += len(k);
      const m = Math.min(a, total - a - len(i) - len(j));
      if (m > score) [score, best] = [m, [i, j]];
    }
  if (best) {
    // The longer of the two sides, so the row has the most room.
    const [i, j] = best;
    const inner = poly.slice(i + 1, j + 1);
    const outer = [...poly.slice(j + 1), ...poly.slice(0, i + 1)];
    const length = (l: Pt[]) => l.slice(1).reduce((a, p, k) => a + dist(l[k]!, p), 0);
    return length(outer) > length(inner) ? outer : inner;
  }
  let tip = 0;
  poly.forEach((p, i) => {
    if (dist(p, poly[0]!) > dist(poly[tip]!, poly[0]!)) tip = i;
  });
  return poly.slice(0, tip + 1);
}

/** Zones that share a structure (Plastic's region), for the shared edges and the boundaries. */
const neighbours = (w: GymWall) => PAYLOAD.walls.filter((o) => o.id !== w.id && o.regionId === w.regionId);
const PLAN = new Map(PAYLOAD.walls.map((w) => [w.id, w]));
const runCache = new Map<string, Run[]>();

/** Every zone's runs at this turn of the map: one per part (Arch has four; most zones one). */
export function runsOf(given: GymWall, angle: number): Run[] {
  // Always the plan wall: the scene's walls are already projected.
  const w = PLAN.get(given.id) ?? given;
  const key = `${w.id}@${angle.toFixed(3)}`;
  const kept = runCache.get(key);
  if (kept) return kept;
  const parts = wallParts(w);
  const h = w.prism.height;
  const hidden = new Set(buildFaces(parts, h, { angle }, { all: true }).filter((f) => f.hidden).map((f) => f.key));
  const others = neighbours(w).map((o) => o.polyline);
  // Each part's usable edges in order round it: [from, to, face shows].
  const chains = parts.map((p, pi): { edges: [Pt, Pt, boolean][]; path: Pt[] } => {
    if (p.kind === 'rib') {
      // A rib's line is the middle of the wall; a point on it at half height sits on whichever face is toward us.
      const edges = p.line.slice(1).map((b, i): [Pt, Pt, boolean] => [p.line[i]!, b, true]);
      return { edges, path: p.line };
    }
    const poly = p.poly.length > 2 && dist(p.poly[0]!, p.poly[p.poly.length - 1]!) < 0.5 ? p.poly.slice(0, -1) : p.poly;
    // A thin wall reads as one line along its length (its climbs are on it, whichever face): one long side, all drawn.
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
  (BY_WALL.get(w.id) ?? []).forEach((c, i) => {
    const s = pinSpot(w, i);
    if (!graded(c) || !s) return;
    let bi = 0;
    let bd = Infinity;
    chains.forEach((ch, k) => {
      const d = lineDist([s[0], s[1]], ch.path);
      if (d < bd) [bi, bd] = [k, d];
    });
    lists[bi]!.push({ id: c.id, index: i, t: along(chains[bi]!.edges.map(([a, b]) => [a, b]), [s[0], s[1]]) });
  });
  // The face's middle height on this part only (a rib rises toward its middle; a block is level).
  const zOf = (p: Pt, k: number) => pinOnParts(p, [parts[k]!], h)[2];
  const proj = project({ angle });
  const out = chains.map((ch, k): Run => {
    // Plastic's own wall order (its spatial index), laid from the end its first pins stand nearest. Pins can sit a few
    // units out of that order, or round both faces of a thin wall; the order is Plastic's either way.
    const raw = lists[k]!;
    const dir = raw.reduce((a, x) => a + (x.t - raw[0]!.t) * (x.index - raw[0]!.index), 0) >= 0 ? 1 : -1;
    const list = [...raw].sort((a, b) => dir * (a.index - b.index));
    // Spread evenly as the camera sees the run (its length on screen at half height, a rib's rising height included),
    // so a stretch turned toward the camera or a rib's end dropping to the floor does not bunch its climbs.
    const samples: { p: Pt; z: number; seen: boolean; s: number }[] = [];
    let run = 0;
    for (const [a, b, seen] of ch.edges)
      for (let j = samples.length ? 1 : 0; j <= 8; j++) {
        const p: Pt = [a[0] + ((b[0] - a[0]) * j) / 8, a[1] + ((b[1] - a[1]) * j) / 8];
        const z = zOf(p, k);
        const q = proj(p[0], p[1], z);
        const last = samples.at(-1);
        if (last) run += dist(q, proj(last.p[0], last.p[1], last.z));
        samples.push({ p, z, seen: j === 0 ? (last?.seen ?? seen) : seen, s: run });
      }
    const step = list.length ? run / list.length : 0;
    const slots = list.map((c, i): Slot => {
      const s = step * (i + 0.5);
      const j = Math.max(1, samples.findIndex((x) => x.s >= s));
      const [a, b] = [samples[j - 1]!, samples[j] ?? samples[j - 1]!];
      const f = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
      const at: Pt = [a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f];
      return { id: c.id, index: c.index, at, z: a.z + (b.z - a.z) * f, seen: b.seen, s };
    });
    // Chains of consecutive edges (for the top edge) and of consecutive seen edges (for a count).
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
    return { wallId: w.id, key: `${w.id}:${k}`, slots, top: chainsOf(() => true), face: chainsOf((e) => e[2]) };
  });
  runCache.set(key, out);
  return out;
}

const clash = (a: Pt, b: Pt, [w, h]: [number, number]) => Math.abs(a[0] - b[0]) < w && Math.abs(a[1] - b[1]) < h;
/** The face's middle height at each slot (a rib's face rises toward its middle), on screen. */
const screenSlots = (run: Run, proj: Proj, view: View) => run.slots.filter((s) => s.seen).map((s) => ({ slot: s, at: toScreen(view, proj(s.at[0], s.at[1], s.z)) }));

const inside = (p: Pt, poly: Pt[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
/** Faces in paint order (map px), for what covers what. */
export type Painted = { wall: GymWall; faces: Face[] }[];
/** Whether screen point p of wall `id` is out of sight: not on one of that wall's own side faces, or under a nearer wall. */
function coveredBy(painted: Painted, view: View): (id: string, p: Pt) => boolean {
  const order = new Map(painted.map((f, i) => [f.wall.id, i]));
  const boxes = painted.map(({ faces }) =>
    faces.map((f) => {
      const pts = f.pts.map((q) => toScreen(view, q));
      const xs = pts.map((q) => q[0]);
      const ys = pts.map((q) => q[1]);
      return { pts, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as [number, number, number, number] };
    }),
  );
  const hit = (f: { pts: Pt[]; box: number[] }, p: Pt) => p[0] >= f.box[0]! && p[0] <= f.box[2]! && p[1] >= f.box[1]! && p[1] <= f.box[3]! && inside(p, f.pts);
  return (id, p) => {
    const mine = order.get(id) ?? -1;
    // On its own side faces with a few px to spare all round (not on an edge where the floor or another wall shows).
    const onOwn = (q: Pt) => boxes[mine]!.some((f, j) => !painted[mine]!.faces[j]!.cap && hit(f, q));
    if (mine < 0 || ![p, [p[0] - 4, p[1]], [p[0] + 4, p[1]], [p[0], p[1] - 4], [p[0], p[1] + 4]].every((q) => onOwn(q as Pt))) return true;
    for (let i = mine + 1; i < painted.length; i++)
      for (const f of boxes[i]!) if (hit(f, p)) return true;
    return false;
  };
}
const selfFits = (pts: { at: Pt }[], r: [number, number]) => pts.every((p, i) => pts.every((q, j) => j <= i || !clash(p.at, q.at, r)));

export type Placed5 = { id: string; wallId: string; run: string; index: number; s: number; at: Pt };

function layoutAt(walls: GymWall[], angle: number, view: View, size: [number, number], d: number, covered: (id: string, p: Pt) => boolean, focus: string | null) {
  const proj = project({ angle });
  const r = room(d);
  const placed: Placed5[] = [];
  const counted: Run[] = [];
  const hiddenCount = new Map<string, number>();
  const laid = walls
    // A slot behind a nearer wall is hidden like one on a far face.
    .flatMap((w) => runsOf(w, angle).map((run) => ({ run, pts: screenSlots(run, proj, view).filter((p) => !covered(w.id, p.at)) })))
    .filter(({ pts }) => pts.some(({ at: [x, y] }) => x > -60 && x < size[0] + 60 && y > -60 && y < size[1] + 60));
  const mid: Pt = [size[0] / 2, size[1] / 2];
  const centre = (pts: { at: Pt }[]) => (pts.length ? dist(pts[Math.floor(pts.length / 2)]!.at, mid) : Infinity);
  // The zone the climber tapped goes first, then the rest from the middle of the screen out.
  laid.sort((a, b) => Number(b.run.wallId === focus) - Number(a.run.wallId === focus) || centre(a.pts) - centre(b.pts));
  for (const l of laid) {
    if (!selfFits(l.pts, r) || !l.pts.every((p) => placed.every((m) => !clash(p.at, m.at, r)))) {
      counted.push(l.run);
      continue;
    }
    for (const p of l.pts) placed.push({ id: p.slot.id, wallId: l.run.wallId, run: l.run.key, index: p.slot.index, s: p.slot.s, at: p.at });
    if (l.pts.length < l.run.slots.length) hiddenCount.set(l.run.key, l.run.slots.length - l.pts.length);
  }
  return { placed, counted, d, hidden: hiddenCount };
}

/** The map's turn at the last layout, for zoomFor when the caller has no scene to hand. */
let seenAngle = 0;

/**
 * Lays out every zone's climbs on screen at this view, at round 4's size if that fits as well as the small size does.
 * Runs nearest the middle of the screen go first; a run whose climbs would touch shows its count (in `counted`).
 */
export type Zoned = { placed: Placed5[]; counted: Run[]; d: number; hidden: Map<string, number> };
export function layoutZones(walls: GymWall[], painted: Painted, angle: number, view: View, size: [number, number], focus: string | null = null): Zoned {
  seenAngle = angle;
  if (view.k < CLIMBS_K) return { placed: [], counted: [], d: 0, hidden: new Map() };
  const covered = coveredBy(painted, view);
  const big = layoutAt(walls, angle, view, size, bigD(view.k), covered, focus);
  if (!big.counted.length) return big;
  const small = layoutAt(walls, angle, view, size, SMALL_D, covered, focus);
  return small.counted.length < big.counted.length ? small : big;
}

/** The least zoom at which every run of this zone fits in one row on its own, or null past the camera's limit. */
export function zoomFor(w: GymWall, angle = seenAngle): number | null {
  const proj = project({ angle });
  const fits = (k: number, d: number) => runsOf(w, angle).every((run) => selfFits(screenSlots(run, proj, { x: 0, y: 0, k }), room(d)));
  // Round 4's size if the camera can get that close (up to 4.5), else the small size.
  for (let k = CLIMBS_K; k <= 4.5; k += 0.05) if (fits(k, bigD(k))) return k;
  for (let k = CLIMBS_K; k <= MAX_K; k += 0.05) if (fits(k, SMALL_D)) return k;
  return null;
}

// ----- zones: boundaries, labels, counts -----

/** Plan points where one zone meets the next in its structure, with the two zones that meet there. */
export const BOUNDARIES: { at: Pt; walls: string[]; pts: Pt[] }[] = (() => {
  const hits: { p: Pt; ids: string[] }[] = [];
  for (const w of PAYLOAD.walls)
    for (const o of neighbours(w)) for (const p of w.polyline) if (lineDist(p, o.polyline) < 6) hits.push({ p, ids: [w.id, o.id] });
  const groups: { pts: Pt[]; ids: Set<string> }[] = [];
  for (const { p, ids } of hits) {
    const g = groups.find((g) => dist(g.pts[0]!, p) < 10);
    if (g) {
      g.pts.push(p);
      ids.forEach((id) => g.ids.add(id));
    } else groups.push({ pts: [p], ids: new Set(ids) });
  }
  return groups.map((g) => ({ at: [g.pts.reduce((a, p) => a + p[0], 0) / g.pts.length, g.pts.reduce((a, p) => a + p[1], 0) / g.pts.length] as Pt, walls: [...g.ids], pts: g.pts }));
})();

/** "Geo 21" → "21"; a zone with no number keeps its name ("Portside"). */
export const zoneTag = (name: string) => name.match(/(\d+)$/)?.[1] ?? name;
/** Graded climbs per zone. */
export const COUNT = new Map(PAYLOAD.walls.map((w) => [w.id, (BY_WALL.get(w.id) ?? []).filter(graded).length]));
/** Each zone's place in its structure, for alternating tones. */
export const ZONE_INDEX = (() => {
  const out = new Map<string, number>();
  const byStructure = new Map<string, GymWall[]>();
  for (const w of PAYLOAD.walls) byStructure.set(STRUCTURE.get(w.id)!, [...(byStructure.get(STRUCTURE.get(w.id)!) ?? []), w]);
  for (const list of byStructure.values()) {
    const num = (w: GymWall) => Number(w.name.match(/(\d+)$/)?.[1] ?? -1);
    [...list].sort((a, b) => num(a) - num(b)).forEach((w, i) => out.set(w.id, i));
  }
  return out;
})();

/** Midpoint (by length) of a set of polylines. */
export function midOf(lines: Pt[][]): Pt | null {
  const segs = lines.flatMap((l) => l.slice(1).map((b, i) => [l[i]!, b] as [Pt, Pt]));
  let u = segs.reduce((a, [p, q]) => a + dist(p, q), 0) / 2;
  for (const [p, q] of segs) {
    const L = dist(p, q);
    if (u <= L) return L ? [p[0] + ((q[0] - p[0]) * u) / L, p[1] + ((q[1] - p[1]) * u) / L] : p;
    u -= L;
  }
  return null;
}
