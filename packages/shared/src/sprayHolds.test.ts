import { describe, expect, it } from 'vitest';
import {
  SPRAY_HOLDS_MAX_BYTES,
  boundsOf,
  centroid,
  checkHold,
  distanceToOutlinePx,
  holdAt,
  isSimplePolygon,
  moveBy,
  parseHoldSet,
  pointInPolygon,
  polygonAreaPx,
  ringAt,
  roundCoord,
  scaleAbout,
  toPx,
  type PhotoSize,
  type Pt,
  type SprayHold,
} from './sprayHolds';

const P: PhotoSize = { width: 2048, height: 1536 };
let seq = 0;
const id = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
const square = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const body = (holds: unknown[], baseVersion = 0) => ({ baseVersion, holds });
const hold = (points: unknown, hid: string = id()) => ({ id: hid, points });
const problemOf = (raw: unknown, photo = P) => {
  const r = parseHoldSet(raw, photo);
  return r.ok ? null : r.problem;
};
const GOOD = square(0.1, 0.1, 0.05, 0.05);

describe('parseHoldSet', () => {
  it('accepts a good set and returns rounded coordinates', () => {
    const r = parseHoldSet(body([hold([[0.123456, 0.2], [0.3, 0.2], [0.3, 0.3], [0.12, 0.3]])], 3), P);
    expect(r).toMatchObject({ ok: true, baseVersion: 3 });
    if (r.ok) expect(r.holds[0]!.points[0]).toEqual([0.1235, 0.2]);
  });
  it('refuses non-finite and non-number coordinates as shape', () => {
    expect(problemOf(body([hold([[Infinity, 0.5], [0.2, 0.2], [0.3, 0.1]])]))?.reason).toBe('shape');
    const parsed = JSON.parse('{"baseVersion":0,"holds":[{"id":"' + id() + '","points":[[1e999,0.5],[0.2,0.2],[0.3,0.1]]}]}');
    expect(problemOf(parsed)?.reason).toBe('shape');
    expect(problemOf(body([hold([[null, 0.5], [0.2, 0.2], [0.3, 0.1]])]))?.reason).toBe('shape');
    expect(problemOf(body([hold([['0.5', 0.5], [0.2, 0.2], [0.3, 0.1]])]))?.reason).toBe('shape');
    expect(problemOf(body([hold([[NaN, 0.5], [0.2, 0.2], [0.3, 0.1]])]))?.reason).toBe('shape');
  });
  it('checks the 0..1 range after rounding', () => {
    const at = (x: number) => problemOf(body([hold([[x, 0.1], [x + 0.05, 0.1], [x + 0.05, 0.2], [x, 0.2]])]));
    expect(at(-0.0001)?.reason).toBe('range');
    expect(at(0.9501)?.reason).toBe('range');
    expect(at(0)).toBeNull();
    expect(problemOf(body([hold(square(0.95, 0.1, 0.05, 0.1))]))).toBeNull(); // right edge exactly 1
    expect(problemOf(body([hold(square(-0.00004, 0.1, 0.05, 0.1))]))).toBeNull(); // rounds to -0, then 0
  });
  it('refuses extra keys, point counts outside 3..16 and bad ids', () => {
    expect(problemOf(body([{ ...hold(GOOD), role: 'start' }]))?.reason).toBe('shape');
    expect(problemOf({ ...body([]), extra: 1 })?.reason).toBe('shape');
    expect(problemOf(body([hold([[0.1, 0.1], [0.2, 0.2]])]))?.reason).toBe('shape');
    expect(problemOf(body([hold(ringAt([0.5, 0.5], 40, P, 17))]))?.reason).toBe('shape');
    expect(problemOf(body([hold(ringAt([0.5, 0.5], 40, P, 16))]))).toBeNull();
    expect(problemOf(body([hold(`${id()}`.replace(/[0-9]/, '\u0663'))]))?.reason).toBe('shape'); // ids are ASCII, which chunksOf relies on
    expect(problemOf(body([hold(GOOD, 'not-a-uuid')]))?.reason).toBe('shape');
    expect(problemOf(body([hold(GOOD)], -1))?.reason).toBe('shape');
    expect(problemOf(null)?.reason).toBe('shape');
  });
  it('refuses 601 holds as too_many and takes 600', () => {
    expect(problemOf(body(Array.from({ length: 601 }, () => hold(GOOD))))?.reason).toBe('too_many');
    expect(parseHoldSet(body(Array.from({ length: 600 }, () => hold(GOOD))), P).ok).toBe(true);
  });
  it('refuses a repeated id with the second index', () => {
    const a = id();
    expect(problemOf(body([hold(GOOD, a), hold(GOOD, id()), hold(GOOD, a)]))).toEqual({ index: 2, reason: 'duplicate_id' });
  });
  it('refuses consecutive equal points, also those that only match after rounding', () => {
    expect(problemOf(body([hold([[0.1, 0.1], [0.1, 0.1], [0.2, 0.2], [0.1, 0.3]])]))?.reason).toBe('repeat');
    expect(problemOf(body([hold([[0.1, 0.1], [0.10001, 0.1], [0.2, 0.2], [0.1, 0.3]])]))?.reason).toBe('repeat');
    expect(problemOf(body([hold([[0.1, 0.1], [0.2, 0.2], [0.1, 0.3], [0.1, 0.1]])]))?.reason).toBe('repeat'); // last to first
  });
  it('refuses flat, tiny and huge outlines', () => {
    expect(problemOf(body([hold([[0.1, 0.1], [0.2, 0.1], [0.3, 0.1]])]))?.reason).toBe('small');
    expect(problemOf(body([hold(square(0.1, 0.1, 4 / 2048, 4 / 1536))]))?.reason).toBe('small');
    expect(problemOf(body([hold(square(0.1, 0.1, 0.4, 0.4))]))?.reason).toBe('large');
  });
  it('measures area in pixels, not in 0..1', () => {
    const flat: PhotoSize = { width: 2048, height: 320 };
    const tall: PhotoSize = { width: 2048, height: 2048 };
    const box = square(0.1, 0.1, 0.002, 0.02);
    expect(problemOf(body([hold(box)]), flat)?.reason).toBe('small');
    expect(problemOf(body([hold(box)]), tall)).toBeNull();
  });
  it('refuses outlines that cross or touch themselves', () => {
    expect(problemOf(body([hold([[0.1, 0.1], [0.3, 0.3], [0.3, 0.1], [0.1, 0.4]])]))?.reason).toBe('crosses'); // asymmetric bow-tie
    const touch: Pt[] = [[0.1, 0.1], [0.3, 0.1], [0.3, 0.3], [0.2, 0.1], [0.2, 0.4], [0.1, 0.3]]; // fourth edge starts on the first
    expect(problemOf(body([hold(touch)]))?.reason).toBe('crosses');
  });
  it('passes the worst case, 600 holds of 16 points, under the byte cap', () => {
    const holds = Array.from({ length: 600 }, (_, i) => {
      const c: Pt = [0.03 + (i % 30) * 0.032, 0.03 + Math.floor(i / 30) * 0.045];
      return hold(ringAt(c, 12, P, 16));
    });
    const text = JSON.stringify(body(holds));
    expect(text.length).toBeLessThan(SPRAY_HOLDS_MAX_BYTES);
    const t0 = performance.now();
    const r = parseHoldSet(JSON.parse(text), P);
    const ms = performance.now() - t0;
    console.log(`parseHoldSet worst case (600 x 16): ${ms.toFixed(1)} ms, ${text.length} bytes`);
    expect(r.ok).toBe(true);
  });
});

describe('geometry', () => {
  it('roundCoord rounds to 4 decimals and drops -0', () => {
    expect(roundCoord(0.123456)).toBe(0.1235);
    expect(Object.is(roundCoord(-0.00001), 0)).toBe(true);
  });
  it('area, bounds, centroid, simple polygons', () => {
    const s = square(0.25, 0.25, 0.5, 0.5);
    expect(polygonAreaPx(s, P)).toBeCloseTo(1024 * 768);
    expect(boundsOf(s)).toEqual([0.25, 0.25, 0.75, 0.75]);
    expect(centroid(s, P)[0]).toBeCloseTo(0.5);
    expect(centroid(s, P)[1]).toBeCloseTo(0.5);
    expect(isSimplePolygon(s, P)).toBe(true);
    expect(checkHold([[0.1, 0.1], [0.5, 0.1], [0.2, 0.1]], P)).toBe('small');
  });
  it('refuses a T-touch that float products would miss, and a collinear fold-back on an odd-sized photo', () => {
    const odd: PhotoSize = { width: 1001, height: 1003 };
    const t: Pt[] = [[0.1, 0.1], [0.1012, 0.1006], [0.1012, 0.1506], [0.1006, 0.1003], [0.1, 0.15]];
    expect(isSimplePolygon(t, P)).toBe(false);
    expect(checkHold(t, P)).toBe('crosses');
    // A -> B -> C where C lies on A-B in pixels (1001 x 1003): the second edge folds back over the first
    const spike: Pt[] = [[0.1, 0.1], [0.3006, 0.3002], [0.2003, 0.2001], [0.1, 0.5]];
    expect(isSimplePolygon(spike, odd)).toBe(false);
    expect(checkHold(spike, odd)).toBe('crosses');
  });
  it('treats a spike that folds back as not simple', () => {
    expect(isSimplePolygon([[0.1, 0.1], [0.4, 0.1], [0.2, 0.1], [0.3, 0.4]], P)).toBe(false);
  });
  it('point in polygon and distance are in pixels', () => {
    const s = square(0.25, 0.25, 0.5, 0.5);
    expect(pointInPolygon([0.5, 0.5], s, P)).toBe(true);
    expect(pointInPolygon([0.9, 0.5], s, P)).toBe(false);
    expect(distanceToOutlinePx([0.76, 0.5], s, P)).toBeCloseTo(0.01 * 2048);
  });
});

describe('holdAt', () => {
  const big: SprayHold = { id: 'big', points: square(0.2, 0.2, 0.4, 0.4) };
  const small: SprayHold = { id: 'small', points: square(0.3, 0.3, 0.1, 0.1) };
  const far: SprayHold = { id: 'far', points: square(0.8, 0.1, 0.05, 0.05) };
  const holds = [big, small, far];
  it('inside two nested holds picks the smaller', () => expect(holdAt(holds, [0.35, 0.35], P, 10)?.id).toBe('small'));
  it('inside only the big one picks it', () => expect(holdAt(holds, [0.5, 0.5], P, 10)?.id).toBe('big'));
  it('outside but near an edge picks the nearest, within the pixel tolerance', () => {
    expect(holdAt(holds, [0.8 - 5 / 2048, 0.125], P, 10)?.id).toBe('far');
    expect(holdAt(holds, [0.8 - 20 / 2048, 0.125], P, 10)).toBeNull();
  });
  it('tolerance is in pixels, so a tall photo does not stretch it', () => {
    const tall: PhotoSize = { width: 1000, height: 4000 };
    const h: SprayHold = { id: 'h', points: square(0.4, 0.4, 0.1, 0.05) };
    expect(holdAt([h], [0.45, 0.4 - 8 / 4000], tall, 10)?.id).toBe('h');
    expect(holdAt([h], [0.45, 0.4 - 12 / 4000], tall, 10)).toBeNull();
  });
});

describe('ringAt, scaleAbout, moveBy', () => {
  it('a ring on a 2048x320 photo is round in pixels', () => {
    const flat: PhotoSize = { width: 2048, height: 320 };
    const ring = ringAt([0.5, 0.5], 40, flat);
    expect(ring).toHaveLength(8);
    const c = toPx([0.5, 0.5], flat);
    for (const p of ring) {
      const q = toPx(p, flat);
      expect(Math.hypot(q[0] - c[0], q[1] - c[1])).toBeCloseTo(40, 0);
    }
  });
  it('a ring near a corner is clamped into 0..1', () => {
    for (const p of ringAt([0.001, 0.999], 60, P)) {
      expect(p[0]).toBeGreaterThanOrEqual(0);
      expect(p[1]).toBeLessThanOrEqual(1);
    }
  });
  it('scaleAbout grows about the centroid and clamps', () => {
    const s = square(0.4, 0.4, 0.1, 0.1);
    expect(polygonAreaPx(scaleAbout(s, 2, P), P) / polygonAreaPx(s, P)).toBeCloseTo(4, 2);
    for (const p of scaleAbout(square(0.9, 0.9, 0.1, 0.1), 3, P)) expect(Math.max(p[0], p[1])).toBeLessThanOrEqual(1);
  });
  it('moveBy keeps every point in 0..1 and moves the shape whole', () => {
    const s = square(0.8, 0.1, 0.1, 0.1);
    expect(boundsOf(moveBy(s, 0.5, -0.5))).toEqual([0.9, 0, 1, 0.1]);
    expect(moveBy(s, 0.05, 0.05)[0]).toEqual([0.85, 0.15]);
  });
});
