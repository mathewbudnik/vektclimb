// Area names on the map, in screen space. Each area's name sits above its cluster of walls. Wall tags
// are placed first and keep their spots: an area label that would touch a tag, the sheet, another area
// label or the edge of the map tries a few other spots above its cluster, then is left off.
import type { Box, Pt } from './model';

export type AreaLabelInput = {
  id: string;
  text: string;
  /** The cluster's screen box. */
  cluster: Box;
  /** Width and height of what is placed, when it is more than one line of text (an area marker). */
  size?: [number, number];
  /**
   * The section's floor, as screen polygons (one per wall zone). When given, the badge's anchor point sits inside
   * one of them, nearest the floor's middle, and clear of every wall that is not `own`.
   */
  floor?: Pt[][];
  /** Down from the top of the placed box to the point that must lie on the floor (the badge's centre). */
  anchorY?: number;
  /** The section's own wall boxes: a badge may overlap these, never another section's. */
  own?: Box[];
  /** The section's own wall faces as screen polygons; with `wallShapes`, walls are tested by shape, not by box. */
  ownShapes?: Pt[][];
};

export type PlacedArea = { id: string; text: string; box: Box; /** text start and baseline */ x: number; y: number; /** 1, or the shrink a crowded badge took to fit (the box is already the smaller size). */ scale: number };

export const AREA_FONT = 11;
/** Hanken 600 is a little wider than 500: an average slightly generous. */
const CHAR_W = 0.6;
const GAP = 2;

export const areaLabelWidth = (text: string, fontSize = AREA_FONT) => text.length * fontSize * CHAR_W;

/** Ray casting: is `p` inside the polygon. */
export function inPolygon([x, y]: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const FLOOR_STEP = 6;

/** Points on a floor, nearest its middle first: the vertex mean when it lies on the floor, then a grid over it. */
function floorSpots(floor: Pt[][]): Pt[] {
  const all = floor.flat();
  if (all.length === 0) return [];
  const mid: Pt = [all.reduce((n, p) => n + p[0], 0) / all.length, all.reduce((n, p) => n + p[1], 0) / all.length];
  const on = (p: Pt) => floor.some((poly) => inPolygon(p, poly));
  const x0 = Math.min(...all.map((p) => p[0]));
  const x1 = Math.max(...all.map((p) => p[0]));
  const y0 = Math.min(...all.map((p) => p[1]));
  const y1 = Math.max(...all.map((p) => p[1]));
  const grid: Pt[] = [];
  for (let x = x0; x <= x1; x += FLOOR_STEP) for (let y = y0; y <= y1; y += FLOOR_STEP) if (on([x, y])) grid.push([x, y]);
  const d = (p: Pt) => (p[0] - mid[0]) ** 2 + (p[1] - mid[1]) ** 2;
  grid.sort((a, b) => d(a) - d(b));
  return on(mid) ? [mid, ...grid] : grid;
}

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
/** A crowded section badge shrinks to this, before it would sit over another section's walls. */
export const CROWDED_SCALE = 0.75;

const hit = (a: Box, b: Box, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;

const cross = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const segsCross = (p: Pt, q: Pt, r: Pt, s: Pt) => cross(p, q, r) * cross(p, q, s) < 0 && cross(r, s, p) * cross(r, s, q) < 0;

/** Does a box (grown by `m`) touch a polygon: a corner of one inside the other, or an edge crossing. */
function touches(box: Box, poly: Pt[], m = 2): boolean {
  const b: Box = [box[0] - m, box[1] - m, box[2] + m, box[3] + m];
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  if (!hit(b, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)])) return false;
  if (poly.some(([x, y]) => x > b[0] && x < b[2] && y > b[1] && y < b[3])) return true;
  const corners: Pt[] = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
  if (corners.some((c) => inPolygon(c, poly))) return true;
  return poly.some((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    return corners.some((c, j) => segsCross(p, q, c, corners[(j + 1) % 4]!));
  });
}

/** How much of a box lies over the polygons: the share of a 6 x 6 grid of points inside any of them. */
function coverOf(box: Box, polys: Pt[][]): number {
  let n = 0;
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 6; j++) {
      const p: Pt = [box[0] + ((i + 0.5) * (box[2] - box[0])) / 6, box[1] + ((j + 0.5) * (box[3] - box[1])) / 6];
      if (polys.some((poly) => inPolygon(p, poly))) n++;
    }
  }
  return n;
}

const boxOfPts = (pts: Pt[]): Box => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];

const shapeKey = (poly: Pt[]) => poly.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

export function placeAreaLabels(
  items: AreaLabelInput[],
  o: { bounds: Box; taken: Box[]; avoidWalls?: Box[]; /** Every wall face as a screen polygon; when given, badges on a floor test walls by shape. */ wallShapes?: Pt[][]; fontSize?: number; allowSidesAndBelow?: boolean },
): PlacedArea[] {
  const f = o.fontSize ?? AREA_FONT;
  const line = Math.round(f * 1.4);
  const taken = [...o.taken];
  const walls = o.avoidWalls ?? [];
  const out: PlacedArea[] = [];
  const area = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
  const floorArea = (it: AreaLabelInput) => (it.floor?.length ? area(boxOfPts(it.floor.flat())) : Infinity);
  // Bigger clusters first: their names matter most and are the likeliest to fit. Placing by shape, the tightest floors
  // go first instead: they have the fewest spots, and a big floor still has room once they are down.
  const order = [...items].sort((a, b) => (o.wallShapes ? floorArea(a) - floorArea(b) : 0) || area(b.cluster) - area(a.cluster) || (a.id < b.id ? -1 : 1));
  for (const it of order) {
    const [w, h] = it.size ?? [areaLabelWidth(it.text, f), line];
    const put = (box: Box, scale = 1) => {
      taken.push(box);
      out.push({ id: it.id, text: it.text, box, x: box[0], y: box[3] - Math.round(f * 0.3), scale });
    };
    const inBounds = (b: Box) => b[0] >= o.bounds[0] && b[2] <= o.bounds[2] && b[1] >= o.bounds[1] && b[3] <= o.bounds[3];
    const own = it.own ?? [];
    const others = walls.filter((wb) => !own.some((ob) => ob[0] === wb[0] && ob[1] === wb[1] && ob[2] === wb[2] && ob[3] === wb[3]));
    const ay = it.anchorY ?? h / 2;
    const onFloor = it.floor && it.floor.length > 0 ? floorSpots(it.floor) : [];
    const floorBoxes = (sc: number): Box[] => onFloor.map(([x, y]): Box => [x - (w * sc) / 2, y - ay * sc, x + (w * sc) / 2, y - ay * sc + h * sc]).filter(inBounds);
    if (onFloor.length > 0 && o.wallShapes) {
      // By shape: a clear spot on its own floor; else over its own walls; then the same two, smaller. A section with a
      // floor never leaves it: when every spot touches another section's walls, it takes the one that covers least of them.
      const ownKeys = new Set((it.ownShapes ?? []).map(shapeKey));
      const otherShapes = o.wallShapes.filter((s) => !ownKeys.has(shapeKey(s)));
      let box: Box | undefined;
      let scale = 1;
      for (const sc of [1, CROWDED_SCALE]) {
        const boxes = floorBoxes(sc).filter((b) => !taken.some((t) => hit(t, b, GAP)));
        box = boxes.find((b) => !o.wallShapes!.some((s) => touches(b, s))) ?? boxes.find((b) => !otherShapes.some((s) => touches(b, s)));
        scale = sc;
        if (box) break;
      }
      if (!box) {
        const boxes = floorBoxes(CROWDED_SCALE).filter((b) => !taken.some((t) => hit(t, b, GAP)));
        box = boxes.reduce<Box | undefined>((m, b) => (!m || coverOf(b, otherShapes) < coverOf(m, otherShapes) ? b : m), undefined);
        scale = CROWDED_SCALE;
      }
      if (box) {
        put(box, scale);
        continue;
      }
    } else if (onFloor.length > 0) {
      // A clear spot on its own floor; else over its own walls; then the same two, smaller. Never over another section's walls.
      let placed = false;
      for (const sc of [1, CROWDED_SCALE]) {
        const boxes = floorBoxes(sc).filter((b) => !taken.some((t) => hit(t, b, GAP)));
        const box = boxes.find((b) => !walls.some((wb) => hit(wb, b, 2))) ?? boxes.find((b) => !others.some((wb) => hit(wb, b, 2)));
        if (box) {
          put(box, sc);
          placed = true;
          break;
        }
      }
      if (placed) continue;
    }
    const cx = (it.cluster[0] + it.cluster[2]) / 2;
    const cy = (it.cluster[1] + it.cluster[3]) / 2;
    const spots: [number, number][] = [];
    for (const lift of [3, 14, 28, 42]) for (const dx of [0, -w / 2, w / 2, -w, w, -w * 1.45, w * 1.45]) spots.push([cx + dx, it.cluster[1] - lift]);
    if (it.size && o.allowSidesAndBelow) {
      for (const sy of [cy + h / 2, it.cluster[1] + h, it.cluster[3], it.cluster[1] + h * 0.6]) {
        spots.push(
          [it.cluster[0] - w / 2 - 8, sy],
          [it.cluster[2] + w / 2 + 8, sy],
          [it.cluster[0] - w / 2 - 22, sy],
          [it.cluster[2] + w / 2 + 22, sy],
        );
      }
      for (const drop of [h + 6, h + 18, h + 32]) {
        for (const dx of [0, -w / 2, w / 2, -w, w]) spots.push([cx + dx, it.cluster[3] + drop]);
      }
    }
    // A marker that finds no air around its cluster may sit on the cluster itself (it has a paper halo).
    if (it.size) for (const dx of [0, -w / 2, w / 2]) spots.push([cx + dx, (it.cluster[1] + it.cluster[3]) / 2 + h / 2]);
    const valid = ([x, bottom]: [number, number]): Box | null => {
      const box: Box = [x - w / 2, bottom - h, x + w / 2, bottom];
      if (box[0] < o.bounds[0] || box[2] > o.bounds[2] || box[1] < o.bounds[1] || box[3] > o.bounds[3]) return null;
      return taken.some((t) => hit(t, box, GAP)) ? null : box;
    };
    const clear = spots.map(valid).find((b) => b && !walls.some((wb) => hit(wb, b, 2))) ?? null;
    const box = clear ?? (it.size && !it.floor?.length ? spots.map(valid).find(Boolean) ?? null : null);
    if (box) {
      put(box);
    } else if (it.size) {
      // Last resort: a section always gets its badge. The small one, where it covers the least of other sections' walls.
      const sc = CROWDED_SCALE;
      const small = (x: number, bottom: number): Box => [x - (w * sc) / 2, bottom - h * sc, x + (w * sc) / 2, bottom];
      const cands = [...floorBoxes(sc), ...spots.map(([x, bottom]) => small(x, bottom)).filter(inBounds)];
      const cost = (b: Box) => others.reduce((n, wb) => n + overlap(wb, b), 0) + (taken.some((t) => hit(t, b, GAP)) ? 1e6 : 0);
      const best = cands.reduce<Box | null>((m, b) => (!m || cost(b) < cost(m) ? b : m), null);
      if (best) put(best, sc);
    }
  }
  return out;
}
