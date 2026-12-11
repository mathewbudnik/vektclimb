import { describe, expect, it } from 'vitest';
import {
  SPRAY_HEAT_BINS,
  SPRAY_HOLD_CHECK_SHOWN,
  SprayHoldCheckBodySchema,
  SprayHoldCheckSchema,
  SprayHoldUseSchema,
  SprayPhotoHistorySchema,
  heatBin,
} from './sprayReset';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);

describe('heatBin', () => {
  it('bins the problem count into five', () => {
    expect(SPRAY_HEAT_BINS).toEqual([0, 1, 3, 6, 11]);
    const at = (n: number) => heatBin(n);
    expect([0, 1, 2, 3, 5, 6, 10, 11, 500].map(at)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe('SprayHoldCheckBodySchema', () => {
  it('takes 1 to 600 unique uuids and nothing else', () => {
    expect(SprayHoldCheckBodySchema.safeParse({ holds: ids(1) }).success).toBe(true);
    expect(SprayHoldCheckBodySchema.safeParse({ holds: ids(600) }).success).toBe(true);
    expect(SprayHoldCheckBodySchema.safeParse({ holds: [] }).success).toBe(false);
    expect(SprayHoldCheckBodySchema.safeParse({ holds: ids(601) }).success).toBe(false);
    expect(SprayHoldCheckBodySchema.safeParse({ holds: ['nope'] }).success).toBe(false);
    expect(SprayHoldCheckBodySchema.safeParse({ holds: [ids(1)[0], ids(1)[0]] }).success).toBe(false);
    expect(SprayHoldCheckBodySchema.safeParse({ holds: ids(1), extra: 1 }).success).toBe(false);
    expect(SprayHoldCheckBodySchema.safeParse({}).success).toBe(false);
  });
  it('lower-cases the ids, and a capitalised repeat is a duplicate', () => {
    const [a] = ids(1) as [string];
    const up = a.replace(/[a-f]/g, (c) => c.toUpperCase()).toUpperCase();
    expect(SprayHoldCheckBodySchema.parse({ holds: [up] }).holds).toEqual([a.toLowerCase()]);
    expect(SprayHoldCheckBodySchema.safeParse({ holds: [a, up] }).success).toBe(false);
  });
});

describe('SprayHoldUseSchema', () => {
  const h = ids(1)[0]!;
  it('takes tuples of a hold id and four counts', () => {
    expect(SprayHoldUseSchema.safeParse({ photoId: 'p', problems: 2, holds: [[h, 1, 2, 0, 0]] }).success).toBe(true);
    expect(SprayHoldUseSchema.safeParse({ photoId: 'p', problems: 2, holds: [[h, -1, 2, 0, 0]] }).success).toBe(false);
    expect(SprayHoldUseSchema.safeParse({ photoId: 'p', problems: 2, holds: [[h, 1, 2, 0]] }).success).toBe(false);
    expect(SprayHoldUseSchema.safeParse({ photoId: 'p', problems: 2, holds: [[h, 1, 2, 0, 0, 9]] }).success).toBe(false);
    expect(SprayHoldUseSchema.safeParse({ photoId: 'p', problems: 2, holds: [], extra: 1 }).success).toBe(false);
  });
});

describe('SprayHoldCheckSchema', () => {
  it('shows at most 50 problems', () => {
    const row = { id: 'a', name: 'A', grade: null, sends: 0, holds: 1 };
    expect(SprayHoldCheckSchema.safeParse({ total: 80, drafts: 0, others: 0, problems: Array.from({ length: SPRAY_HOLD_CHECK_SHOWN }, () => row) }).success).toBe(true);
    expect(SprayHoldCheckSchema.safeParse({ total: 80, drafts: 0, others: 0, problems: Array.from({ length: SPRAY_HOLD_CHECK_SHOWN + 1 }, () => row) }).success).toBe(false);
  });
});

describe('SprayPhotoHistorySchema', () => {
  const p = { id: 'a', version: 1, width: 10, height: 10, publishedAt: 1, replacedAt: null, current: true, problemCount: 0 };
  it('is strict', () => {
    expect(SprayPhotoHistorySchema.safeParse({ photos: [p] }).success).toBe(true);
    expect(SprayPhotoHistorySchema.safeParse({ photos: [{ ...p, extra: 1 }] }).success).toBe(false);
    expect(SprayPhotoHistorySchema.safeParse({ photos: [{ ...p, replacedAt: 5 }] }).success).toBe(true);
  });
});
