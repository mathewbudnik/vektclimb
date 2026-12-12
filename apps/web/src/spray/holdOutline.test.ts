import { describe, expect, it } from 'vitest';
import { MASK_SIDE, outlineFromMasks, type MaskQuery } from './holdOutline';

type Box = [x0: number, y0: number, x1: number, y1: number];
/** Three logit masks, each the union of some boxes in mask px. */
function logits(...masks: Box[][]): Float32Array {
  const out = new Float32Array(3 * MASK_SIDE * MASK_SIDE).fill(-8);
  masks.forEach((boxes, k) => {
    for (const [x0, y0, x1, y1] of boxes)
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out[k * MASK_SIDE * MASK_SIDE + y * MASK_SIDE + x] = 8;
  });
  return out;
}

const query = (over: Partial<MaskQuery>): MaskQuery => ({
  logits: logits([[100, 100, 140, 120]]),
  scores: [0.9, 0.1, 0.1],
  tap: [120, 110],
  used: [MASK_SIDE, MASK_SIDE],
  ringArea: 500,
  maxArea: 5000,
  open: { left: true, top: true, right: true, bottom: true },
  ...over,
});

const bounds = (pts: readonly (readonly [number, number])[]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

const near = (got: number[], want: number[]) => want.forEach((w, i) => expect(Math.abs(got[i]! - w)).toBeLessThanOrEqual(1));

describe('outlineFromMasks', () => {
  it('traces the shape under the tap in mask pixels', () => {
    const pts = outlineFromMasks(query({}))!;
    expect(pts.length).toBeGreaterThanOrEqual(3);
    expect(pts.length).toBeLessThanOrEqual(16);
    near(bounds(pts), [100, 100, 140, 120]);
  });

  it('takes the best scoring answer', () => {
    const pts = outlineFromMasks(query({ logits: logits([[90, 90, 150, 130]], [[100, 100, 140, 120]]), scores: [0.5, 0.9, 0] }))!;
    near(bounds(pts), [100, 100, 140, 120]);
  });

  it('keeps only the piece under the tap', () => {
    const pts = outlineFromMasks(query({ logits: logits([[100, 100, 140, 120], [200, 200, 240, 240]]) }))!;
    near(bounds(pts), [100, 100, 140, 120]);
  });

  it('takes the larger shape when the best answer is only the bolt', () => {
    const pts = outlineFromMasks(query({ logits: logits([[118, 108, 122, 112]], [[100, 100, 140, 120]]), scores: [0.9, 0.85, 0] }))!;
    near(bounds(pts), [100, 100, 140, 120]);
  });

  it('gives nothing for a bolt with no convincing shape around it', () => {
    expect(outlineFromMasks(query({ logits: logits([[118, 108, 122, 112]], [[100, 100, 140, 120]]), scores: [0.9, 0.4, 0] }))).toBeNull();
  });

  it('gives nothing when the best answer is the whole wall', () => {
    expect(outlineFromMasks(query({ logits: logits([[0, 0, 256, 256]], [[100, 100, 140, 120]]), scores: [0.99, 0.9, 0] }))).toBeNull();
  });

  it('gives nothing when the model is unsure', () => {
    expect(outlineFromMasks(query({ scores: [0.8, 0.1, 0.1] }))).toBeNull();
  });

  it('gives nothing for a ragged shape, as bare wall between holds is', () => {
    const cross: Box[] = [[60, 118, 180, 122], [118, 60, 122, 180]];
    expect(outlineFromMasks(query({ logits: logits(cross), tap: [120, 120] }))).toBeNull();
  });

  it('gives nothing when the piece edge cuts the hold', () => {
    expect(outlineFromMasks(query({ logits: logits([[0, 100, 40, 120]]), tap: [20, 110] }))).toBeNull();
  });

  it('keeps a hold on the photo edge', () => {
    const open = { left: false, top: true, right: true, bottom: true };
    expect(outlineFromMasks(query({ logits: logits([[0, 100, 40, 120]]), tap: [20, 110], open }))).not.toBeNull();
  });

  it('gives nothing for empty answers', () => {
    expect(outlineFromMasks(query({ logits: logits() }))).toBeNull();
  });

  it('keeps a round shape to 16 points or fewer', () => {
    const rows: Box[] = [];
    for (let y = -30; y <= 30; y++) {
      const half = Math.round(Math.sqrt(900 - y * y));
      rows.push([128 - half, 128 + y, 128 + half + 1, 129 + y]);
    }
    const pts = outlineFromMasks(query({ logits: logits(rows), tap: [128, 128] }))!;
    expect(pts.length).toBeGreaterThanOrEqual(8);
    expect(pts.length).toBeLessThanOrEqual(16);
    near(bounds(pts), [98, 98, 159, 159]);
  });
});
