// Shrinks and re-encodes a spray wall photo in the browser before upload. Drawing it onto a canvas drops EXIF and GPS.
// Unlike the setter's downscale, a file the browser can't decode is refused: the original is never sent.
import { SPRAY_PHOTO_MAX_BYTES, SPRAY_PHOTO_MAX_SIDE, SPRAY_PHOTO_MIN_SIDE, SPRAY_PHOTO_SERVER_MAX_SIDE, SPRAY_PHOTO_TARGET_BYTES } from '@vekt/shared';
import { fitWithin } from '../setter/media/downscale';

export class PhotoError extends Error {
  constructor(readonly code: 'unreadable' | 'too_small' | 'too_large' | 'too_narrow') {
    super(code);
  }
}

const QUALITIES = [0.85, 0.75, 0.65];
const FALLBACK_SIDE = 1600;

type Create = (file: File, options?: ImageBitmapOptions) => Promise<ImageBitmap>;

/** Older iOS Safari throws a TypeError on `imageOrientation`: retry without options. Unreadable only if that fails too. */
export async function decodeBitmap(file: File, create: Create = (f, o) => createImageBitmap(f, o)): Promise<ImageBitmap> {
  try {
    return await create(file, { imageOrientation: 'from-image' });
  } catch (e) {
    if (!(e instanceof TypeError)) throw new PhotoError('unreadable');
  }
  try {
    return await create(file);
  } catch {
    throw new PhotoError('unreadable');
  }
}

/** Draw size: within `max` on the long side, but a wide photo is kept at 320 px on its short side where it was at least that. */
export function drawSize(w: number, h: number, max: number): { width: number; height: number } {
  const fit = fitWithin(w, h, max);
  if (Math.min(fit.width, fit.height) >= SPRAY_PHOTO_MIN_SIDE || Math.min(w, h) < SPRAY_PHOTO_MIN_SIDE) return fit;
  const scale = Math.min(1, SPRAY_PHOTO_MIN_SIDE / Math.min(w, h));
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  return Math.max(width, height) > SPRAY_PHOTO_SERVER_MAX_SIDE ? fit : { width, height };
}

function draw(bitmap: ImageBitmap, width: number, height: number, quality: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError('unreadable');
  ctx.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => {
      // iOS keeps a canvas's memory until it is resized: let it go now.
      canvas.width = 0;
      canvas.height = 0;
      b ? resolve(b) : reject(new PhotoError('unreadable'));
    }, 'image/jpeg', quality),
  );
}

/** A JPEG of at most 2,048 px aimed at 1.5 MB, or a PhotoError. Never the original file. */
export async function prepareSprayPhoto(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await decodeBitmap(file);
  try {
    if (Math.min(bitmap.width, bitmap.height) < SPRAY_PHOTO_MIN_SIDE) throw new PhotoError('too_small');
    const { width, height } = drawSize(bitmap.width, bitmap.height, SPRAY_PHOTO_MAX_SIDE);
    if (Math.min(width, height) < SPRAY_PHOTO_MIN_SIDE) throw new PhotoError('too_narrow');
    for (const q of QUALITIES) {
      const blob = await draw(bitmap, width, height, q);
      if (blob.size <= SPRAY_PHOTO_TARGET_BYTES) return { blob, width, height };
    }
    const small = drawSize(bitmap.width, bitmap.height, FALLBACK_SIDE);
    if (Math.min(small.width, small.height) < SPRAY_PHOTO_MIN_SIDE) throw new PhotoError('too_narrow');
    const blob = await draw(bitmap, small.width, small.height, QUALITIES[QUALITIES.length - 1]!);
    if (blob.size > SPRAY_PHOTO_MAX_BYTES) throw new PhotoError('too_large');
    return { blob, ...small };
  } finally {
    bitmap.close();
  }
}
