// Where the map-first wall names go (owner 2026-12-15: "Hummingbird 12 · 8" and "Hummingbird 7 · 15" floated in empty floor).
// A name used to be placed around the bounding box of its wall; a long diagonal wall's box corner is far from the wall, so the
// name landed beside nothing, or beside a neighbour. Now a name is set beside its own wall's top (the outline of its top face,
// so either long side will do), out along the outline's normal, the floor side preferred, as the zone counts are set
// (countPlacement.ts), using only the part on screen, and never nearer another wall's top than its own. A structure's
// name (the gym view) goes beside its middle piece, or the next piece out that has room. A name with no clear spot is left out.
import { plasticName, structureOf, type GymPayload, type GymSlug, type GymWall } from '@vekt/shared';
import { project } from './geometry';
import { boxLineDist, clipLines, placeCounts, type Face, type Zone } from './countPlacement';
import { toScreen, type Box, type Pt, type View } from './model';
import type { PlacedWall } from './viewWalls';

export const LABEL_H = 20;
/** A name's box width: its text (12 px semibold, about 6.1 px a character measured, a little more for "Hummingbird") and 6 px padding a side. */
export const labelWidth = (name: string) => Math.max(44, name.length * 6.6 + 12);
/** Room between a name and a climb mark, another name, the top bar or the dock, px. */
const ROOM = 3;

export type NameLabel = { key: string; wallId: string | null; name: string; at: Pt };

/** Every wall top's outline and every side face on screen, at the drawn view, by the wall they belong to. */
export function screenFaces(painted: readonly PlacedWall[], view: View): { caps: Face[]; sides: Face[] } {
  const on = (pts: readonly (readonly [number, number])[]): Pt[] => pts.map(([x, y]): Pt => [x * view.k + view.x, y * view.k + view.y]);
  return {
    caps: painted.flatMap((p) => p.faces.filter((f) => f.cap && !f.hidden).map((f) => ({ id: p.wall.id, pts: on(f.pts) }))),
    sides: painted.flatMap((p) => p.faces.filter((f) => !f.cap && !f.hidden).map((f) => ({ id: p.wall.id, pts: on(f.pts) }))),
  };
}

type Args = {
  payload: GymPayload;
  painted: readonly PlacedWall[];
  view: View;
  angle: number;
  size: [number, number];
  /** Close in, one name per zone; at the gym view one per structure. */
  pieces: boolean;
  /** What the names keep clear of besides walls: the climbs' marks. */
  marks?: readonly Box[];
  /** The tapped zone (close in): its name goes first, and keeps clear only of its own wall, its climbs and the bars, since
   *  every other wall is dimmed behind it. */
  first?: string | null;
};

/** The names that fit, where they go: beside their own wall's top, never around its box. */
export function placeNames({ payload, painted, view, angle, size, pieces, marks = [], first = null }: Args): NameLabel[] {
  const slug = payload.gym.slug as GymSlug;
  const at = project({ angle });
  const sc = ([x, y, z]: readonly number[]): Pt => toScreen(view, at(x!, y!, z!));
  const { caps, sides } = screenFaces(painted, view);
  // Each wall's top on screen as closed outlines (a thin wall's top is a band: a name may sit on either side of it).
  const tops = new Map<string, Pt[][]>();
  for (const c of caps) tops.set(c.id, [...(tops.get(c.id) ?? []), [...c.pts, c.pts[0]!]]);
  const near: Box = [-40, 48, size[0] + 40, size[1] - 56];
  const onScreen = new Map(payload.walls.map((w) => [w.id, clipLines(tops.get(w.id) ?? [], near)]));
  // Each wall as drawn (its top and its side faces): a name must be nearer its own than any other.
  const drawn = new Map<string, Pt[][]>();
  for (const f of [...caps, ...sides]) drawn.set(f.id, [...(drawn.get(f.id) ?? []), [...f.pts, f.pts[0]!]]);
  for (const [id, l] of drawn) drawn.set(id, clipLines(l, near));
  // Their boxes, to skip a wall that is plainly further off than the name's own.
  const drawnBox = new Map([...drawn].map(([id, l]) => [id, l.flat().reduce<Box>((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity])]));
  const gap = (a: Box, b: Box) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
  // The top bar and the dock are not for names; nor is anything under them.
  const bars: Box[] = [
    [0, 0, size[0], 88],
    [0, size[1] - 96, size[0], size[1]],
  ];
  const visible: Box = [0, 88, size[0], size[1] - 96];
  // In the payload's order, as the lab walks them (the paint order puts the far walls first, which names a different set).
  const shownIds = new Set(painted.map((p) => p.wall.id));
  const walls = payload.walls.filter((w) => shownIds.has(w.id));
  const groups = new Map<string, GymWall[]>();
  for (const w of walls) {
    const key = pieces ? w.id : structureOf(slug, plasticName(w.name)).name;
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  const named: Box[] = [];
  const out: NameLabel[] = [];
  const queue = [...groups].sort(([, a], [, b]) => Number(b.some((w) => w.id === first)) - Number(a.some((w) => w.id === first)));
  for (const [key, list] of queue) {
    const name = pieces ? list[0]!.name : key;
    const half: Pt = [labelWidth(name) / 2, LABEL_H / 2];
    // A structure's middle piece first, then outwards: the name reads as the whole structure's.
    const mid = (list.length - 1) / 2;
    const order = list.map((w, i) => ({ w, d: Math.abs(i - mid) })).sort((a, b) => a.d - b.d).map((x) => x.w);
    for (const w of order) {
      // Only where the whole name fits on screen: a spot near the screen's side would hang off it.
      const lines = clipLines(onScreen.get(w.id)!, [visible[0] + half[0], visible[1] + half[1], visible[2] - half[0], visible[3] - half[1]]);
      if (lines.length === 0) continue;
      // Plastic's floor zone, lifted to the wall's top so it shares the edge's screen frame: the name keeps to its side.
      const h = w.prism.height;
      const zone: Zone = { id: w.id, text: name, lines, half, eitherSide: pieces, ...(w.zone ? { fill: w.zone.map(([x, y]) => sc([x, y, h])) } : {}) };
      // A structure's name may sit on any of its own pieces' faces, as a zone's may on its own.
      const faces = pieces ? sides : sides.map((f) => (list.some((p) => p.id === f.id) ? { ...f, id: w.id } : f));
      // Never nearer another wall than its own: it would read as that wall's (Portside's name on the seam with Starboard).
      const mine = new Set(list.map((p) => p.id));
      const dist = (id: string, box: Box) => boxLineDist(box, drawn.get(id) ?? []);
      const nearestOwn = (_: Zone, box: Box) => {
        const d = Math.min(...list.map((p) => dist(p.id, box)));
        return walls.every((o) => mine.has(o.id) || !drawnBox.has(o.id) || gap(box, drawnBox.get(o.id)!) > d || dist(o.id, box) > d);
      };
      const focused = pieces && w.id === first;
      const spot = focused
        ? placeCounts([zone], caps.filter((c) => c.id === w.id).map((c) => c.pts), [...marks, ...bars], size, [], ROOM).get(w.id)
        : placeCounts([zone], caps.map((c) => c.pts), [...marks, ...named, ...bars], size, faces, ROOM, nearestOwn).get(w.id);
      if (!spot) continue;
      named.push([spot[0] - half[0], spot[1] - half[1], spot[0] + half[0], spot[1] + half[1]]);
      out.push({ key, wallId: pieces ? key : null, name, at: spot });
      break;
    }
  }
  return out;
}
