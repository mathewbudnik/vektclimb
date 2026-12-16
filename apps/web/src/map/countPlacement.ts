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

export type Zone = {
  id: string;
  text: string;
  /** The zone's top edge on screen: polylines. */
  lines: Pt[][];
  /** Plastic's floor zone for the wall (where a climber stands), on screen at the wall's top height: the count goes on its side. */
  fill?: readonly Pt[];
  /** Half the label's box, px, when it is not a count (a wall name): by default `halfSize(text)`. */
  half?: Pt;
  /** The floor zone's side is only preferred, not required: a name close in, where that side holds the zone's own climbs. */
  eitherSide?: boolean;
};
/** A wall's side face on screen, by the wall (= zone) it belongs to. */
export type Face = { id: string; pts: readonly Pt[] };

/** Half the size of a count's text box (12 px, 600 weight: "26 climbs" measures 56 px). */
export const halfSize = (text: string): Pt => [(text.length * 6.2 + 2) / 2, 7.5];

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
/** The parts of some polylines inside a rect: a long wall's edge with the camera close in is mostly off screen. */
export function clipLines(lines: readonly (readonly Pt[])[], [x0, y0, x1, y1]: Box): Pt[][] {
  const out: Pt[][] = [];
  for (const l of lines) {
    let cur: Pt[] = [];
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1]!, l[i]!];
      // Liang-Barsky: the part of a→b with t in [t0, t1] is inside.
      const d: Pt = [b[0] - a[0], b[1] - a[1]];
      let [t0, t1] = [0, 1];
      const edge = (p: number, q: number) => {
        if (p === 0) return q >= 0;
        const r = q / p;
        if (p < 0) t0 = Math.max(t0, r);
        else t1 = Math.min(t1, r);
        return t0 <= t1;
      };
      const ok = edge(-d[0], a[0] - x0) && edge(d[0], x1 - a[0]) && edge(-d[1], a[1] - y0) && edge(d[1], y1 - a[1]);
      if (!ok || t1 - t0 < 1e-9) {
        if (cur.length > 1) out.push(cur);
        cur = [];
        continue;
      }
      const p: Pt = [a[0] + d[0] * t0, a[1] + d[1] * t0];
      const q: Pt = [a[0] + d[0] * t1, a[1] + d[1] * t1];
      if (cur.length === 0 || t0 > 0) {
        if (cur.length > 1) out.push(cur);
        cur = [p];
      }
      cur.push(q);
      if (t1 < 1) {
        if (cur.length > 1) out.push(cur);
        cur = [];
      }
    }
    if (cur.length > 1) out.push(cur);
  }
  return out;
}

const segDist = (p: Pt, a: Pt, b: Pt): number => {
  const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  const f = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2)) : 0;
  return len(p, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
};
/** How far a box is from some polylines, px: 0 where one enters it. */
export function boxLineDist(box: Box, lines: readonly (readonly Pt[])[]): number {
  if (clipLines(lines, box).length > 0) return 0;
  const corners: Pt[] = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]];
  const toBox = (p: Pt) => Math.hypot(Math.max(box[0] - p[0], 0, p[0] - box[2]), Math.max(box[1] - p[1], 0, p[1] - box[3]));
  let best = Infinity;
  for (const l of lines)
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1]!, l[i]!];
      best = Math.min(best, toBox(a), toBox(b), ...corners.map((c) => segDist(c, a, b)));
    }
  return best;
}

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
function floorSides(z: Zone, L: number, caps: readonly (readonly Pt[])[]): Map<number, number> {
  const out = new Map<number, number>();
  if (!z.fill) return out;
  const votes = new Map<number, number>();
  for (let s = 2; s < L; s += 6) {
    const hit = alongLines(z.lines, s);
    if (!hit) continue;
    const [a, b] = [-1, 1].map((side) => probe(hit, side)) as [Pt, Pt];
    if (caps.some((c) => inPoly(c, a) || inPoly(c, b))) continue;
    const [da, db] = [polyDist(z.fill, a), polyDist(z.fill, b)];
    if (Math.min(da, db) > 1 || Math.max(da, db) < 4) continue;
    votes.set(hit.line, (votes.get(hit.line) ?? 0) + (da < db ? -1 : 1));
  }
  for (const [k, v] of votes) if (v) out.set(k, Math.sign(v));
  return out;
}

const boxesTouch = (a: Box, b: Box, room: number) => a[0] - room < b[2] && b[0] - room < a[2] && a[1] - room < b[3] && b[1] - room < a[3];

/**
 * The count of each zone that has a clear spot, in the zones' order (the first at a spot keeps it). `caps`: every wall top's
 * outline on screen; `names`: the wall names' boxes (or, placing names, whatever they keep `room` px clear of); `faces`: the
 * walls' side faces, of which a count may cover only its own.
 */
export function placeCounts(
  zones: Zone[],
  caps: readonly (readonly Pt[])[],
  names: readonly Box[],
  size?: [number, number],
  faces: readonly Face[] = [],
  room = NAME_ROOM,
  /** A last say on a spot, given the zone and the box there. */
  ok: (z: Zone, box: Box) => boolean = () => true,
): Map<string, Pt> {
  const out = new Map<string, Pt>();
  const taken: Box[] = [];
  const sides = faces.map((f) => ({ ...f, box: f.pts.reduce<Box>((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]) }));
  for (const z of zones) {
    const L = total(z.lines);
    if (L <= 0) continue;
    const [hw, hh] = z.half ?? halfSize(z.text);
    const floorSide = floorSides(z, L, caps);
    let best: { c: Pt; cost: number } | null = null;
    for (const extra of FURTHER)
      for (const f of FRACS) {
        const hit = alongLines(z.lines, L * f);
        if (!hit) continue;
        for (const side of [-1, 1]) {
          const want = floorSide.get(hit.line);
          if (want && side !== want && !z.eitherSide) continue;
          // The normal (up the screen first), then the centre that puts the box's nearest side OUT px from the edge.
          const n: Pt = [-hit.dir[1] * side, hit.dir[0] * side];
          const reach = OUT + extra + Math.abs(n[0]) * hw + Math.abs(n[1]) * hh;
          const c: Pt = [hit.at[0] + n[0] * reach, hit.at[1] + n[1] * reach];
          const box: Box = [c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh];
          if (size && (box[0] < 2 || box[1] < 2 || box[2] > size[0] - 2 || box[3] > size[1] - 2)) continue;
          if (caps.some((p) => polyHitsBox(p, box, BAND_ROOM))) continue;
          if (sides.some((f) => f.id !== z.id && boxesTouch(box, f.box, 1) && polyHitsBox(f.pts, box, 1))) continue;
          if (names.some((b) => boxesTouch(box, b, room)) || taken.some((b) => boxesTouch(box, b, APART))) continue;
          if (!ok(z, box)) continue;
          const cost = extra * 6 + Math.abs(f - 0.5) * 20 + (n[1] > 0 ? 2 : 0) + (z.fill ? Math.min(polyDist(z.fill, probe(hit, side)), 60) * 0.5 : 0) + (want && side !== want ? 40 : 0);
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
