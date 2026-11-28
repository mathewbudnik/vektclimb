import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readAsk, recordDone, recordNotNow, shouldAsk } from './askPolicy';

const T = 1_800_000_000_000;
const WEEK = 7 * 24 * 3_600_000;

function stubStorage(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  });
}

beforeEach(() => stubStorage());
afterEach(() => vi.unstubAllGlobals());

describe('shouldAsk', () => {
  it('asks a climber who was never asked', () => {
    expect(shouldAsk({ notNow: 0, lastAt: 0, done: false }, T)).toBe(true);
  });

  it('after one Not now, waits 7 days', () => {
    const rec = { notNow: 1, lastAt: T, done: false };
    expect(shouldAsk(rec, T + WEEK - 1)).toBe(false);
    expect(shouldAsk(rec, T + WEEK)).toBe(true);
  });

  it('never asks after two Not nows, or once done', () => {
    expect(shouldAsk({ notNow: 2, lastAt: 0, done: false }, T + 10 * WEEK)).toBe(false);
    expect(shouldAsk({ notNow: 0, lastAt: 0, done: true }, T)).toBe(false);
  });
});

describe('ask storage', () => {
  const empty = { notNow: 0, lastAt: 0, done: false };

  it('reads the empty record when storage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(readAsk()).toEqual(empty);
    expect(() => recordNotNow(T)).not.toThrow();
    expect(() => recordDone()).not.toThrow();
  });

  it('reads the empty record when the stored JSON is invalid', () => {
    stubStorage({ 'vekt.pushAsk': '{nope' });
    expect(readAsk()).toEqual(empty);
    stubStorage({ 'vekt.pushAsk': '"a string"' });
    expect(readAsk()).toEqual(empty);
  });

  it('counts Not now twice and remembers when', () => {
    recordNotNow(T);
    recordNotNow(T + WEEK);
    expect(readAsk()).toEqual({ notNow: 2, lastAt: T + WEEK, done: false });
  });

  it('remembers done', () => {
    recordDone();
    expect(readAsk().done).toBe(true);
  });
});
