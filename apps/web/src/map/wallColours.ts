// The real walls' paint (owner 2026-12-12: walls coloured like the gym. The wall's own colour is the main one; white
// and grey are secondaries, as triangles and slanted panels over it). Every value is a pixel picked from the owner's photos in
// docs/reference/sst-wall-colours, on bare paint: the first of each pair from a lit panel, the second from a shaded one.
import { familyOfStructure, plasticName, structureOf, type GymSlug, type WallFamily } from '@vekt/shared';

/** A paint as [lit, shaded]. */
export type Tone = readonly [string, string];

const BLUE: Tone = ['#658591', '#4B6670'];
const GREEN: Tone = ['#559A8D', '#487B6C'];
const WHITE: Tone = ['#DDE2DE', '#D9D9D0'];
const GREY: Tone = ['#878C81', '#75796D'];

// Which family each paint is for; the families themselves (and which structure is in which) live in packages/shared/src/wallTable.ts.
const PAINTS: Partial<Record<WallFamily, Tone>> = { sky: BLUE, turquoise: GREEN, pearl: WHITE };

/** A painted wall's edges and shading: the page's light-mode ink in both modes, since the paint doesn't change with the mode. */
export const PAINT_EDGE = '#16141C';

/** A wall's paint: `base` on its side faces, `cap` on its top; a coloured wall also has `white` and `grey` shapes over the base (see `faceShapes`). */
export type WallPaint = { base: Tone; cap: string; white?: Tone; grey?: Tone; seed: number };

/** A gym with no colourway yet: white on the lit side, grey on the shaded one. */
const PLAIN: WallPaint = { base: [WHITE[0], GREY[0]], cap: WHITE[0], seed: 0 };

export function wallPaint(slug: GymSlug, wallName: string): WallPaint {
  const { name, order } = structureOf(slug, plasticName(wallName));
  const family = familyOfStructure(slug, name);
  const tone = family && PAINTS[family];
  if (!tone) return PLAIN;
  if (tone === WHITE) return { base: WHITE, cap: WHITE[0], seed: order };
  return { base: tone, cap: WHITE[0], white: WHITE, grey: GREY, seed: order };
}

/** A shape on a side face, in the face's own frame: x along its floor edge (0 to 1), y up it (0 to 1). */
export type FaceShape = { uv: number[]; paint: 'white' | 'grey' };

/** About how long a stretch of wall (plan units) one group of shapes takes. */
const CELL = 46;

// One group of shapes per stretch of wall, in thirds: corners sit on the stretch's edges or a third of the way along.
// Taken in this order a white shape, a quiet stretch and a small grey shape alternate, and the wall's colour keeps
// about two thirds of the face.
const GROUPS: [FaceShape['paint'], number[]][][] = [
  [['white', [0, 0, 2 / 3, 0, 0, 1]]],
  [['grey', [1 / 3, 1, 1, 1, 2 / 3, 1 / 3]]],
  [['white', [1 / 3, 0, 1, 0, 1, 1, 2 / 3, 1]]],
  [],
  [['white', [0, 1, 1, 1, 1 / 3, 0]], ['grey', [2 / 3, 0, 1, 0, 1, 2 / 3]]],
  [['white', [1, 0, 1, 1, 1 / 3, 1]]],
];

/** The shapes on one side face. A face too short for a stretch of its own stays the wall's colour. */
export function faceShapes(paint: WallPaint, key: string, span: number | undefined): FaceShape[] {
  if (!paint.white || !span || span < CELL * 0.6) return [];
  const edge = Number.parseInt(key.split('.')[1] ?? '0', 10) || 0;
  const n = Math.max(1, Math.round(span / CELL));
  return Array.from({ length: n }, (_, c) =>
    GROUPS[(paint.seed * 2 + edge * 3 + c) % GROUPS.length]!.map(([p, q]) => ({ paint: p, uv: q.map((t, i) => (i % 2 ? t : (c + t) / n)) })),
  ).flat();
}

/** A shape's corners on the drawn face (`pts` is floor start, floor end, top end, top start). */
export function shapePoints(pts: readonly (readonly [number, number])[], uv: number[]): string {
  const [a, b, bt, at] = pts as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
  let out = '';
  for (let i = 0; i < uv.length; i += 2) {
    const [u, v] = [uv[i]!, uv[i + 1]!];
    const x = (a[0] + (b[0] - a[0]) * u) * (1 - v) + (at[0] + (bt[0] - at[0]) * u) * v;
    const y = (a[1] + (b[1] - a[1]) * u) * (1 - v) + (at[1] + (bt[1] - at[1]) * u) * v;
    out += `${i ? ' ' : ''}${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return out;
}

/** A face's outline as path data, leaving out its `soft` edges (a bend in the wall, not a corner). */
export function edgePath(pts: readonly (readonly [number, number])[], soft: readonly number[] = []): string {
  const at = (i: number) => `${pts[i % pts.length]![0].toFixed(1)} ${pts[i % pts.length]![1].toFixed(1)}`;
  if (soft.length === 0) return `M${pts.map((_, i) => at(i)).join('L')}Z`;
  // Start just after a left-out edge, so each run of drawn edges is one line with proper joins.
  const from = soft[0]! + 1;
  let d = '';
  let pen = false;
  for (let n = 0; n < pts.length; n++) {
    const i = (from + n) % pts.length;
    if (soft.includes(i)) pen = false;
    else {
      d += `${pen ? '' : `M${at(i)}`}L${at(i + 1)}`;
      pen = true;
    }
  }
  return d;
}

/**
 * A side's colour on the Territory map, between the paint's lit and shaded tones by how far the side turns from the viewer. Two sides
 * that meet at a small bend get nearly the same tone, so with no line between them they read as one wall.
 */
export function sideTone([lit, shaded]: readonly [string, string], pts: readonly (readonly [number, number])[]): string {
  const [dx, dy] = [pts[1]![0] - pts[0]![0], pts[1]![1] - pts[0]![1]];
  const t = Math.min(1, Math.max(0, 0.5 + (0.9 * dx * dy) / (dx * dx + dy * dy || 1)));
  const at = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(at(lit, i) * (1 - t) + at(shaded, i) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** A colour part of the way to black (`to` 0) or white (`to` 255). */
export const toward = (hex: string, to: number, t: number) =>
  '#' + [1, 3, 5].map((at) => Math.round(parseInt(hex.slice(at, at + 2), 16) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('');
/** The platform between an arch's two beams, on the Territory map: its holder's colour, deep in shade. */
export const deckTone = (p: WallPaint) => toward(p.base[1], 0, 0.35);
