// The Traffic heat as a band along the walls (owner 2026-12-16: "a shape that spreads along the walls", not a round blob).
// Heat lives on each wall's footprint: every busy climb warms the outline a little way each side of it, so neighbouring busy
// stretches run together into one band. The floor's heat at a point is then the outline's heat
// at the nearest point of a footprint segment, fading to nothing within about one wall height (walls are 40 units tall).
import { wallParts, type Part } from '@vekt/geometry';
import type { Pt } from './model';

/** How the heat prints (map/HeatCanvas.tsx): a band on the floor, the band plus dots up the faces, or the band plus a faint wash. */
export const HEAT_STYLES = ['band', 'face', 'wash'] as const;
export type HeatStyle = (typeof HEAT_STYLES)[number];
/** The owner's pick of the three (2026-12-16 variants): the band, with the heat climbing the wall faces. */
export const DEFAULT_HEAT_STYLE: HeatStyle = 'face';

/** A climb of heat `w` warms its wall this far each way along the outline (plan units): the busiest stretches reach furthest. */
export const spreadOf = (w: number) => 16 + 40 * w ** 1.5;
/** The outline is cut into pieces no longer than this; the heat is straight-line between their ends. */
const PIECE = 6;
/** How far out from the wall a stretch of heat `h` reaches: about a third of a wall height when faint, nearly a wall height and a half at the hottest. */
export const reachOf = (h: number) => 12 + 44 * h ** 1.6;
/** The wash style's faint floor heat reaches this much further, at this strength. */
const WASH_REACH = 2;
const WASH = 0.38;

/** Distance from `p` to the segment a–b, how far along it the nearest point is (0 to 1), and which side `p` is on (the sign of the cross product). */
export function segDist(p: Pt, a: Pt, b: Pt): { d: number; t: number; side: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return { d: Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t, side: dx * (p[1] - a[1]) - dy * (p[0] - a[0]) };
}

/** How the floor fades out from a wall of heat `h`: full at the face, nothing at `reach`; the hottest stay bright further out. */
export const falloff = (d: number, reach: number, h = 0) => (d >= reach ? 0 : (1 - d / reach) ** (1.5 - 0.9 * h));

/**
 * A piece of a wall's footprint and its heat at each end. `out` is the sign of the side the floor is on (a block's outside),
 * 0 for a rib (floor both sides). `wide` scales how far out the heat reaches (reachOf): 1 unless set (stretchWidth).
 */
export type HeatRun = { a: Pt; b: Pt; ha: number; hb: number; out: number; wide?: number };

/** A stretch of wall above this share of its own outline's peak heat counts as hot (stretchWidth), so a faint wall is measured like a busy one. */
const HOT = 0.25;
/** A hot stretch this long (plan units) or longer reaches its full width out from the wall. */
const FULL_STRETCH = 200;
/** The narrowest a short hot stretch gets, as a share of its full reach. */
const MIN_WIDE = 0.5;
/**
 * How far out a wall's heat reaches, as a share of reachOf, from its longest hot stretch along the outline (owner 2026-12-16:
 * Traffic was "just glowing circles... doesn't flow with the wall"). Live, a week is a handful of lone sends: a lone send's
 * hot stretch is about a hundred units long, and at full reach (56, as far as it spreads along) it printed as a disc round
 * its climb. A short stretch is drawn narrower, so it reads as a band along its wall; a long busy stretch keeps the full reach.
 */
export const stretchWidth = (longest: number): number => Math.max(MIN_WIDE, Math.min(1, longest / FULL_STRETCH));

/** The longest run of hot pieces end to end, round the join too for a closed outline. `lens` and `hot` are per piece, in order. */
function longestHot(lens: number[], hot: boolean[], closed: boolean): number {
  if (hot.length === 0) return 0;
  if (hot.every(Boolean)) return lens.reduce((a, b) => a + b, 0);
  let best = 0;
  let cur = 0;
  // A closed outline is walked twice over so a stretch across the join is counted whole.
  const n = closed ? hot.length * 2 : hot.length;
  for (let i = 0; i < n; i++) {
    const k = i % hot.length;
    cur = hot[k] ? cur + lens[k]! : 0;
    best = Math.max(best, cur);
  }
  return best;
}

/** A climb on the floor plan (at the foot of its wall) and its heat, 0 to 1. */
export type WallSpot = { x: number; y: number; w: number };

type Chain = { pts: Pt[]; closed: boolean; out: number };

function chainOf(part: Part): Chain {
  const closed = part.kind === 'block';
  const ring = part.kind === 'block' ? part.poly : part.line;
  let area = 0;
  if (closed) for (let i = 0; i < ring.length; i++) area += ring[i]![0] * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * ring[i]![1];
  // The inside of a ring with positive area is on the left of each edge (cross > 0), so the floor is on the negative side.
  return { pts: closed ? [...ring, ring[0]!] : ring, closed, out: closed ? (area > 0 ? -1 : 1) : 0 };
}

/** How far `p` is from the nearest point of the chain. */
const distTo = (c: Chain, p: Pt) => Math.min(...c.pts.slice(1).map((b, i) => segDist(p, c.pts[i]!, b).d));

/**
 * The heat of a wall's outline at point `p` on it: the hottest climb's, eased off with the distance to it, so a busy climb
 * warms `spreadOf` each way and two busy neighbours meet in one band. Straight-line distance, not along the outline: most walls
 * are panels about 4 units thick, and their climbs are pinned to one long side (all of Zone 12's are), but a climb's mark reads
 * as on whichever face is toward the camera, so its heat warms both faces and the floor on both sides. A block much thicker
 * than the spread keeps its heat on the side the climb is on.
 */
function alongHeat(placed: WallSpot[], p: Pt): number {
  let h = 0;
  for (const q of placed) {
    const ds = Math.hypot(q.x - p[0], q.y - p[1]);
    const spread = spreadOf(q.w);
    if (ds < spread) h = Math.max(h, q.w * (1 - (ds / spread) ** 2));
  }
  return h;
}

/** A wall's outline heat: per block edge, the heat at evenly spaced points along it, keyed like the wall's faces (`part.edge`). */
export type EdgeHeat = Map<string, number[]>;

/** The runs of one wall's footprint that carry heat, and its block edges' heat (for printing up the faces). Spots are this wall's climbs. */
export function wallRuns(wall: { polyline: Pt[]; parts?: Part[] | null }, spots: WallSpot[]): { runs: HeatRun[]; edges: EdgeHeat } {
  const runs: HeatRun[] = [];
  const edges: EdgeHeat = new Map();
  const chains = wallParts(wall).map(chainOf);
  // Each climb belongs to the part it stands nearest.
  const placed = chains.map(() => [] as WallSpot[]);
  for (const sp of spots) {
    if (sp.w <= 0.01) continue;
    const ds = chains.map((c) => distTo(c, [sp.x, sp.y]));
    placed[ds.indexOf(Math.min(...ds))]?.push(sp);
  }
  chains.forEach((c, k) => {
    if (placed[k]!.length === 0) return;
    const mine: HeatRun[] = [];
    const lens: number[] = [];
    const peaks: number[] = [];
    for (let i = 0; i < c.pts.length - 1; i++) {
      const a = c.pts[i]!;
      const b = c.pts[i + 1]!;
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / PIECE));
      const pts = Array.from({ length: n + 1 }, (_, j): Pt => [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
      const hs = pts.map((q) => alongHeat(placed[k]!, q));
      if (c.closed) edges.set(`${k}.${i}`, hs);
      for (let j = 0; j < n; j++) {
        lens.push(Math.hypot(pts[j + 1]![0] - pts[j]![0], pts[j + 1]![1] - pts[j]![1]));
        peaks.push(Math.max(hs[j]!, hs[j + 1]!));
        if (hs[j]! > 0.01 || hs[j + 1]! > 0.01) mine.push({ a: pts[j]!, b: pts[j + 1]!, ha: hs[j]!, hb: hs[j + 1]!, out: c.out });
      }
    }
    const top = Math.max(...peaks);
    const wide = stretchWidth(longestHot(lens, peaks.map((h) => h > HOT * top), c.closed));
    for (const r of mine) runs.push(wide < 1 ? { ...r, wide } : r);
  });
  return { runs, edges };
}

/** The heat of one run at floor point `p`: its heat at the nearest point, faded with the distance out. Nothing on the inside of a block. */
export function runHeat(r: HeatRun, p: Pt, style: HeatStyle = 'band'): number {
  const { d, t, side } = segDist(p, r.a, r.b);
  if (r.out !== 0 && d > 0.5 && Math.sign(side) !== r.out) return 0;
  const h = r.ha + (r.hb - r.ha) * t;
  const reach = reachOf(h) * (r.wide ?? 1);
  const band = h * falloff(d, reach, h);
  return style === 'wash' ? Math.max(band, WASH * h * falloff(d, reach * WASH_REACH) ** 1.3) : band;
}

/** The floor's heat at any plan point, from every run within reach (the hottest wins), bucketed so a point only looks at runs near it. */
export function floorField(runs: HeatRun[], style: HeatStyle): (x: number, y: number) => number {
  // Each run is filed in every small cell its own reach touches, hottest first, so a point reads one cell and stops at the
  // first run that cannot beat what it has. The filing is done once per heat; the lookups run for every dot of every redraw.
  const cell = 8;
  const key = (i: number, j: number) => (i + 1000) * 4096 + (j + 1000);
  const cells = new Map<number, HeatRun[]>();
  const hot = [...runs].sort((p, q) => Math.max(q.ha, q.hb) - Math.max(p.ha, p.hb));
  for (const r of hot) {
    const reach = reachOf(Math.max(r.ha, r.hb)) * (r.wide ?? 1) * (style === 'wash' ? WASH_REACH : 1);
    const i0 = Math.floor((Math.min(r.a[0], r.b[0]) - reach) / cell);
    const i1 = Math.floor((Math.max(r.a[0], r.b[0]) + reach) / cell);
    const j0 = Math.floor((Math.min(r.a[1], r.b[1]) - reach) / cell);
    const j1 = Math.floor((Math.max(r.a[1], r.b[1]) + reach) / cell);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const list = cells.get(key(i, j));
        if (list) list.push(r);
        else cells.set(key(i, j), [r]);
      }
  }
  return (x, y) => {
    const list = cells.get(key(Math.floor(x / cell), Math.floor(y / cell)));
    if (!list) return 0;
    let best = 0;
    for (const r of list) {
      if (Math.max(r.ha, r.hb) <= best) break;
      best = Math.max(best, runHeat(r, [x, y], style));
    }
    return Math.min(1, best);
  };
}

/** The gym's heat: the floor field and, per wall, its block edges' heat. Worked out once per payload and heat, not per view. */
export type GymHeat = { field: (x: number, y: number) => number; edges: Map<string, EdgeHeat> };
export function gymHeat(walls: { id: string; polyline: Pt[]; parts?: Part[] | null }[], spots: (WallSpot & { wallId: string })[], style: HeatStyle): GymHeat {
  const runs: HeatRun[] = [];
  const edges = new Map<string, EdgeHeat>();
  for (const w of walls) {
    const mine = spots.filter((s) => s.wallId === w.id && s.w > 0.01);
    if (mine.length === 0) continue;
    const r = wallRuns(w, mine);
    runs.push(...r.runs);
    edges.set(w.id, r.edges);
  }
  return { field: floorField(runs, style), edges };
}

/** Heat at `t` (0 to 1) along an edge's evenly spaced samples. */
export function edgeHeatAt(hs: number[], t: number): number {
  const f = Math.max(0, Math.min(1, t)) * (hs.length - 1);
  const i = Math.min(hs.length - 2, Math.floor(f));
  return hs[i]! + (hs[i + 1]! - hs[i]!) * (f - i);
}

/** How strongly a face prints at height fraction `u` (0 floor, 1 top) where its wall's heat is `h`: the hottest stretch climbs the whole face, a faint one only its foot. */
export const faceHeat = (h: number, u: number) => h * Math.max(0, 1 - u / (0.1 + 0.9 * h)) ** 0.8;
