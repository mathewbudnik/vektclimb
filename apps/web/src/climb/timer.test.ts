import { afterEach, describe, expect, it } from 'vitest';
import {
  IDLE,
  MAX_MS,
  browserStorage,
  clockText,
  elapsedMs,
  isIdle,
  isRunning,
  parseTimer,
  pause,
  remainingMs,
  serializeTimer,
  start,
  startRest,
  timerKey,
  timerStore,
  type StorageLike,
  type TimerState,
} from './timer';

const t0 = 1_800_000_000_000;
const HOUR = 3_600_000;

const mapStorage = (data = new Map<string, string>()): StorageLike => ({
  getItem: (k) => data.get(k) ?? null,
  setItem: (k, v) => void data.set(k, v),
  removeItem: (k) => void data.delete(k),
});
const throwing = (err: Error = new Error('denied')): StorageLike => ({
  getItem: () => {
    throw err;
  },
  setItem: () => {
    throw err;
  },
  removeItem: () => {
    throw err;
  },
});
const raw = (o: Record<string, unknown>) => JSON.stringify({ v: 1, startedAt: null, carriedMs: 0, restMs: null, ...o });

describe('time across a suspend, never a tick count', () => {
  it('reads an hour after start from the stored start', () => {
    const s = start(IDLE, t0);
    expect(elapsedMs(s, t0 + HOUR)).toBe(HOUR);
    expect(clockText(elapsedMs(s, t0 + HOUR))).toBe('1:00:00');
  });
  it('survives a reload through storage', () => {
    const data = new Map<string, string>();
    timerStore(mapStorage(data)).write('c1', start(IDLE, t0));
    const s = timerStore(mapStorage(data)).read('c1', t0 + HOUR);
    expect(isRunning(s)).toBe(true);
    expect(clockText(elapsedMs(s, t0 + HOUR))).toBe('1:00:00');
  });
  it('a rest read ten minutes on is 0:00, not negative', () => {
    const s = startRest(t0, 180_000);
    expect(remainingMs(s, t0 + 600_000)).toBe(0);
    expect(clockText(remainingMs(s, t0 + 600_000) ?? 0, 'up')).toBe('0:00');
  });
  it('a paused time stays put', () => {
    const p = pause(start(IDLE, t0), t0 + 90_000);
    expect(isRunning(p)).toBe(false);
    expect(clockText(elapsedMs(p, t0 + HOUR))).toBe('1:30');
  });
});

describe('device clock moved backwards', () => {
  it('counts a stretch before the start as 0, and parse keeps it', () => {
    const s = start(IDLE, t0);
    expect(elapsedMs(s, t0 - 60_000)).toBe(0);
    expect(parseTimer(serializeTimer(s), t0 - 60_000)).toEqual(s);
  });
  it('never reduces carriedMs', () => {
    const s: TimerState = { startedAt: t0, carriedMs: 30_000, restMs: null };
    expect(elapsedMs(s, t0 - 5_000)).toBe(30_000);
    expect(pause(s, t0 - 5_000).carriedMs).toBe(30_000);
  });
  it('a rest read before its start has the full time left', () => {
    expect(remainingMs(startRest(t0, 180_000), t0 - 10_000)).toBe(180_000);
  });
});

describe('corrupted or hostile storage', () => {
  const bad: [string, string | null][] = [
    ['null', null],
    ['empty', ''],
    ['NaN', 'NaN'],
    ['string', '"text"'],
    ['array', '[]'],
    ['json null', 'null'],
    ['broken', '{'],
    ['number', '42'],
    ['v2', raw({ v: 2 })],
    ['string startedAt', raw({ startedAt: '123' })],
    ['negative startedAt', raw({ startedAt: -5 })],
    ['zero startedAt', raw({ startedAt: 0 })],
    ['Infinity startedAt', '{"v":1,"startedAt":1e400,"carriedMs":0,"restMs":null}'],
    ['negative carried', raw({ carriedMs: -1 })],
    ['huge carried', raw({ carriedMs: 1e308 })],
    ['bad rest', raw({ restMs: 999 })],
    ['7h old running', raw({ startedAt: t0 - 7 * HOUR })],
    ['7h ahead running', raw({ startedAt: t0 + 7 * HOUR })],
    ['9e15 running', raw({ startedAt: 9e15 })],
    ['proto', '{"__proto__":{"startedAt":1}}'],
    ['missing fields', '{"v":1}'],
  ];
  it.each(bad)('%s reads as IDLE', (_n, value) => {
    expect(parseTimer(value, t0)).toEqual(IDLE);
  });
  it('keeps a valid value with an extra key, and drops the extra key', () => {
    const s = parseTimer(raw({ startedAt: t0 - 1000, extra: 'x' }), t0);
    expect(s).toEqual({ startedAt: t0 - 1000, carriedMs: 0, restMs: null });
    expect(Object.keys(s).sort()).toEqual(['carriedMs', 'restMs', 'startedAt']);
  });
  it('accepts a valid rest', () => {
    expect(parseTimer(serializeTimer(startRest(t0, 180_000)), t0 + 1)).toEqual(startRest(t0, 180_000));
  });
  it('the store removes the key of each bad value', () => {
    for (const [, value] of bad) {
      if (value === null) continue;
      const data = new Map([[timerKey('c1'), value]]);
      expect(timerStore(mapStorage(data)).read('c1', t0)).toEqual(IDLE);
      expect(data.has(timerKey('c1'))).toBe(false);
    }
  });
  it('clockText never returns NaN, Infinity or a minus', () => {
    for (const n of [NaN, Infinity, -Infinity, -5, 1e15, 1e308]) {
      expect(clockText(n)).toMatch(/^\d+:\d\d(:\d\d)?$/);
      expect(clockText(n, 'up')).toMatch(/^\d+:\d\d(:\d\d)?$/);
    }
  });
});

describe('two climbs, two timers', () => {
  it('keeps them apart', () => {
    const data = new Map<string, string>();
    const store = timerStore(mapStorage(data));
    store.write('c1', start(IDLE, t0));
    store.write('c2', pause(start(IDLE, t0 + 10_000), t0 + 40_000), t0 + 40_000);
    const a = store.read('c1', t0 + 60_000);
    const b = store.read('c2', t0 + 60_000);
    expect(isRunning(a)).toBe(true);
    expect(clockText(elapsedMs(a, t0 + 60_000))).toBe('1:00');
    expect(isRunning(b)).toBe(false);
    expect(clockText(elapsedMs(b, t0 + 60_000))).toBe('0:30');
    expect([...data.keys()].sort()).toEqual(['vekt.timer.c1', 'vekt.timer.c2']);
    store.write('c1', IDLE);
    expect(data.has('vekt.timer.c1')).toBe(false);
    expect(store.read('c2', t0 + 60_000)).toEqual(b);
  });
  it('odd ids get their own key', () => {
    const store = timerStore(mapStorage());
    store.write('a/b c', start(IDLE, t0));
    expect(timerKey('a/b c')).not.toBe(timerKey('a'));
    expect(isIdle(store.read('a', t0 + 1))).toBe(true);
    expect(isRunning(store.read('a/b c', t0 + 1))).toBe(true);
  });
});

describe('a paused timer goes stale too', () => {
  const paused = { carriedMs: 30_000, startedAt: null };
  it('paused 7 h ago reads as IDLE and the store removes the key', () => {
    const value = raw({ ...paused, savedAt: t0 - 7 * HOUR });
    expect(parseTimer(value, t0)).toEqual(IDLE);
    const data = new Map([[timerKey('c1'), value]]);
    expect(timerStore(mapStorage(data)).read('c1', t0)).toEqual(IDLE);
    expect(data.has(timerKey('c1'))).toBe(false);
  });
  it('a paused timer saved without a time reads as IDLE', () => {
    expect(parseTimer(raw(paused), t0)).toEqual(IDLE);
  });
  it('a paused timer saved an hour ago is kept', () => {
    expect(parseTimer(raw({ ...paused, savedAt: t0 - HOUR }), t0)).toEqual({ startedAt: null, carriedMs: 30_000, restMs: null });
  });
  it('the store stamps the save time, so a paused timer survives a reload and then expires', () => {
    const data = new Map<string, string>();
    timerStore(mapStorage(data)).write('c1', pause(start(IDLE, t0), t0 + 30_000), t0 + 30_000);
    expect(timerStore(mapStorage(data)).read('c1', t0 + HOUR).carriedMs).toBe(30_000);
    expect(isIdle(timerStore(mapStorage(data)).read('c1', t0 + 30_000 + 7 * HOUR))).toBe(true);
  });
});

describe('two tabs on one storage', () => {
  it('a read sees what the other store wrote, and a reset there', () => {
    const data = new Map<string, string>();
    const a = timerStore(mapStorage(data));
    const b = timerStore(mapStorage(data));
    a.write('c1', start(IDLE, t0), t0);
    expect(isRunning(b.read('c1', t0 + 1))).toBe(true);
    b.write('c1', pause(start(IDLE, t0), t0 + 5_000), t0 + 5_000);
    expect(isRunning(a.read('c1', t0 + 6_000))).toBe(false);
    expect(a.read('c1', t0 + 6_000).carriedMs).toBe(5_000);
    b.write('c1', IDLE);
    expect(isIdle(a.read('c1', t0 + 7_000))).toBe(true);
  });
});

describe('storage unavailable or full', () => {
  it('works from memory when every call throws', () => {
    const store = timerStore(throwing());
    store.write('c1', start(IDLE, t0));
    const s = store.read('c1', t0 + 5_000);
    expect(clockText(elapsedMs(s, t0 + 5_000))).toBe('0:05');
  });
  it('memory wins when setItem is full', () => {
    const full: StorageLike = { getItem: () => null, setItem: () => { throw new DOMException('full', 'QuotaExceededError'); }, removeItem: () => {} };
    const store = timerStore(full);
    const s = start(IDLE, t0);
    store.write('c1', s);
    expect(store.read('c1', t0 + 1)).toEqual(s);
  });
  it('timerStore(null) works from memory', () => {
    const store = timerStore(null);
    store.write('c1', start(IDLE, t0));
    expect(isRunning(store.read('c1', t0 + 1))).toBe(true);
  });
  it('reset removes the memory entry too', () => {
    const store = timerStore(mapStorage());
    store.write('c1', start(IDLE, t0));
    store.write('c1', IDLE);
    expect(isIdle(store.read('c1', t0 + 1))).toBe(true);
  });
  describe('browserStorage', () => {
    const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    afterEach(() => {
      if (had) Object.defineProperty(globalThis, 'localStorage', had);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    });
    it('is null when reading the global throws', () => {
      Object.defineProperty(globalThis, 'localStorage', {
        get() {
          throw new Error('denied');
        },
        configurable: true,
      });
      expect(browserStorage()).toBeNull();
    });
  });
});

describe('transitions and text', () => {
  it('start on a paused state resumes and keeps carriedMs', () => {
    const p = pause(start(IDLE, t0), t0 + 30_000);
    expect(start(p, t0 + 100_000)).toEqual({ startedAt: t0 + 100_000, carriedMs: 30_000, restMs: null });
  });
  it('start on a running state is unchanged', () => {
    const s = start(IDLE, t0);
    expect(start(s, t0 + 5_000)).toEqual(s);
  });
  it('pause on a paused state is unchanged', () => {
    const p = pause(start(IDLE, t0), t0 + 1_000);
    expect(pause(p, t0 + 9_000)).toEqual(p);
  });
  it('startRest throws for a time that is not a preset', () => {
    expect(() => startRest(t0, 5)).toThrow();
  });
  it('elapsed is capped at MAX_MS', () => {
    expect(elapsedMs(start(IDLE, t0), t0 + 10 * HOUR)).toBe(MAX_MS);
  });
  it('remainingMs is null for a stopwatch', () => {
    expect(remainingMs(start(IDLE, t0), t0 + 1)).toBeNull();
  });
  it('isIdle', () => {
    expect(isIdle(IDLE)).toBe(true);
    expect(isIdle(start(IDLE, t0))).toBe(false);
  });
  it.each([
    [0, undefined, '0:00'],
    [999, undefined, '0:00'],
    [999, 'up', '0:01'],
    [179_001, 'up', '3:00'],
    [59_999, undefined, '0:59'],
    [3_599_999, undefined, '59:59'],
    [3_600_000, undefined, '1:00:00'],
    [-5, undefined, '0:00'],
    [NaN, undefined, '0:00'],
    [1e15, undefined, '6:00:00'],
  ] as const)('clockText(%s, %s) is %s', (ms, round, text) => {
    expect(clockText(ms, round)).toBe(text);
  });
});
