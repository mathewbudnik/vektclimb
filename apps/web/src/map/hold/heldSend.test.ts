import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HELD_KEY, clearHeld, readHeldAll, writeHeld, type HeldSend } from './heldSend';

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
    expect(readHeldAll()).toEqual([held({ tries: 3, isFlash: true })]);
  });

  it('reads nothing, junk and a record missing fields as null', () => {
    expect(readHeldAll()).toEqual([]);
    store.set(HELD_KEY, '{not json');
    expect(readHeldAll()).toEqual([]);
    store.set(HELD_KEY, JSON.stringify({ clientId: 'a' }));
    expect(readHeldAll()).toEqual([]);
    store.set(HELD_KEY, 'null');
    expect(readHeldAll()).toEqual([]);
  });

  it('clearHeld removes the record only for its own clientId', () => {
    writeHeld(held({ clientId: 'a' }));
    clearHeld('b');
    expect(readHeldAll().map((r) => r.clientId)).toEqual(['a']);
    clearHeld('a');
    expect(readHeldAll()).toEqual([]);
  });

  it('keeps two records, replaces one with the same clientId, and clearHeld removes only its own', () => {
    writeHeld(held({ clientId: 'a', gym: 'sst' }));
    writeHeld(held({ clientId: 'b', gym: 'memorial' }));
    expect(readHeldAll().map((r) => r.clientId)).toEqual(['a', 'b']);
    writeHeld(held({ clientId: 'a', tries: 2 }));
    expect(readHeldAll().map((r) => [r.clientId, r.tries])).toEqual([['b', 0], ['a', 2]]);
    clearHeld('a');
    expect(readHeldAll().map((r) => r.clientId)).toEqual(['b']);
  });

  it('reads a single stored object as one record and a non-array junk as none', () => {
    store.set(HELD_KEY, JSON.stringify(held({ clientId: 'old' })));
    expect(readHeldAll().map((r) => r.clientId)).toEqual(['old']);
    store.set(HELD_KEY, '[1,{"clientId":"a"},null]');
    expect(readHeldAll()).toEqual([]);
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
    expect(readHeldAll()).toEqual([]);
  });
});
