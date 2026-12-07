// Rope walls in the setter app (round 3, track R): the route grade scale and how a wall's route places sit on its anchors.
// Pure, so the worker and the browser agree.
import { z } from 'zod';

export type WallKind = 'boulder' | 'rope';

/**
 * Route grades, easiest first. The index is the stored grade, the same ordinal the multi-gym spec gives `grade_numeric` for
 * ropes (2026-11-27-multi-gym-design.md: 5.Intro = 0, 5.4 = 1 … 5.9 = 6, 5.10a = 7 …), up to 5.14d = 26 (`MAX_GRADE`).
 */
export const ROPE_GRADES = [
  '5.Intro', '5.4', '5.5', '5.6', '5.7', '5.8', '5.9',
  '5.10a', '5.10b', '5.10c', '5.10d',
  '5.11a', '5.11b', '5.11c', '5.11d',
  '5.12a', '5.12b', '5.12c', '5.12d',
  '5.13a', '5.13b', '5.13c', '5.13d',
  '5.14a', '5.14b', '5.14c', '5.14d',
] as const;

/** The top of the boulder scale, V17: boulder pickers and the count grid stop here though the stored cap is higher. */
export const MAX_BOULDER_GRADE = 17;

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

// The rope read and writes (GET /gyms/:slug/ropes and the routes beside it). Round 2's schemas stay as they are; rope facts
// travel here.
export const WallKindSchema = z.enum(['boulder', 'rope']);
const Places = z.array(z.union([z.literal(1), z.literal(2)])).min(1).max(60);

export const RopeWallSchema = z.object({
  id: z.string(),
  kind: WallKindSchema,
  anchorStart: z.number().nullable(),
  anchorEnd: z.number().nullable(),
  places: z.array(z.number()).nullable(), // per anchor as stored; null = 1, 2, 1, 2
  stretchSize: z.number(),
});
export type RopeWall = z.infer<typeof RopeWallSchema>;

export const SetterRopesSchema = z.object({
  staleWeeksRope: z.number().nullable(), // rope walls' aim in weeks; null = ROPE_TARGET_WEEKS
  limitWeeksRope: z.number().nullable(), // rope walls' limit in weeks; null = ROPE_LIMIT_WEEKS
  walls: z.array(RopeWallSchema), // every wall of the gym
  blends: z.array(z.array(z.string())), // colour ids that run together on a rope
  climbs: z.record(z.string(), z.object({ anchor: z.number().nullable(), leadOnly: z.boolean() })), // rope walls' pending and current climbs; anchor from the climb, else its place
});
export type SetterRopes = z.infer<typeof SetterRopesSchema>;

/** PUT /walls/:id/rope (admin). Making a wall a rope wall sets its stretch size to 2: a setter's hand is two routes. */
export const WallRopeBodySchema = z
  .object({
    kind: WallKindSchema,
    anchorStart: z.number().int().min(0).max(200).nullable(),
    anchorEnd: z.number().int().min(0).max(200).nullable(),
    places: Places.nullable(),
  })
  .refine((b) => (b.anchorStart == null) === (b.anchorEnd == null) && (b.anchorStart == null || b.anchorEnd! >= b.anchorStart), 'anchor range')
  .refine((b) => b.places == null || (b.anchorStart != null && b.places.length === b.anchorEnd! - b.anchorStart + 1), 'places per anchor');
export type WallRopeBody = z.infer<typeof WallRopeBodySchema>;

/** PUT /gyms/:slug/rope-rotation (admin). */
export const RopeRotationSchema = z
  .object({ staleWeeksRope: z.number().int().min(1).max(520).nullable(), limitWeeksRope: z.number().int().min(1).max(520).nullable() })
  .refine((b) => (b.staleWeeksRope ?? ROPE_TARGET_WEEKS) <= (b.limitWeeksRope ?? ROPE_LIMIT_WEEKS), 'the limit is below the aim');

/**
 * Turnover (owner 2026-12-07, "not a hard definition yet"): boulders aim for and may not pass 8 weeks (the gym's rotation);
 * ropes aim for 12 weeks and may not pass 16. Both rope numbers are the gym's, editable by a head setter.
 */
export const ROPE_TARGET_WEEKS = 12;
export const ROPE_LIMIT_WEEKS = 16;

/**
 * A wall's rotation (the aim, `rotationWeeks`) and, for a rope wall, its limit (`limitWeeks`; absent = the aim, as on every
 * boulder wall). A wall's own rotation sets both, so a slow wall's 0 still means not rotated.
 */
export function turnoverOf(own: number | null, kind: WallKind | undefined, staleWeeks: number, staleWeeksRope: number | null, limitWeeksRope: number | null): { rotationWeeks: number; limitWeeks?: number } {
  if (own != null) return kind === 'rope' ? { rotationWeeks: own, limitWeeks: own } : { rotationWeeks: own };
  if (kind !== 'rope') return { rotationWeeks: staleWeeks };
  const target = staleWeeksRope ?? ROPE_TARGET_WEEKS;
  return { rotationWeeks: target, limitWeeks: Math.max(target, limitWeeksRope ?? ROPE_LIMIT_WEEKS) };
}

/** PUT /climbs/:id/route: a route's anchor (null = from its place) and lead-only flag. */
export const RouteFieldsSchema = z.object({ anchor: z.number().int().min(0).max(200).nullable(), leadOnly: z.boolean() });
export type RouteFields = z.infer<typeof RouteFieldsSchema>;

/** POST /sets/:id/strip-anchors: strip every route on these anchors. */
export const StripAnchorsSchema = z.object({ anchors: z.array(z.number().int().min(0).max(200)).min(1).max(200) });

/** The layout of a wall from the rope read, or null for a boulder wall or a rope wall without anchors. */
export const layoutOf = (w: RopeWall | undefined): AnchorLayout | null => (w && w.kind === 'rope' ? anchorLayout(w.anchorStart, w.anchorEnd, w.places) : null);

/** The check inputs a day needs for its rope walls. */
export const ropeCheckInput = (ropes: SetterRopes | undefined): { kinds: Record<string, WallKind>; layouts: Record<string, AnchorLayout>; blends: string[][] } => {
  const walls = ropes?.walls ?? [];
  const layouts: Record<string, AnchorLayout> = {};
  for (const w of walls) {
    const l = layoutOf(w);
    if (l) layouts[w.id] = l;
  }
  return { kinds: Object.fromEntries(walls.map((w) => [w.id, w.kind])), layouts, blends: ropes?.blends ?? [] };
};
