// The numbers behind the phone wall page (zone/WallSwipe over WallView3D): where each climb's pill sits on the wall's
// face, the order the climbs stand in, and the turn that shows them. A climb keeps the spot its setter gave it and is
// only lifted from the floor to the middle of its face, as the climber map draws it. Pure.
import { pinOnParts, projector, wallParts, buildFaces, type Part } from '@vekt/geometry';
import { SNAP } from '../../map/camera';
import { facing } from '../../map/liveOverlay';
import { isThin, oneSide } from '../../map/zoneEdgeGeometry';
import { boxOf, fitZoom } from '../wallCamera';

type Pt = [number, number];
type Wall = { polyline: Pt[]; parts?: Part[] | null; zone?: Pt[] | null };
/** `n`: the way its face looks, in plan; none on a rib, which shows from both sides. `part`: which piece. */
export type FaceSpot = { id: string; at: [number, number, number]; n: Pt | null; part: number };

/** A climb shows while its face is turned at least this far toward the viewer (map/liveOverlay `facing`). */
const SEEN = 0.12;
export const seenAt = (s: Pick<FaceSpot, 'n'>, angle: number): boolean => !s.n || facing(angle, s.n) > SEEN;

type Edge = { a: Pt; b: Pt; from: number; len: number; n: Pt | null };

/** A line as its edges, each with how far along it starts and, with `out`, the way it looks out. */
function edgesAlong(line: Pt[], out: boolean): Edge[] {
  let from = 0;
  return line.slice(1).flatMap((b, i): Edge[] => {
    const a = line[i]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.01) return [];
    from += len;
    return [{ a, b, from: from - len, len, n: out ? [b[1] - a[1], a[0] - b[0]] : null }];
  });
}

/** The edge nearest a point, and how far along the line the nearest place on it is. */
function nearest(list: Edge[], p: Pt): { off: number; edge: number; t: number } {
  let best = { off: Infinity, edge: 0, t: 0 };
  list.forEach((e, edge) => {
    const [dx, dy] = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
    const f = Math.max(0, Math.min(1, ((p[0] - e.a[0]) * dx + (p[1] - e.a[1]) * dy) / (e.len * e.len)));
    const off = Math.hypot(p[0] - e.a[0] - f * dx, p[1] - e.a[1] - f * dy);
    if (off < best.off - 1e-6) best = { off, edge, t: e.from + f * e.len };
  });
  return best;
}

/** How far in front of the line these points stand, all told: below 0, most are behind it. */
const inFront = (list: Edge[], points: Pt[]): number =>
  points.reduce((sum, p) => {
    const e = list[nearest(list, p).edge]!;
    return sum + ((p[0] - e.a[0]) * e.n![0] + (p[1] - e.a[1]) * e.n![1]) / e.len;
  }, 0);

/**
 * A piece as the faces its climbs stand on. Outlines are all read with their outside on the same hand. A thin wall is
 * climbed on one side, the one its floor zone and its climbs' spots are on, so a spot a little behind its line is still
 * on that side (`alone`: not so on the Arch, whose pieces are climbed all round). `loop`: the faces go right round.
 */
function facesOf(p: Part, alone: boolean, pins: Pt[], zone: Pt[]): { list: Edge[]; loop: boolean } {
  if (p.kind === 'rib') return { list: edgesAlong(p.line, false), loop: false };
  if (alone && isThin(p.poly)) {
    const side = oneSide(p.poly);
    const list = edgesAlong(side, true);
    return { list: inFront(list, [...pins, ...zone]) < 0 ? edgesAlong([...side].reverse(), true) : list, loop: false };
  }
  const pts = [...p.poly, p.poly[0]!];
  const area = pts.slice(1).reduce((sum, b, i) => sum + pts[i]![0] * b[1] - b[0] * pts[i]![1], 0);
  return { list: edgesAlong(area < 0 ? pts.reverse() : pts, true), loop: true };
}

/** The room a pill wants along its face, plan units. */
const ROOM = 14;

/**
 * Places along one line at least `gap` apart, each as near its own as that allows, between `lo` and `hi`. With no room for
 * that, they are even.
 */
export function spread(at: number[], gap: number, lo: number, hi: number): number[] {
  const g = Math.min(gap, (hi - lo) / at.length);
  // Less its turn's worth of gaps, each place only has to be no less than the one before: runs that clash share their middle.
  const runs: { sum: number; n: number }[] = [];
  at.forEach((t, i) => {
    runs.push({ sum: t - i * g, n: 1 });
    while (runs.length > 1 && runs.at(-2)!.sum / runs.at(-2)!.n > runs.at(-1)!.sum / runs.at(-1)!.n) {
      const last = runs.pop()!;
      runs.at(-1)!.sum += last.sum;
      runs.at(-1)!.n += last.n;
    }
  });
  const room = [lo + g / 2, Math.max(lo + g / 2, hi - g / 2 - (at.length - 1) * g)] as const;
  return runs.flatMap((r) => Array.from({ length: r.n }, () => Math.max(room[0], Math.min(room[1], r.sum / r.n)))).map((q, i) => q + i * g);
}

/**
 * Each placed climb on the face nearest its spot. Climbs whose spots fall on nearly the same place (a corner with a fan of
 * spots in front of it) stand side by side along the wall, in their order. They come back piece by piece, in order along each.
 */
export function faceSpots(wall: Wall, climbs: { id: string; pin: Pt | null }[], height: number): FaceSpot[] {
  const parts = wallParts(wall);
  const faces = parts.map((p) => facesOf(p, parts.length === 1, climbs.flatMap((c) => (c.pin ? [c.pin] : [])), wall.zone ?? []));
  const near = climbs.flatMap((c) => {
    if (!c.pin) return [];
    const pin = c.pin;
    const at = faces.map((f, part) => ({ id: c.id, part, ...nearest(f.list, pin) }));
    return [at.reduce((a, b) => (b.off < a.off - 1e-6 ? b : a))];
  });
  return parts.flatMap((p, part): FaceSpot[] => {
    const { list, loop } = faces[part]!;
    const on = near.filter((s) => s.part === part).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
    if (on.length === 0) return [];
    const round = list.at(-1)!.from + list.at(-1)!.len;
    if (loop) {
      // A loop of faces starts after its widest stretch with no climbs (the back of the wall).
      const gaps = on.map((s, i) => (i === 0 ? s.t - on.at(-1)!.t + round : s.t - on[i - 1]!.t));
      const start = gaps.indexOf(Math.max(...gaps));
      on.push(...on.splice(0, start).map((s) => ({ ...s, t: s.t + round })));
    }
    const end = list[on.at(-1)!.edge]!;
    const lap = on.at(-1)!.t >= round + 1e-6 ? round : 0;
    const places = spread(on.map((s) => s.t), ROOM, list[on[0]!.edge]!.from, Math.max(on.at(-1)!.t, end.from + end.len + lap));
    return on.map((s, i) => {
      const t = loop ? places[i]! % round : places[i]!;
      const e = [...list].reverse().find((x) => x.from <= t) ?? list[0]!;
      const f = Math.min(1, (t - e.from) / e.len);
      return { id: s.id, at: pinOnParts([e.a[0] + (e.b[0] - e.a[0]) * f, e.a[1] + (e.b[1] - e.a[1]) * f], [p], height), n: e.n, part };
    });
  });
}

/** For each pill, 1 with clear room to its nearest neighbour and less as they overlap (`pill`: its width and height, as `at`). */
export const roomFor = (at: Pt[], pill: [number, number]): number[] =>
  at.map((a, j) => Math.min(1, ...at.map((b, m) => (m === j ? 1 : Math.max(Math.abs(a[0] - b[0]) / pill[0], Math.abs(a[1] - b[1]) / pill[1])))));
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
/** How much smaller a crowded wall's pills are drawn, so one doesn't cover the next one's grade. */
export const shrinkFor = (at: Pt[], pill: [number, number]): number => Math.max(0.7, mean(roomFor(at, pill)));

/** How far a turn may be from the last one tried. */
const STEP = SNAP / 2;

/**
 * The turn that shows `id`, and most of the others with it, with the most room between their pills: from `from`, the
 * smaller turn where two are as good. A wall whose climbs go right round it has no one turn for them all, so the turn
 * follows the climb picked; while the wall's best turn already shows that climb, it stays there.
 */
export function turnFor(wall: Wall, spots: FaceSpot[], height: number, from: number, id?: string, screen: [number, number] = [390, 290], pill: [number, number] = [32, 20]): number {
  const picked = spots.find((s) => s.id === id);
  const parts = wallParts(wall);
  const tried = Array.from({ length: 16 }, (_, i) => {
    const k = i > 8 ? i - 16 : i;
    const angle = from + k * STEP;
    const proj = projector({ angle });
    const zoom = fitZoom(boxOf(buildFaces(parts, height, { angle }).flatMap((f) => f.pts)), screen);
    const at = spots.filter((s) => seenAt(s, angle)).map((s) => proj(...s.at));
    return { angle, score: roomFor(at, [pill[0] / zoom, pill[1] / zoom]).reduce((a, b) => a + b, 0) / Math.max(1, spots.length) - Math.abs(k) * 0.01 };
  }).sort((a, b) => b.score - a.score);
  return (tried.find((t) => !picked || seenAt(picked, t.angle)) ?? tried[0]!).angle;
}

/** The climbs left to right as you stand facing the wall, piece by piece; those with no spot yet come last, in the order given. */
export function inWallOrder<C extends { id: string }>(climbs: C[], spots: FaceSpot[], wall: Wall, angle: number): C[] {
  const proj = projector({ angle });
  const groups = wallParts(wall).map((p, part) => {
    const on = spots.filter((s) => s.part === part);
    // Every outline runs right to left for someone facing it; a rib is read from whichever end is on the left.
    const backward = p.kind === 'block' || (on.length > 1 && proj(...on[0]!.at)[0] > proj(...on.at(-1)!.at)[0]);
    return backward ? on.reverse() : on;
  });
  const middle = (g: FaceSpot[]) => mean(g.map((s) => proj(...s.at)[0]));
  const rank = new Map(
    groups
      .filter((g) => g.length)
      .sort((a, b) => middle(a) - middle(b))
      .flat()
      .map((s, i) => [s.id, i]),
  );
  return climbs.map((c, i) => ({ c, at: rank.get(c.id) ?? rank.size + i })).sort((a, b) => a.at - b.at).map((x) => x.c);
}
