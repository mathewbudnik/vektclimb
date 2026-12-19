// Where each zone's count sits on the map-first gym view (owner 2026-12-14, after the wall-top change: "the counts now sit on top
// of the coloured top where a wall runs steeply"). A count is set beside its own wall: from a point on the zone's top edge it goes
// out along the edge's normal, OUT px past the edge (the band's outer edge is at most 2 px beyond it), so the gap to the band is
// the same few px whichever way the wall runs and whichever way the camera is turned. It must stay clear of every wall top (the
// caps, with room for the band's stroke), of the other counts and of the wall names, and off every other wall's sides: a count on
// another section's wall reads as that section's (glass-all all/01-rest.jpg, Pearl Portside's 24 on Arch's front). If the middle
// of the edge has no clear spot it tries other places along the edge, then a little further out, then the other side; with none
// it is left out (the wall's top is still coloured), never drawn over something. Pure screen-space geometry: ZoneEdges.tsx feeds it.
import type { Box, Pt } from './model';

/** Gap from the top edge to the count's nearest side, px. */
export const OUT = 5;
/** Room kept round a wall top (its stroke reaches up to 2 px past the cap) and between a count and a name or another count, px. */
const BAND_ROOM = 4;
const APART = 2;
/** Room between a count and a wall name: closer, the two read as one ("Geo 10", owner 2026-12-15). */
const NAME_ROOM = 12;
const FRACS = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88];
const FURTHER = [0, 3, 7];
/** How far out a label that has to be seen (`Zone.seek`) may go, on either side of its edge. */
const FAR = [...FURTHER, 14, 22, 32];

export type Zone = {
  id: string;
  /** The label, or the longest line of one with `rows` lines. */
  text: string;
  rows?: number;
  /** It has to be seen ("Being set"), so it looks further out, and past its floor zone's side. */
  seek?: boolean;
  /** The zone's top edge on screen: polylines. */
  lines: Pt[][];
  /** Plastic's floor zone for the wall (where a climber stands), on screen at the wall's top height: the count goes on its side. */
  fill?: readonly Pt[];
};
/** A wall's side face on screen, by the wall (= zone) it belongs to. */
export type Face = { id: string; pts: readonly Pt[] };

/** Half the size of a count's text box (12 px digits, 600 weight), `rows` lines high. */
export const halfSize = (text: string, rows = 1): Pt => [(text.length * 7.4 + 2) / 2, 7.5 * rows];

const len = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The point `s` px along the polylines (all of them end to end), the direction of travel there, taken over ±6 px, and which polyline it is on. */
export function alongLines(lines: Pt[][], s: number): { at: Pt; dir: Pt; line: number } | null {
  const at = (u: number): [Pt, number] | null => {
    let left = u;
    for (const [k, l] of lines.entries())
      for (let i = 1; i < l.length; i++) {
        const L = len(l[i - 1]!, l[i]!);
        if (left <= L) return [L ? [l[i - 1]![0] + ((l[i]![0] - l[i - 1]![0]) * left) / L, l[i - 1]![1] + ((l[i]![1] - l[i - 1]![1]) * left) / L] : l[i]!, k];
        left -= L;
      }
    return null;
  };
  const hit = at(s);
  if (!hit) return null;
  const [p, line] = hit;
  const a = at(Math.max(0, s - 6))?.[0] ?? p;
  const b = at(s + 6)?.[0] ?? p;
  const d = len(a, b);
  return d > 1e-6 ? { at: p, dir: [(b[0] - a[0]) / d, (b[1] - a[1]) / d], line } : null;
}

const total = (lines: Pt[][]) => lines.reduce((n, l) => n + l.slice(1).reduce((m, p, i) => m + len(l[i]!, p), 0), 0);

/** Does the polygon touch the box (grown by `room`)? Vertices in the box, box corners in the polygon, or edges crossing. */
export function polyHitsBox(poly: readonly Pt[], box: Box, room: number): boolean {
  const [x0, y0, x1, y1] = [box[0] - room, box[1] - room, box[2] + room, box[3] + room];
  let [px0, py0, px1, py1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of poly) [px0, py0, px1, py1] = [Math.min(px0, p[0]), Math.min(py0, p[1]), Math.max(px1, p[0]), Math.max(py1, p[1])];
  if (px1 < x0 || px0 > x1 || py1 < y0 || py0 > y1) return false;
  if (poly.some((p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1)) return true;
  const inside = (q: Pt) => inPoly(poly, q);
  if (([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Pt[]).some(inside)) return true;
  const rect: Pt[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const cross = (a: Pt, b: Pt, c: Pt, d: Pt) => {
    const o = (p: Pt, q: Pt, r: Pt) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
  };
  for (let i = 0; i < poly.length; i++) for (let j = 0; j < 4; j++) if (cross(poly[i]!, poly[(i + 1) % poly.length]!, rect[j]!, rect[(j + 1) % 4]!)) return true;
  return false;
}

const inPoly = (poly: readonly Pt[], q: Pt) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** How far a point is from a polygon: 0 inside it. */
function polyDist(poly: readonly Pt[], q: Pt): number {
  if (inPoly(poly, q)) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i]!, poly[(i + 1) % poly.length]!];
    const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const f = L2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L2)) : 0;
    best = Math.min(best, len(q, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]));
  }
  return best;
}
/** Steps off the edge used to tell which side the floor zone is on, px. */
const PROBE = OUT + 4;
const probe = (hit: { at: Pt; dir: Pt }, side: number): Pt => [hit.at[0] - hit.dir[1] * side * PROBE, hit.at[1] + hit.dir[0] * side * PROBE];

/**
 * Which side of each of a zone's polylines its Plastic floor zone is on (owner 2026-12-15: counts behind Comp Wall read as
 * the wrong zone), by a vote along the line: a spot counts where the floor zone is just off one side and clearly not off
 * the other, and not under a wall top (Pearl's floor zone is its own top). A line with no such spot has no side.
 */
function floorSides(z: Zone, L: number, caps: readonly Boxed[]): Map<number, number> {
  const out = new Map<number, number>();
  if (!z.fill) return out;
  const votes = new Map<number, number>();
  for (let s = 2; s < L; s += 6) {
    const hit = alongLines(z.lines, s);
    if (!hit) continue;
    const [a, b] = [-1, 1].map((side) => probe(hit, side)) as [Pt, Pt];
    if (caps.some((c) => (inBox(c.box, a) && inPoly(c.pts, a)) || (inBox(c.box, b) && inPoly(c.pts, b)))) continue;
    const [da, db] = [polyDist(z.fill, a), polyDist(z.fill, b)];
    if (Math.min(da, db) > 1 || Math.max(da, db) < 4) continue;
    votes.set(hit.line, (votes.get(hit.line) ?? 0) + (da < db ? -1 : 1));
  }
  for (const [k, v] of votes) if (v) out.set(k, Math.sign(v));
  return out;
}

/** A shape and the box round it: most shapes are nowhere near, and the box says so at once. */
type Boxed = { pts: readonly Pt[]; box: Box };
const boxOfPts = (pts: readonly Pt[]): Box => pts.reduce<Box>((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const inBox = (b: Box, q: Pt) => q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3];

const boxesTouch = (a: Box, b: Box, room: number) => a[0] - room < b[2] && b[0] - room < a[2] && a[1] - room < b[3] && b[1] - room < a[3];

/**
 * The count of each zone that has a clear spot, in the zones' order (the first at a spot keeps it). `caps`: every wall top's
 * outline on screen; `names`: the wall names' boxes; `faces`: the walls' side faces, of which a count may cover only its own.
 */
export function placeCounts(zones: Zone[], caps: readonly (readonly Pt[])[], names: readonly Box[], size?: [number, number], faces: readonly Face[] = []): Map<string, Pt> {
  const out = new Map<string, Pt>();
  const taken: Box[] = [];
  const sides = faces.map((f) => ({ ...f, box: boxOfPts(f.pts) }));
  const tops = caps.map((pts): Boxed => ({ pts, box: boxOfPts(pts) }));
  for (const z of zones) {
    const L = total(z.lines);
    if (L <= 0) continue;
    const [hw, hh] = halfSize(z.text, z.rows);
    const outs = z.seek ? FAR : FURTHER;
    // This runs as the map comes to rest, with a finger often about to move it again: an edge too far off the screen for
    // any of its spots to be on it is passed over, and so (below) is a spot that can't beat the best one so far.
    if (size) {
      const b = boxOfPts(z.lines.flat());
      const reach = OUT + outs.at(-1)! + hw + hh;
      if (b[2] + reach < 0 || b[0] - reach > size[0] || b[3] + reach < 0 || b[1] - reach > size[1]) continue;
    }
    const floorSide = floorSides(z, L, tops);
    const hits = FRACS.map((f) => alongLines(z.lines, L * f));
    let best: { c: Pt; cost: number } | null = null;
    for (const extra of outs)
      for (const [i, f] of FRACS.entries()) {
        const hit = hits[i];
        if (!hit) continue;
        for (const side of [-1, 1]) {
          const want = floorSide.get(hit.line);
          if (want && side !== want && !z.seek) continue;
          // The normal (up the screen first), then the centre that puts the box's nearest side OUT px from the edge.
          const n: Pt = [-hit.dir[1] * side, hit.dir[0] * side];
          const base = extra * 6 + Math.abs(f - 0.5) * 20 + (n[1] > 0 ? 2 : 0);
          if (best && base >= best.cost) continue;
          const reach = OUT + extra + Math.abs(n[0]) * hw + Math.abs(n[1]) * hh;
          const c: Pt = [hit.at[0] + n[0] * reach, hit.at[1] + n[1] * reach];
          const box: Box = [c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh];
          if (size && (box[0] < 2 || box[1] < 2 || box[2] > size[0] - 2 || box[3] > size[1] - 2)) continue;
          if (tops.some((p) => boxesTouch(box, p.box, BAND_ROOM + 1) && polyHitsBox(p.pts, box, BAND_ROOM))) continue;
          if (sides.some((f) => f.id !== z.id && boxesTouch(box, f.box, 1) && polyHitsBox(f.pts, box, 1))) continue;
          if (names.some((b) => boxesTouch(box, b, NAME_ROOM)) || taken.some((b) => boxesTouch(box, b, APART))) continue;
          const cost = base + (z.fill ? Math.min(polyDist(z.fill, probe(hit, side)), 60) * 0.5 : 0);
          if (!best || cost < best.cost) best = { c, cost };
        }
      }
    if (best) {
      out.set(z.id, best.c);
      taken.push([best.c[0] - hw, best.c[1] - hh, best.c[0] + hw, best.c[1] + hh]);
    }
  }
  return out;
}
