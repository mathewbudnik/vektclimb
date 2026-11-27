import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveGym } from './GymContext';
import { bumpAskCount, readAskCount, readGym, writeGym } from './storage';

function stubStorage(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  });
}

beforeEach(() => stubStorage());
afterEach(() => vi.unstubAllGlobals());

describe('gym storage', () => {
  it('storage that throws falls back to sst', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(readGym()).toBeNull();
    expect(readAskCount()).toBe(0);
    expect(() => writeGym('memorial')).not.toThrow();
    expect(() => bumpAskCount()).not.toThrow();
    expect(resolveGym(null)).toBe('sst');
  });

  it('round-trips a slug', () => {
    writeGym('memorial');
    expect(readGym()).toBe('memorial');
    expect(resolveGym(null)).toBe('memorial');
    expect(resolveGym('katy')).toBe('katy');
  });

  it('ignores an unknown stored slug', () => {
    stubStorage({ 'vekt.gym': 'nonsense' });
    expect(readGym()).toBeNull();
    expect(resolveGym(null)).toBe('sst');
  });

  it('counts dismissals', () => {
    expect(readAskCount()).toBe(0);
    bumpAskCount();
    bumpAskCount();
    expect(readAskCount()).toBe(2);
  });
});
