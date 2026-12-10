import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PhotoError, prepareSprayPhoto } from './photo';

const MB = 1_000_000;
let sizes: Record<number, number>; // jpeg size by quality
let drawn: { w: number; h: number }[];
let qualities: number[];
let closed: ReturnType<typeof vi.fn<() => void>>;
let bitmap: { width: number; height: number; close: () => void };
let decodeFails = false;
let canvasNull = false;

beforeEach(() => {
  drawn = [];
  qualities = [];
  closed = vi.fn<() => void>();
  bitmap = { width: 4000, height: 3000, close: closed };
  decodeFails = false;
  canvasNull = false;
  sizes = { 0.85: 1 * MB, 0.75: 1 * MB, 0.65: 1 * MB };
  vi.stubGlobal('createImageBitmap', vi.fn(async () => {
    if (decodeFails) throw new Error('nope');
    return bitmap;
  }));
  vi.stubGlobal('document', {
    createElement: () => {
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => (canvasNull ? null : { drawImage: () => drawn.push({ w: canvas.width, h: canvas.height }) }),
        toBlob: (cb: (b: Blob | null) => void, type: string, q: number) => {
          qualities.push(q);
          expect(type).toBe('image/jpeg');
          cb(new Blob([new Uint8Array(sizes[q] ?? 1)], { type }));
        },
      };
      return canvas;
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const file = new File(['x'], 'wall.heic', { type: 'image/heic' });

describe('prepareSprayPhoto', () => {
  it('refuses a file the browser cannot decode, and never hands back the original', async () => {
    decodeFails = true;
    const r = await prepareSprayPhoto(file).then((v) => v, (e: unknown) => e);
    expect(r).toBeInstanceOf(PhotoError);
    expect((r as PhotoError).code).toBe('unreadable');
  });
  it('draws a 4000x3000 photo at 2048x1536 and returns it with its size', async () => {
    const r = await prepareSprayPhoto(file);
    expect(drawn).toEqual([{ w: 2048, h: 1536 }]);
    expect(r.width).toBe(2048);
    expect(r.height).toBe(1536);
    expect(r.blob).not.toBe(file);
    expect(r.blob.type).toBe('image/jpeg');
    expect(qualities).toEqual([0.85]);
    expect(closed).toHaveBeenCalledTimes(1);
  });
  it('steps quality down until the photo is at most 1.5 MB', async () => {
    sizes = { 0.85: 2 * MB, 0.75: 1.8 * MB, 0.65: 1.4 * MB };
    const r = await prepareSprayPhoto(file);
    expect(qualities).toEqual([0.85, 0.75, 0.65]);
    expect(r.blob.size).toBe(1.4 * MB);
    expect(closed).toHaveBeenCalledTimes(1);
  });
  it('redraws at 1,600 px when no quality fits, and sends a result under the server cap', async () => {
    sizes = { 0.85: 3 * MB, 0.75: 3 * MB, 0.65: 3 * MB };
    const r = await prepareSprayPhoto(file);
    expect(drawn.map((d) => d.w)).toEqual([2048, 2048, 2048, 1600]);
    expect(qualities).toEqual([0.85, 0.75, 0.65, 0.65]);
    expect(r.width).toBe(1600);
    expect(r.height).toBe(1200);
    expect(closed).toHaveBeenCalledTimes(1);
  });
  it('throws too_large when 1,600 px is still over the server cap', async () => {
    sizes = { 0.85: 5 * MB, 0.75: 5 * MB, 0.65: 5 * MB };
    const r = await prepareSprayPhoto(file).then((v) => v, (e: unknown) => e);
    expect((r as PhotoError).code).toBe('too_large');
    expect(closed).toHaveBeenCalledTimes(1);
  });
  it('throws too_small under 320 px on a side, drawing nothing', async () => {
    bitmap = { width: 4000, height: 200, close: closed };
    const r = await prepareSprayPhoto(file).then((v) => v, (e: unknown) => e);
    expect((r as PhotoError).code).toBe('too_small');
    expect(drawn).toEqual([]);
    expect(closed).toHaveBeenCalledTimes(1);
  });
  it('fails closed when the canvas cannot be used', async () => {
    canvasNull = true;
    const r = await prepareSprayPhoto(file).then((v) => v, (e: unknown) => e);
    expect((r as PhotoError).code).toBe('unreadable');
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
