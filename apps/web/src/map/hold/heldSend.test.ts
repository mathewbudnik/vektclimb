import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HELD_KEY, clearHeld, readHeld, writeHeld, type HeldSend } from './heldSend';

const held = (over: Partial<HeldSend> = {}): HeldSend => ({
  userId: 'u1',
  gym: 'sst',
  clientId: 'a',
  climbId: 'c1',
  wallId: 'w1',
  wallName: 'Hummingbird',
  grade: 'V4',
  isFlash: false,
  tries: 0,
  tappedAt: 1_765_000_000_000,
  ...over,
});

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('held send', () => {
  it('round-trips a record', () => {
    writeHeld(held({ tries: 3, isFlash: true }));
    expect(readHeld()).toEqual(held({ tries: 3, isFlash: true }));
  });

  it('reads nothing, junk and a record missing fields as null', () => {
    expect(readHeld()).toBeNull();
    store.set(HELD_KEY, '{not json');
    expect(readHeld()).toBeNull();
    store.set(HELD_KEY, JSON.stringify({ clientId: 'a' }));
    expect(readHeld()).toBeNull();
    store.set(HELD_KEY, 'null');
    expect(readHeld()).toBeNull();
  });

  it('clearHeld removes the record only for its own clientId', () => {
    writeHeld(held({ clientId: 'a' }));
    clearHeld('b');
    expect(readHeld()?.clientId).toBe('a');
    clearHeld('a');
    expect(readHeld()).toBeNull();
  });

  it('never throws when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    });
    expect(() => writeHeld(held())).not.toThrow();
    expect(() => clearHeld('a')).not.toThrow();
    expect(readHeld()).toBeNull();
  });
});
