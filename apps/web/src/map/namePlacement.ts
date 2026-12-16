// Where the map-first wall names go (owner 2026-12-15: "Hummingbird 12 · 8" and "Hummingbird 7 · 15" floated in empty floor).
// A name used to be placed around the bounding box of its wall; a long diagonal wall's box corner is far from the wall, so the
// name landed beside nothing, or beside a neighbour. Now a name is set beside its own wall's top edge, out along the edge's
// normal on the floor side, as the zone counts are (countPlacement.ts), using only the part of the edge on screen. A structure's
// name (the gym view) goes beside its middle piece, or the next piece out that has room. A name with no clear spot is left out.
import { plasticName, structureOf, type GymPayload, type GymSlug, type GymWall } from '@vekt/shared';
import { project } from './geometry';
import { boxLineDist, clipLines, placeCounts, type Face, type Zone } from './countPlacement';
import { toScreen, type Box, type Pt, type View } from './model';
import type { PlacedWall } from './viewWalls';
import { wallEdgeLines } from './zoneEdgeGeometry';

export const LABEL_H = 20;
/** A name's box width: its text (12 px semibold, about 6.1 px a character measured, a little more for "Hummingbird") and 6 px padding a side. */
export const labelWidth = (name: string) => Math.max(44, name.length * 6.6 + 12);
/** Room between a name and a climb mark, another name, the top bar or the dock, px. */
const ROOM = 3;

export type NameLabel = { key: string; wallId: string | null; name: string; at: Pt };

/** Every wall top's outline and every side face on screen, at the drawn view. */
export function screenFaces(painted: readonly PlacedWall[], view: View): { caps: Pt[][]; sides: Face[] } {
  const on = (pts: readonly (readonly [number, number])[]): Pt[] => pts.map(([x, y]): Pt => [x * view.k + view.x, y * view.k + view.y]);
  return {
    caps: painted.flatMap((p) => p.faces.filter((f) => f.cap && !f.hidden).map((f) => on(f.pts))),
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
  /** Each zone's name text, by wall id (close in). */
  text?: (wall: GymWall) => string;
};

/** The names that fit, where they go: beside their own wall's top edge, never around its box. */
export function placeNames({ payload, painted, view, angle, size, pieces, marks = [], text = (w) => w.name }: Args): NameLabel[] {
  const slug = payload.gym.slug as GymSlug;
  const at = project({ angle });
  const sc = ([x, y, z]: readonly number[]): Pt => toScreen(view, at(x!, y!, z!));
  const edges = wallEdgeLines(payload.walls);
  const onScreen = new Map(payload.walls.map((w) => [w.id, clipLines((edges.get(w.id) ?? []).map((l) => l.map(sc)), [-40, 48, size[0] + 40, size[1] - 56])]));
  const { caps, sides } = screenFaces(painted, view);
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
  for (const [key, list] of groups) {
    const name = pieces ? text(list[0]!) : key;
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
      const zone: Zone = { id: w.id, text: name, lines, half, ...(w.zone ? { fill: w.zone.map(([x, y]) => sc([x, y, h])) } : {}) };
      // A structure's name may sit on any of its own pieces' faces, as a zone's may on its own.
      const faces = pieces ? sides : sides.map((f) => (list.some((p) => p.id === f.id) ? { ...f, id: w.id } : f));
      // Never nearer another wall's edge than its own: it would read as that wall's (Portside's name on the seam with Starboard).
      const mine = new Set(list.map((p) => p.id));
      const ownEdge = (box: Box) => Math.min(...list.map((p) => boxLineDist(box, onScreen.get(p.id)!)));
      const nearestOwn = (_: Zone, box: Box) => {
        const d = ownEdge(box);
        return walls.every((o) => mine.has(o.id) || boxLineDist(box, onScreen.get(o.id)!) > d);
      };
      const spot = placeCounts([zone], caps, [...marks, ...named, ...bars], size, faces, ROOM, nearestOwn).get(w.id);
      if (!spot) continue;
      named.push([spot[0] - half[0], spot[1] - half[1], spot[0] + half[0], spot[1] + half[1]]);
      out.push({ key, wallId: pieces ? key : null, name, at: spot });
      break;
    }
  }
  return out;
}
