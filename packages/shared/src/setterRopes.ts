// Rope walls in the setter app (round 3, track R): the route grade scale and how a wall's route places sit on its anchors.
// Pure, so the worker and the browser agree.

export type WallKind = 'boulder' | 'rope';

/**
 * Route grades, easiest first. The index is the stored grade, the same ordinal the multi-gym spec gives `grade_numeric` for
 * ropes (2026-11-27-multi-gym-design.md: 5.Intro = 0, 5.4 = 1 … 5.9 = 6, 5.10a = 7 …). The setter schema caps grades at 17,
 * so the list stops at 5.12c until that cap is widened.
 */
export const ROPE_GRADES = [
  '5.Intro', '5.4', '5.5', '5.6', '5.7', '5.8', '5.9',
  '5.10a', '5.10b', '5.10c', '5.10d',
  '5.11a', '5.11b', '5.11c', '5.11d',
  '5.12a', '5.12b', '5.12c',
] as const;

export const ropeGradeLabel = (grade: number | null): string => (grade == null ? '5.?' : (ROPE_GRADES[grade] ?? '5.?'));

/** A rope wall's anchors and how many route places each holds (1 or 2), left to right. */
export type AnchorLayout = { start: number; end: number; places: number[] };

/** The usual pattern when nothing else is set: 1, 2, 1, 2… from the first anchor. */
export const defaultPlaces = (start: number, end: number): number[] =>
  Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => (i % 2 === 0 ? 1 : 2));

/** A layout from a wall's stored settings; stored per-anchor counts that don't match the range fall back to the pattern. */
export const anchorLayout = (start: number | null, end: number | null, stored: number[] | null): AnchorLayout | null => {
  if (start == null || end == null || end < start) return null;
  const n = end - start + 1;
  const places = stored && stored.length === n && stored.every((p) => p === 1 || p === 2) ? stored : defaultPlaces(start, end);
  return { start, end, places };
};

/** How many route places the wall has in all. */
export const placeCount = (layout: AnchorLayout): number => layout.places.reduce((s, p) => s + p, 0);

/** Each place's anchor, left to right: [1, 2, 2, 3, 4, 4, …] for 1, 2, 1, 2 from anchor 1. */
export const anchorsOfPlaces = (layout: AnchorLayout): number[] => layout.places.flatMap((p, i) => Array.from({ length: p }, () => layout.start + i));

/** The anchor of place `index` (stretch * stretchSize + pos), or null past the last anchor. */
export const anchorOfPlace = (layout: AnchorLayout, index: number): number | null => anchorsOfPlaces(layout)[index] ?? null;

/** The anchors a stretch's places sit on, in order and without repeats: [4] for a pair on one anchor, [2, 3] across two. */
export const anchorsOfStretch = (layout: AnchorLayout, n: number, size: number): number[] => {
  const all = anchorsOfPlaces(layout);
  return [...new Set(Array.from({ length: size }, (_, pos) => all[n * size + pos]).filter((a): a is number => a !== undefined))];
};

/** "anchor 4" or "anchors 2 and 3". */
export const anchorsText = (anchors: number[]): string =>
  anchors.length === 0 ? 'past the last anchor' : anchors.length === 1 ? `anchor ${anchors[0]}` : `anchors ${anchors.slice(0, -1).join(', ')} and ${anchors[anchors.length - 1]}`;

/** Where anchor `a` sits along a wall line, 0 to 1: evenly spread, each anchor in the middle of its share. */
export const anchorFraction = (layout: AnchorLayout, a: number): number => (a - layout.start + 0.5) / (layout.end - layout.start + 1);

/** The point `t` (0 to 1) of the way along a polyline, by length. */
export const pointAlong = (line: [number, number][], t: number): [number, number] | null => {
  if (line.length === 0) return null;
  if (line.length === 1) return line[0]!;
  const lengths = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i]![0], p[1] - line[i]![1]));
  let left = Math.min(1, Math.max(0, t)) * lengths.reduce((s, l) => s + l, 0);
  for (let i = 0; i < lengths.length; i++) {
    const l = lengths[i]!;
    if (left <= l || i === lengths.length - 1) {
      const f = l === 0 ? 0 : Math.min(1, left / l);
      const [a, b] = [line[i]!, line[i + 1]!];
      return [Math.round((a[0] + (b[0] - a[0]) * f) * 10) / 10, Math.round((a[1] + (b[1] - a[1]) * f) * 10) / 10];
    }
    left -= l;
  }
  return line[line.length - 1]!;
};
