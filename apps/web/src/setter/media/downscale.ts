// Photos are shrunk in the browser before upload (longest side 2,000 px, JPEG), so a phone on gym wifi isn't sending 12 MB.
// The original is not kept. A file the browser can't decode (HEIC outside Safari) goes up as it is.
import { SETTER_PHOTO_MAX_SIDE } from '@vekt/shared';

/** The size that fits `w × h` inside `max` on its longest side, never larger than it was. */
export function fitWithin(w: number, h: number, max = SETTER_PHOTO_MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

export type Prepared = { blob: Blob; width?: number; height?: number };

/** The photo to upload: re-encoded at most 2,000 px when the browser can read it, else the file untouched. */
export async function downscalePhoto(file: File): Promise<Prepared> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return { blob: file };
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return { blob: file, width: bitmap.width, height: bitmap.height };
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  return blob ? { blob, width, height } : { blob: file };
}

/** A video file's length in seconds, read by the browser; null when it can't tell. */
export function videoSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    const done = (s: number | null) => {
      URL.revokeObjectURL(url);
      resolve(s);
    };
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => done(null);
    v.src = url;
  });
}
