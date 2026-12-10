// Shrinks and re-encodes a spray wall photo in the browser before upload. Drawing it onto a canvas drops EXIF and GPS.
// Unlike the setter's downscale, a file the browser can't decode is refused: the original is never sent.
import { SPRAY_PHOTO_MAX_BYTES, SPRAY_PHOTO_MAX_SIDE, SPRAY_PHOTO_MIN_SIDE, SPRAY_PHOTO_TARGET_BYTES } from '@vekt/shared';
import { fitWithin } from '../setter/media/downscale';

export class PhotoError extends Error {
  constructor(readonly code: 'unreadable' | 'too_small' | 'too_large') {
    super(code);
  }
}

const QUALITIES = [0.85, 0.75, 0.65];
const FALLBACK_SIDE = 1600;

function draw(bitmap: ImageBitmap, width: number, height: number, quality: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError('unreadable');
  ctx.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new PhotoError('unreadable'))), 'image/jpeg', quality));
}

/** A JPEG of at most 2,048 px aimed at 1.5 MB, or a PhotoError. Never the original file. */
export async function prepareSprayPhoto(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PhotoError('unreadable');
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, SPRAY_PHOTO_MAX_SIDE);
    if (Math.min(width, height) < SPRAY_PHOTO_MIN_SIDE) throw new PhotoError('too_small');
    for (const q of QUALITIES) {
      const blob = await draw(bitmap, width, height, q);
      if (blob.size <= SPRAY_PHOTO_TARGET_BYTES) return { blob, width, height };
    }
    const small = fitWithin(bitmap.width, bitmap.height, FALLBACK_SIDE);
    if (Math.min(small.width, small.height) < SPRAY_PHOTO_MIN_SIDE) throw new PhotoError('too_large');
    const blob = await draw(bitmap, small.width, small.height, QUALITIES[QUALITIES.length - 1]!);
    if (blob.size > SPRAY_PHOTO_MAX_BYTES) throw new PhotoError('too_large');
    return { blob, ...small };
  } finally {
    bitmap.close();
  }
}
