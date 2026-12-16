// Zone edges for the map-first gym view (owner 2026-12-14): each zone (Plastic wall row) is a segment along the top
// edge of its wall, in its wall's colour from the shared table. Pure plan-space geometry here; ZoneEdges.tsx projects it,
// leaves the gap to the next zone (4 px on screen, as the lab's R5 does) and draws it.
import { wallParts } from '@vekt/geometry';
import { accentFor, familyOfZone, plasticName, type GymClimb, type GymSlug, type GymWall, type WallFamily } from '@vekt/shared';
import { graded, type Pt } from './model';

/** A wall whose outline is thinner than this (area over half the perimeter) reads as one line. */
const THIN = 9;

/** A plan point and its height. */
export type Pt3 = [x: number, y: number, z: number];

export type ZoneEdge = {
  wallId: string;
  name: string;
  family: WallFamily;
  colour: string;
  /** Plan polylines along the wall's top edge. */
  lines: Pt3[][];
  /** The middle of the lines by length, where the count sits. */
  mid: Pt3;
  /** Graded climbs in the zone. */
  count: number;
};

const dist = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
const length = (l: readonly (readonly number[])[]) => l.slice(1).reduce((n, p, i) => n + dist(l[i]!, p), 0);
function segDist(p: Pt, a: Pt, b: Pt): number {
  const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  const f = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2)) : 0;
  return dist(p, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
}
/** Distance from a point to a polyline. */
export const lineDist = (p: Pt, line: Pt[]): number => Math.min(...line.slice(1).map((b, i) => segDist(p, line[i]!, b)));

const area = (poly: Pt[]) => Math.abs(poly.reduce((s, p, i) => s + p[0] * poly[(i + 1) % poly.length]![1] - poly[(i + 1) % poly.length]![0] * p[1], 0)) / 2;
const perimeter = (poly: Pt[]) => poly.reduce((s, p, i) => s + dist(p, poly[(i + 1) % poly.length]!), 0);
export const isThin = (poly: Pt[]) => area(poly) / (perimeter(poly) / 2) < THIN;

/**
 * One long side of a thin wall. Its outline runs out along one face, across a short end, back along the other and
 * across the other end: the side is the longer stretch between the two short ends that sit furthest apart.
 */
export function oneSide(poly: Pt[]): Pt[] {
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
    const [i, j] = best;
    const inner = poly.slice(i + 1, j + 1);
    const outer = [...poly.slice(j + 1), ...poly.slice(0, i + 1)];
    return length(outer) > length(inner) ? outer : inner;
  }
  let tip = 0;
  poly.forEach((p, i) => {
    if (dist(p, poly[0]!) > dist(poly[tip]!, poly[0]!)) tip = i;
  });
  return poly.slice(0, tip + 1);
}

/** Where a zone's top edge runs, in plan space: a rib's line (flat at the wall's height, as the lab's R5 draws it), a thin wall's long side, or a block's outline less the edges it shares with a neighbour zone and its short ends. */
export function topEdges(wall: Pick<GymWall, 'polyline' | 'parts' | 'prism'>, neighbours: Pt[][]): Pt3[][] {
  const h = wall.prism.height;
  const flat = (l: Pt[]): Pt3[] => l.map(([x, y]) => [x, y, h]);
  const out: Pt3[][] = [];
  for (const part of wallParts(wall)) {
    if (part.kind === 'rib') {
      out.push(flat(part.line));
      continue;
    }
    const poly = part.poly.length > 2 && dist(part.poly[0]!, part.poly[part.poly.length - 1]!) < 0.5 ? part.poly.slice(0, -1) : part.poly;
    if (isThin(poly)) {
      out.push(flat(oneSide(poly)));
      continue;
    }
    const n = poly.length;
    const skip = (i: number) => {
      const [a, b] = [poly[i]!, poly[(i + 1) % n]!];
      return dist(a, b) < 0.5 || neighbours.some((o) => lineDist(a, o) < 3 && lineDist(b, o) < 3);
    };
    // Start just after a skipped edge so a chain begins at an end.
    let start = 0;
    for (let i = 0; i < n; i++) if (skip(i)) start = (i + 1) % n;
    let cur: Pt[] = [];
    for (let j = 0; j < n; j++) {
      const i = (start + j) % n;
      if (skip(i)) {
        if (cur.length > 1) out.push(flat(cur));
        cur = [];
      } else cur = cur.length ? [...cur, poly[(i + 1) % n]!] : [poly[i]!, poly[(i + 1) % n]!];
    }
    if (cur.length > 1) out.push(flat(cur));
  }
  return out;
}

/** The middle of some polylines by length. */
export function midOf(lines: Pt3[][]): Pt3 | null {
  const segs = lines.flatMap((l) => l.slice(1).map((b, i) => [l[i]!, b] as [Pt3, Pt3]));
  let u = segs.reduce((a, [p, q]) => a + dist(p, q), 0) / 2;
  for (const [p, q] of segs) {
    const L = dist(p, q);
    if (u <= L) return L ? [p[0] + ((q[0] - p[0]) * u) / L, p[1] + ((q[1] - p[1]) * u) / L, p[2] + ((q[2] - p[2]) * u) / L] : p;
    u -= L;
  }
  return null;
}

/** Each wall's top edges in plan space (`topEdges`, with the walls of its own zone as neighbours), by wall id. */
export function wallEdgeLines(walls: GymWall[]): Map<string, Pt3[][]> {
  return new Map(
    walls.map((w) => {
      const neighbours = walls.filter((o) => o.id !== w.id && w.regionId !== null && o.regionId === w.regionId).map((o) => o.polyline);
      return [w.id, topEdges(w, neighbours).filter((l) => l.length > 1)];
    }),
  );
}

/** Every zone with a colour family (a wall's name is the one on screen, "Comp Wall 13", or Plastic's, "Zone 13"): its segments, colour and graded count. A zone with no family is left out (the map keeps its look). */
export function zoneEdges(slug: GymSlug, walls: GymWall[], climbs: Pick<GymClimb, 'wallId' | 'gradeNumeric'>[]): ZoneEdge[] {
  const counts = new Map<string, number>();
  for (const c of climbs) if (graded(c)) counts.set(c.wallId, (counts.get(c.wallId) ?? 0) + 1);
  const edges = wallEdgeLines(walls);
  return walls.flatMap((w) => {
    const family = familyOfZone(slug, plasticName(w.name));
    if (!family) return [];
    const lines = edges.get(w.id)!;
    const mid = midOf(lines);
    return mid ? [{ wallId: w.id, name: w.name, family, colour: accentFor(family, 'medium'), lines, mid, count: counts.get(w.id) ?? 0 }] : [];
  });
}
