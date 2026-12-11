// The cut-out of the wall photo behind a problem card: the problem's holds, padded, at the card's 3:4 shape. Pure.
import type { PhotoSize, Pt } from '@vekt/shared';

export const THUMB_W = 72;
export const THUMB_H = 96;
export const THUMB_PAD = 0.12;

export type ThumbBox = { x: number; y: number; width: number; height: number };

/**
 * The part of the photo to show, in photo pixels: the holds' bounding box padded by 12% of the photo's shorter side,
 * widened to 3:4 about its centre, and moved inside the photo. A photo that is smaller than the box in one direction
 * limits that direction (the shape then differs from 3:4, and the thumbnail shows the photo around it).
 * Null when there are no points.
 */
export function thumbBox(holds: Pt[][], photo: PhotoSize): ThumbBox | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const pts of holds)
    for (const [px, py] of pts) {
      x0 = Math.min(x0, px * photo.width);
      x1 = Math.max(x1, px * photo.width);
      y0 = Math.min(y0, py * photo.height);
      y1 = Math.max(y1, py * photo.height);
    }
  if (!Number.isFinite(x0)) return null;
  const pad = THUMB_PAD * Math.min(photo.width, photo.height);
  let w = x1 - x0 + 2 * pad;
  let h = y1 - y0 + 2 * pad;
  if (w * THUMB_H < h * THUMB_W) w = (h * THUMB_W) / THUMB_H;
  else h = (w * THUMB_H) / THUMB_W;
  w = Math.min(w, photo.width);
  h = Math.min(h, photo.height);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const x = Math.min(Math.max(cx - w / 2, 0), photo.width - w);
  const y = Math.min(Math.max(cy - h / 2, 0), photo.height - h);
  return { x, y, width: w, height: h };
}
