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
};

export type PlacedArea = { id: string; text: string; box: Box; /** text start and baseline */ x: number; y: number };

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

const hit = (a: Box, b: Box, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;

export function placeAreaLabels(items: AreaLabelInput[], o: { bounds: Box; taken: Box[]; avoidWalls?: Box[]; fontSize?: number; allowSidesAndBelow?: boolean }): PlacedArea[] {
  const f = o.fontSize ?? AREA_FONT;
  const line = Math.round(f * 1.4);
  const taken = [...o.taken];
  const walls = o.avoidWalls ?? [];
  const out: PlacedArea[] = [];
  // Bigger clusters first: their names matter most and are the likeliest to fit.
  const order = [...items].sort((a, b) => (b.cluster[2] - b.cluster[0]) * (b.cluster[3] - b.cluster[1]) - (a.cluster[2] - a.cluster[0]) * (a.cluster[3] - a.cluster[1]) || (a.id < b.id ? -1 : 1));
  for (const it of order) {
    const [w, h] = it.size ?? [areaLabelWidth(it.text, f), line];
    if (it.floor && it.floor.length > 0) {
      const ay = it.anchorY ?? h / 2;
      const own = it.own ?? [];
      const others = walls.filter((wb) => !own.some((ob) => ob[0] === wb[0] && ob[1] === wb[1] && ob[2] === wb[2] && ob[3] === wb[3]));
      const boxes = floorSpots(it.floor).flatMap(([x, y]): Box[] => {
        const box: Box = [x - w / 2, y - ay, x + w / 2, y - ay + h];
        const inside = box[0] >= o.bounds[0] && box[2] <= o.bounds[2] && box[1] >= o.bounds[1] && box[3] <= o.bounds[3];
        return inside && !taken.some((t) => hit(t, box, GAP)) ? [box] : [];
      });
      // On open floor if there is any; else over the section's own walls (never another's).
      const box = boxes.find((b) => !walls.some((wb) => hit(wb, b, 2))) ?? boxes.find((b) => !others.some((wb) => hit(wb, b, 2))) ?? null;
      if (box) {
        taken.push(box);
        out.push({ id: it.id, text: it.text, box, x: box[0], y: box[3] - Math.round(f * 0.3) });
        continue;
      }
      // No room on its own floor: the nearest air around the section, still never over another section's walls.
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
      taken.push(box);
      out.push({ id: it.id, text: it.text, box, x: box[0], y: box[3] - Math.round(f * 0.3) });
    }
  }
  return out;
}
