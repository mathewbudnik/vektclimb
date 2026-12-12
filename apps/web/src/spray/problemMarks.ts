// Where the role marks go, as fractions of the photo (0..1) like the outlines themselves. `k` is screen px per photo px, so a mark
// that is a fixed size on screen is divided by `k` and by the photo's size.
import { boundsOf, scaleAbout, type PhotoSize, type Pt } from '@vekt/shared';

export type Seg = readonly [Pt, Pt];

export const TAIL_PX = 14;
export const TAIL_GAP_PX = 8;
export const FINISH_SCALE = 1.35;
export const BADGE_MIN_PX = 24;
export const NUMBER_PX = 14;

/** `count` straight-down tails from the hold's lowest point, TAIL_PX long on screen. Two tails sit TAIL_GAP_PX apart, centred. */
export function tails(points: Pt[], photo: PhotoSize, count: 1 | 2, k: number): Seg[] {
  const low = points.reduce((a, p) => (p[1] > a[1] ? p : a));
  const dx = TAIL_GAP_PX / 2 / k / photo.width;
  const end = Math.min(1, low[1] + TAIL_PX / k / photo.height);
  const xs = count === 2 ? [low[0] - dx, low[0] + dx] : [low[0]];
  return xs.map((x): Seg => [[x, low[1]], [x, end]]);
}

/** The outline grown about its centroid, for the double outline of a finish hold. */
export const finishRing = (points: Pt[], photo: PhotoSize): Pt[] => scaleAbout(points, FINISH_SCALE, photo);

/** The top right corner of the hold, where the S or T badge goes; null when the hold is under BADGE_MIN_PX on screen. */
export function badgeAt(points: Pt[], photo: PhotoSize, k: number): Pt | null {
  const [x0, y0, x1, y1] = boundsOf(points);
  const longest = Math.max((x1 - x0) * photo.width, (y1 - y0) * photo.height) * k;
  return longest < BADGE_MIN_PX ? null : [x1, y0];
}

/** The box round all of a problem's holds; null with no holds. */
export function holdsBounds(holds: { points: Pt[] }[]): [number, number, number, number] | null {
  const points = holds.flatMap((h) => h.points);
  return points.length ? boundsOf(points) : null;
}

/**
 * Where a hold's number goes, in photo pixels: the middle of its text's baseline, just above the outline's top edge, and higher
 * when an S or T badge sits on that edge. A hold at the top of the photo keeps its number on the photo.
 */
export function numberAt(points: Pt[], photo: PhotoSize, k: number, badged: boolean): Pt {
  const [x0, y0, x1] = boundsOf(points);
  return [((x0 + x1) / 2) * photo.width, Math.max(y0 * photo.height - (badged ? 11 : 4) / k, 12 / k)];
}
