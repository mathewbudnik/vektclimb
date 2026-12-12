import { scaleAbout, type Pt } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { BADGE_MIN_PX, FINISH_SCALE, TAIL_GAP_PX, TAIL_PX, badgeAt, finishRing, numberAt, holdsBounds, tails } from './problemMarks';

const photo = { width: 2000, height: 1000 };
const sq = (x: number, y: number, s: number): Pt[] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
const hold = sq(0.4, 0.4, 0.1);
// 0.1 of the photo is 200 px wide and 100 px tall.

describe('constants', () => {
  it('are the ruled sizes', () => {
    expect([TAIL_PX, TAIL_GAP_PX, FINISH_SCALE, BADGE_MIN_PX]).toEqual([14, 8, 1.35, 24]);
  });
});

describe('tails', () => {
  it('a single start hold gets two tails 8 screen px apart that begin at its lowest point', () => {
    const k = 0.5;
    const [a, b] = tails(hold, photo, 2, k);
    expect(a![0][1]).toBeCloseTo(0.5, 9);
    expect(b![0][1]).toBeCloseTo(0.5, 9);
    // 8 screen px at 0.5 screen px per photo px is 16 photo px: 0.008 of 2000.
    expect(Math.abs(b![0][0] - a![0][0])).toBeCloseTo(0.008, 9);
    expect((a![0][0] + b![0][0]) / 2).toBeCloseTo(0.5, 9);
  });
  it('two start holds get one tail each, at the lowest point', () => {
    const [t] = tails(hold, photo, 1, 0.5);
    expect(tails(hold, photo, 1, 0.5)).toHaveLength(1);
    expect(t![0][0]).toBeCloseTo(0.5, 9);
    expect(t![0][1]).toBeCloseTo(0.5, 9);
  });
  it('a tail is 14 screen px long at any zoom and goes straight down', () => {
    for (const k of [0.25, 0.5, 1, 4]) {
      for (const [from, to] of tails(hold, photo, 2, k)) {
        expect(to[0]).toBeCloseTo(from[0], 9);
        expect((to[1] - from[1]) * photo.height * k).toBeCloseTo(14, 6);
      }
    }
  });
  it('starts from the lowest vertex of a tilted outline', () => {
    const tilted: Pt[] = [[0.3, 0.3], [0.4, 0.35], [0.33, 0.45], [0.28, 0.4]];
    const [t] = tails(tilted, photo, 1, 1);
    expect(t![0]).toEqual([0.33, 0.45]);
  });
  it('never runs off the bottom of the photo', () => {
    const [t] = tails(sq(0.4, 0.9, 0.1), photo, 1, 0.5);
    expect(t![1][1]).toBeLessThanOrEqual(1);
  });
});

describe('finishRing', () => {
  it('is the outline scaled 1.35 about its centroid', () => {
    expect(finishRing(hold, photo)).toEqual(scaleAbout(hold, 1.35, photo));
  });
  it('stays inside 0..1 for a hold at the edge', () => {
    for (const p of finishRing(sq(0.9, 0.9, 0.1), photo)) {
      expect(p[0]).toBeGreaterThanOrEqual(0);
      expect(p[0]).toBeLessThanOrEqual(1);
      expect(p[1]).toBeGreaterThanOrEqual(0);
      expect(p[1]).toBeLessThanOrEqual(1);
    }
  });
});

describe('badgeAt', () => {
  it('is hidden when the longest side is under 24 screen px', () => {
    // 200 px by 100 px of photo: the longest side is 200 photo px.
    expect(badgeAt(hold, photo, 0.11)).toBeNull(); // 22 px
    expect(badgeAt(hold, photo, 0.125)).not.toBeNull(); // 25 px
    expect(badgeAt(hold, photo, 1)).not.toBeNull();
  });
  it('sits at the top right corner of the hold', () => {
    expect(badgeAt(hold, photo, 1)).toEqual([0.5, 0.4]);
  });
});

describe('holdsBounds', () => {
  it('is the box round every hold, and null with none', () => {
    expect(holdsBounds([{ points: [[0.2, 0.5], [0.3, 0.6]] }, { points: [[0.1, 0.7], [0.4, 0.4]] }])).toEqual([0.1, 0.4, 0.4, 0.7]);
    expect(holdsBounds([])).toBeNull();
  });
});

describe('numberAt', () => {
  it('sits centred just above the top of the hold, higher when there is a badge to clear', () => {
    const [x, y] = numberAt(hold, photo, 1, false);
    expect(x).toBeCloseTo(900, 6);
    expect(y).toBeCloseTo(400 - 4, 6);
    expect(numberAt(hold, photo, 1, true)[1]).toBeCloseTo(400 - 11, 6);
    expect(numberAt(hold, photo, 0.5, false)[1]).toBeCloseTo(400 - 8, 6);
  });
  it('stays on the photo for a hold at its top edge', () => {
    expect(numberAt(sq(0.4, 0, 0.1), photo, 1, false)[1]).toBeCloseTo(12, 6);
  });
});
