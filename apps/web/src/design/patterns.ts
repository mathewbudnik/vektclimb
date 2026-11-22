// Ordered (Bayer) dither tiles. State is encoded as ink density, never as a progress bar (spec §8.1).
// Patterns are pre-rendered SVG <pattern> tiles mounted once by <DitherDefs/> (spec §8.4).

export type DitherLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type DitherSize = 4 | 8;
export type Ink = 'vermilion' | 'cobalt' | 'ink';

export const DITHER_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const satisfies readonly DitherLevel[];
export const INKS = ['vermilion', 'cobalt', 'ink'] as const satisfies readonly Ink[];

const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// 8×8 from the recursive construction M(2n) = [[4M, 4M+2], [4M+3, 4M+1]].
const BAYER_8 = Array.from({ length: 8 }, (_, y) =>
  Array.from({ length: 8 }, (_, x) => {
    const q = (y < 4 ? 0 : 2) + (x < 4 ? 0 : 1); // quadrant: TL 0, TR 1, BL 2, BR 3
    const offset = [0, 2, 3, 1][q]!;
    return 4 * BAYER_4[y % 4]![x % 4]! + offset;
  }),
);

/** Cells lit at `level` (0 = empty, 8 = solid). Each level is a superset of the previous one. */
export function bayerPattern(level: number, size: DitherSize): { id: string; cells: [number, number][] } {
  const l = Math.min(8, Math.max(0, Math.round(level)));
  const matrix = size === 4 ? BAYER_4 : BAYER_8;
  const lit = (l / 8) * size * size;
  const cells: [number, number][] = [];
  matrix.forEach((row, y) => row.forEach((v, x) => v < lit && cells.push([x, y])));
  return { id: `bayer${size}-${l}`, cells };
}

export function densityToLevel(density: number): DitherLevel {
  const d = Number.isFinite(density) ? Math.min(1, Math.max(0, density)) : 0;
  return Math.round(d * 8) as DitherLevel;
}

export function ditherPatternId(ink: Ink, level: DitherLevel): string {
  return `vekt-${ink}-${bayerPattern(level, 4).id}`;
}

/** SVG fill reference for an ink at a density (0..1), e.g. `url(#vekt-cobalt-bayer4-4)`. */
export function ditherFill(ink: Ink, density: number): string {
  return `url(#${ditherPatternId(ink, densityToLevel(density))})`;
}
