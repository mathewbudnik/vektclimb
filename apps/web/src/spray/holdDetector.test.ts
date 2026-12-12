import { describe, expect, it } from 'vitest';
import { holdDetector, outlineOnPhoto, pieceAt } from './holdDetector';
import { MASK_SIDE } from './holdOutline';

describe('pieceAt', () => {
  it('reads a third of the longer side with the tap near the middle', () => {
    const p = pieceAt([0.5, 0.5], 2048, 1536);
    expect([p.width, p.height]).toEqual([683, 683]);
    expect(Math.abs(p.x + p.width / 2 - 1024)).toBeLessThanOrEqual(171);
    expect(Math.abs(p.y + p.height / 2 - 768)).toBeLessThanOrEqual(171);
  });

  it('stays on the photo', () => {
    expect(pieceAt([0, 0], 2048, 1536)).toMatchObject({ x: 0, y: 0 });
    expect(pieceAt([1, 1], 2048, 1536)).toMatchObject({ x: 2048 - 683, y: 1536 - 683 });
  });

  it('gives neighbouring taps the same piece', () => {
    expect(pieceAt([0.5, 0.5], 2048, 1536)).toEqual(pieceAt([0.51, 0.51], 2048, 1536));
  });
});

describe('outlineOnPhoto', () => {
  it('puts the outline back where it is on the whole photo', () => {
    const width = 1536;
    const height = 1536;
    const piece = { x: 512, y: 256, width: 512, height: 512 };
    // Mask pixels are two photo pixels each here: a 40 × 20 mask box is 80 × 40 on the photo.
    const logits = new Float32Array(3 * MASK_SIDE * MASK_SIDE).fill(-8);
    for (let y = 100; y < 120; y++) for (let x = 100; x < 140; x++) logits[y * MASK_SIDE + x] = 8;
    const points = outlineOnPhoto(piece, [(512 + 240) / width, (256 + 220) / height], width, height, logits, [0.9, 0, 0])!;
    const xs = points.map((p) => p[0] * width);
    const ys = points.map((p) => p[1] * height);
    expect(Math.abs(Math.min(...xs) - 712)).toBeLessThanOrEqual(2);
    expect(Math.abs(Math.max(...xs) - 792)).toBeLessThanOrEqual(2);
    expect(Math.abs(Math.min(...ys) - 456)).toBeLessThanOrEqual(2);
    expect(Math.abs(Math.max(...ys) - 496)).toBeLessThanOrEqual(2);
  });
});

describe('holdDetector', () => {
  it('answers null where there is no worker', async () => {
    await expect(holdDetector('blob:photo').find([0.5, 0.5])).resolves.toBeNull();
  });
});
