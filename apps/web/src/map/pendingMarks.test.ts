import { beforeEach, describe, expect, it } from 'vitest';
import { PENDING_MAX_AGE_MS, clearPendingMarks, pendingMarksFor, pendingWall, savePendingMarks } from './pendingMarks';

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
} as Storage;

const T = 1_000_000;
const keep = (marks: Record<string, 'sent' | 'flash'>) => savePendingMarks({ gym: 'sst', wallId: 'w5', marks }, T);

describe('pending marks', () => {
  beforeEach(() => store.clear());

  it('come back for the same gym and wall', () => {
    keep({ c1: 'sent', c2: 'flash' });
    expect(pendingWall('sst', T + 1000)).toBe('w5');
    expect(pendingMarksFor('sst', 'w5', T + 1000)).toEqual({ c1: 'sent', c2: 'flash' });
  });

  it('stay at their own gym and wall', () => {
    keep({ c1: 'sent' });
    expect(pendingWall('mem', T)).toBeNull();
    expect(pendingMarksFor('sst', 'w4', T)).toEqual({});
  });

  it('marks kept with a tier, before one map for everyone, still come back', () => {
    store.set('vekt:pendingMarks', JSON.stringify({ gym: 'sst', wallId: 'w5', tier: 'CORE', marks: { c1: 'sent' }, at: T }));
    expect(pendingMarksFor('sst', 'w5', T)).toEqual({ c1: 'sent' });
  });

  it('expire after half an hour', () => {
    keep({ c1: 'sent' });
    expect(pendingWall('sst', T + PENDING_MAX_AGE_MS + 1)).toBeNull();
    expect(pendingMarksFor('sst', 'w5', T + PENDING_MAX_AGE_MS + 1)).toEqual({});
  });

  it('unmarking everything, or clearing, leaves nothing', () => {
    keep({ c1: 'sent' });
    keep({});
    expect(pendingWall('sst', T)).toBeNull();
    keep({ c1: 'sent' });
    clearPendingMarks();
    expect(pendingWall('sst', T)).toBeNull();
  });

  it('a broken entry reads as none', () => {
    store.set('vekt:pendingMarks', '{oops');
    expect(pendingWall('sst', T)).toBeNull();
  });
});
