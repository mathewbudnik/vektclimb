// From a tap on a wall photo to the hold's own outline: cuts the piece of the photo around the tap, asks the model worker and
// traces the answer. Every failure is null, and the editor keeps the round outline it already dropped.
import { fromPx, SPRAY_HOLD_DEFAULT_RADIUS, type Pt } from '@vekt/shared';
import type { ModelAnswer, ModelAsk } from './holdModel.worker';
import { MODEL_SIDE } from './holdModelSize';
import { MASK_SIDE, outlineFromMasks } from './holdOutline';

export type HoldDetector = {
  /** `at` is a fraction of the photo, as are the points that come back. */
  find: (at: Pt) => Promise<Pt[] | null>;
  close: () => void;
};

/** The piece read around a tap is this share of the photo's longer side. */
const PIECE_SHARE = 1 / 3;
/** A hold is at most this share of the photo's area. */
const MAX_HOLD_SHARE = 0.016;
/** With taps waiting and no answer for this long, the model is given up on. The first tap downloads it, so this is generous. */
const IDLE_MS = 120_000;
/** Taps being worked on at once; each holds about 4 MB. One more keeps its round outline. */
export const MAX_WAITING = 12;

export type Piece = { x: number; y: number; width: number; height: number };

/** Pieces sit on a half-step grid, so the tapped one has the tap near its middle and neighbouring taps share it. */
export function pieceAt(at: Pt, width: number, height: number): Piece {
  const side = Math.round(Math.max(width, height) * PIECE_SHARE);
  const step = Math.round(side / 2);
  const start = (p: number, size: number) => Math.min(Math.max(Math.round((p - side / 2) / step) * step, 0), Math.max(size - side, 0));
  return { x: start(at[0] * width, width), y: start(at[1] * height, height), width: Math.min(side, width), height: Math.min(side, height) };
}

/** The model's answer for one piece, as an outline in fractions of the whole photo. */
export function outlineOnPhoto(piece: Piece, at: Pt, width: number, height: number, logits: Float32Array, scores: number[]): Pt[] | null {
  // Mask pixels per photo pixel.
  const s = MASK_SIDE / Math.max(piece.width, piece.height);
  const ring = SPRAY_HOLD_DEFAULT_RADIUS * Math.min(width, height) * s;
  const points = outlineFromMasks({
    logits,
    scores,
    tap: [(at[0] * width - piece.x) * s, (at[1] * height - piece.y) * s],
    used: [piece.width * s, piece.height * s],
    ringArea: Math.PI * ring * ring,
    maxArea: MAX_HOLD_SHARE * width * height * s * s,
    open: { left: piece.x > 0, top: piece.y > 0, right: piece.x + piece.width < width, bottom: piece.y + piece.height < height },
  });
  return points && points.map(([x, y]) => fromPx([piece.x + x / s, piece.y + y / s], { width, height }));
}

export function holdDetector(url: string): HoldDetector {
  let worker: Worker | null = null;
  let off = typeof Worker === 'undefined';
  let next = 0;
  let photo: Promise<ImageBitmap> | null = null;
  const waiting = new Map<number, (a: ModelAnswer | null) => void>();

  let busy = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The clock runs while a tap waits, and starts again with every answer. */
  const watch = () => {
    clearTimeout(timer);
    timer = waiting.size > 0 ? setTimeout(stop, IDLE_MS) : undefined;
  };

  const stop = () => {
    off = true;
    worker?.terminate();
    worker = null;
    for (const done of [...waiting.values()]) done(null);
  };

  const start = () => {
    const w = new Worker(new URL('./holdModel.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<ModelAnswer>) => waiting.get(e.data.id)?.(e.data);
    w.onerror = stop;
    return w;
  };

  const ask = (a: Omit<ModelAsk, 'id' | 'base'>): Promise<ModelAnswer | null> =>
    new Promise((resolve) => {
      const id = ++next;
      const idle = waiting.size === 0;
      waiting.set(id, (answer) => {
        waiting.delete(id);
        watch();
        resolve(answer);
      });
      if (idle) watch();
      (worker ??= start()).postMessage({ ...a, id, base: new URL('/hold-model/', location.origin).href } satisfies ModelAsk, [a.pixels]);
    });

  return {
    async find(at) {
      if (off || busy >= MAX_WAITING) return null;
      busy++;
      try {
        const image = await (photo ??= fetch(url)
          .then((r) => r.blob())
          .then((b) => createImageBitmap(b)));
        const piece = pieceAt(at, image.width, image.height);
        const scale = MODEL_SIDE / Math.max(piece.width, piece.height);
        const width = Math.round(piece.width * scale);
        const height = Math.round(piece.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = MODEL_SIDE;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, piece.x, piece.y, piece.width, piece.height, 0, 0, width, height);
        if (off) return null;
        const answer = await ask({
          key: `${piece.x},${piece.y}`,
          pixels: ctx.getImageData(0, 0, MODEL_SIDE, MODEL_SIDE).data.buffer as ArrayBuffer,
          width,
          height,
          point: [(at[0] * image.width - piece.x) * scale, (at[1] * image.height - piece.y) * scale],
        });
        if (!answer) return null;
        if ('failed' in answer) {
          // No model files here (or they would not load): stop asking.
          if (answer.failed === 'load') stop();
          return null;
        }
        return outlineOnPhoto(piece, at, image.width, image.height, answer.logits, answer.scores);
      } catch {
        return null;
      } finally {
        busy--;
      }
    },
    close: stop,
  };
}
