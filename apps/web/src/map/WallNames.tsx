// The map-first view's wall names (owner 2026-12-14). Copied from lab/halftone-map/HalftoneMap.tsx (`placeLabel`, `labels`,
// and the label's own markup in `Overlay`), fed from the gym payload instead of the lab's data module. At the gym view one
// name per structure (Arch, Wave Wall, Hummingbird, ...); a name with no clear spot is left out. Close in there are none: the
// button at the top names the wall being looked at (lookedAt.ts; owner 2026-12-19).
// Drawn through GymMap's overlay slot, in screen space at the drawn view.
import { plasticName, structureOf, type GymPayload, type GymSlug, type GymWall } from '@vekt/shared';
import { useMemo } from 'react';
import type { MapOverlay } from './GymMap';
import { toScreen, type Box, type Pt } from './model';
import { liveAttrs, planAt3 } from './liveOverlay';

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const LABEL_H = 20;
const labelWidth = (name: string) => Math.max(44, name.length * 7.2 + 8);
/** A name this far (px) or nearer to one of its own walls reads as that wall's. */
const NEAR = 24;
const segToPt = (a: Pt, b: Pt, q: Pt) => {
  const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  const f = L2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L2)) : 0;
  return Math.hypot(q[0] - a[0] - f * (b[0] - a[0]), q[1] - a[1] - f * (b[1] - a[1]));
};
/**
 * How far a label of width `w` centred at a point is from the nearest of some screen polygons (a structure's wall faces):
 * 0 where it touches one. Edge to box, both ways (an edge's ends to the box, the box's corners to the edge).
 */
export function distTo(polys: readonly (readonly Pt[])[]): (at: Pt, w: number) => number {
  const boxed = polys.map((pts) => ({ pts, box: [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] as Box }));
  return ([x, y], w) => {
    const [x0, y0, x1, y1] = [x - w / 2, y - LABEL_H / 2, x + w / 2, y + LABEL_H / 2];
    const toBox = (q: Pt) => Math.hypot(Math.max(x0 - q[0], 0, q[0] - x1), Math.max(y0 - q[1], 0, q[1] - y1));
    const corners: Pt[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    let best = Infinity;
    for (const { pts: poly, box: b } of boxed) {
      // A face whose own box is no nearer than the best so far can't be the nearest.
      if (Math.hypot(Math.max(x0 - b[2], 0, b[0] - x1), Math.max(y0 - b[3], 0, b[1] - y1)) >= best) continue;
      for (let i = 0; i < poly.length; i++) {
        const [a, b] = [poly[i]!, poly[(i + 1) % poly.length]!];
        best = Math.min(best, toBox(a), toBox(b), ...corners.map((c) => segToPt(a, b, c)));
      }
    }
    return best;
  };
}

const spotsAround = ([x0, y0, x1, y1]: Box, w: number): Pt[] => {
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return [
    [cx, y0 - 12],
    [cx, y1 + 12],
    [x0 + w / 2, y0 - 12],
    [x1 - w / 2, y0 - 12],
    [x1 + w / 2 + 6, cy],
    [x0 - w / 2 - 6, cy],
    [x0 + w / 2, y1 + 12],
    [x1 - w / 2, y1 + 12],
  ];
};

/** Where a name may go: `near`, how far a spot is from the structure's own walls; `pieces`, its walls' own boxes (more spots); `reserved`, never (the top bar, the dock). */
export type LabelRoom = { near?: (at: Pt, w: number) => number; pieces?: Box[]; reserved?: Box[] };

/**
 * The spot near `box` (above, below, beside) that covers the least of what is already there. With `near`, only a spot within
 * NEAR px of the structure's own walls will do: round an L-shaped structure (Comp Wall) the spots beside its bounding box are
 * empty floor, and the name landed by another structure's walls (owner 2026-12-16). The spots round each of its walls' own
 * boxes are tried too. A spot on a `reserved` box never will do. Null when no spot will.
 */
export function placeLabel(box: Box, w: number, taken: Box[], size: [number, number], room: LabelRoom = {}): Pt | null {
  const h = LABEL_H;
  const spots = [box, ...(room.pieces ?? [])].flatMap((b) => spotsAround(b, w));
  let best: Pt | null = null;
  let least = Infinity;
  spots.forEach(([px, py], i) => {
    const x = Math.min(size[0] - w / 2 - 4, Math.max(w / 2 + 4, px));
    const y = Math.min(size[1] - h / 2 - 4, Math.max(h / 2 + 4, py));
    const r: Box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    if (room.reserved?.some((t) => overlap(r, t) > 0)) return;
    const cost = taken.reduce((n, t) => n + overlap(r, t), 0) + i * 12 + (Math.abs(x - px) + Math.abs(y - py)) * 20;
    if (cost >= least) return;
    if (room.near && room.near([x, y], w) > NEAR) return; // last: it measures every face of the structure
    [best, least] = [[x, y], cost];
  });
  return best;
}

const INK = '#F2F2F3';
const HALO_COLOUR = '#121214';
const HALO = `0 0 3px ${HALO_COLOUR}, 0 0 3px ${HALO_COLOUR}, 0 1px 6px ${HALO_COLOUR}`;

/** `z`: the height of its walls' tops, which the name is held at while the map moves (map/liveOverlay.ts). */
export type NameLabel = { name: string; at: Pt; z: number };
/** A name's tap area on screen (the text, its padding and the 32 px minimum height), for what has to keep clear of it (the zone counts). */
export const nameBox = (l: NameLabel): Box => [l.at[0] - labelWidth(l.name) / 2, l.at[1] - 16, l.at[0] + labelWidth(l.name) / 2, l.at[1] + 16];

/** The names that fit, where they go: one per structure, at the gym view only. */
export function useWallLabels({ payload, overlay, keepOff = null }: { payload: GymPayload; overlay: MapOverlay; /** Screen room something else has (the Territory score). */ keepOff?: Box | null }): NameLabel[] {
  const { view, size, level, painted } = overlay;
  const slug = payload.gym.slug as GymSlug;
  const structure = useMemo(() => new Map(payload.walls.map((w) => [w.id, structureOf(slug, plasticName(w.name)).name])), [payload, slug]);

  return useMemo<NameLabel[]>(() => {
    if (level !== 'gym') return [];
    // In the payload's order, as the lab walks them (the paint order puts the far walls first, which names a different set).
    const order = new Map(payload.walls.map((w, i) => [w.id, i]));
    const walls: GymWall[] = painted.map((p) => p.wall).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    const box = (b: Box): Box => [...toScreen(view, [b[0], b[1]]), ...toScreen(view, [b[2], b[3]])] as Box;
    const onScreen = (b: Box) => b[2] > 20 && b[0] < size[0] - 20 && b[3] > 100 && b[1] < size[1] - 110;
    const taken: Box[] = walls.map((w) => box(w.iso.bbox as Box));
    const named: Box[] = [];
    const groups = new Map<string, GymWall[]>();
    for (const w of walls) {
      const key = structure.get(w.id) ?? w.name;
      groups.set(key, [...(groups.get(key) ?? []), w]);
    }
    return [...groups].flatMap(([name, list]) => {
      const boxes = list.map((w) => box(w.iso.bbox as Box));
      const around: Box = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
      if (!onScreen(around)) return [];
      const lw = labelWidth(name);
      // The group's own wall faces on screen: the name keeps beside one of them.
      const ids = new Set(list.map((w) => w.id));
      const own = painted.filter((p) => ids.has(p.wall.id)).flatMap((p) => p.faces.filter((f) => !f.hidden).map((f) => f.pts.map((q) => toScreen(view, q))));
      // The top bar and the dock are never for a name.
      const at = placeLabel(around, lw, taken, size, { near: own.length ? distTo(own) : undefined, pieces: boxes, reserved: [[0, 0, size[0], 88], [0, size[1] - 96, size[0], size[1]], ...(keepOff ? [keepOff] : [])] });
      if (!at) return [];
      const mine: Box = [at[0] - lw / 2, at[1] - LABEL_H / 2, at[0] + lw / 2, at[1] + LABEL_H / 2];
      // A name with no clear spot is left out rather than drawn over another name (a gym of single walls, like Memorial, needs it).
      if (named.some((b) => b[0] < mine[2] && mine[0] < b[2] && b[1] < mine[3] && mine[1] < b[3])) return [];
      named.push(mine);
      taken.push(mine);
      return [{ name, at, z: Math.max(...list.map((w) => w.prism.height)) }];
    });
  }, [level, payload, painted, view, size, structure, keepOff?.join()]);
}

/** Opacity of the other names while a zone is tapped: they step back with their walls. */
const DIM = 0.35;

export function WallNames({ overlay, labels, focus = null }: { overlay: MapOverlay; labels: NameLabel[]; focus?: string | null }) {
  const { level, view, angle } = overlay;
  return (
    <div data-wall-names={level}>
      {labels.map((l) => (
        <div
          key={l.name}
          {...liveAttrs(planAt3({ view, angle }, l.at, l.z), `n:${l.name}`)}
          data-structure={l.name}
          data-zoom-structure={l.name}
          aria-hidden="true"
          className="pointer-events-auto absolute cursor-pointer flex min-h-8 -translate-x-1/2 -translate-y-1/2 items-center px-1.5 text-[12px] leading-none font-semibold whitespace-nowrap"
          style={{ left: l.at[0], top: l.at[1], color: INK, textShadow: HALO, zIndex: 5, opacity: focus ? DIM : 1, transition: 'opacity 200ms' }}
        >
          {l.name}
        </div>
      ))}
    </div>
  );
}
