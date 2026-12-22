// Track B: the offline queue, and the small helpers behind the bell, the inbox, push settings and the board filter.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls: { method: string; path: string; body: unknown }[] = [];
let answer: (method: string, path: string, body: unknown) => Promise<unknown> = async () => ({});

vi.mock('../api', async (orig) => {
  const real = await orig<typeof import('../api')>();
  return { ...real, call: vi.fn(async (method: string, path: string, body?: unknown) => (calls.push({ method, path, body }), answer(method, path, body))) };
});

// The iOS push plugin: registering answers with a token, and the test sees which listeners are still on.
const listening = new Set<string>();
let apnsFails = false;
vi.mock('@capacitor/push-notifications', () => {
  const handlers = new Map<string, (x: unknown) => void>();
  return {
    PushNotifications: {
      requestPermissions: async () => ({ receive: 'granted' }),
      addListener: async (name: string, fn: (x: unknown) => void) => (handlers.set(name, fn), listening.add(name), { remove: async () => void listening.delete(name) }),
      register: async () => (apnsFails ? handlers.get('registrationError')?.({ error: 'not allowed' }) : handlers.get('registration')?.({ value: 'abc123' })),
    },
  };
});

const { SetterError } = await import('../api');
const { dismiss, isNoConnection, memoryStore, replay, sendOrQueue, setOwner, setStore, withWaiting } = await import('./offlineQueue');
const { badgeText } = await import('./Bell');
const { ago } = await import('./NoticesSheet');
const { deviceLine, turnOffNative, turnOnNative } = await import('./PushSettings');
const { failedLine, waitingLine } = await import('./OfflineBar');
const { keeps, NO_FILTER } = await import('../board/filter');
const { latestUnread, LIVE_KEYS } = await import('../apiLive');
const { QueryClient } = await import('@tanstack/react-query');

const store = memoryStore();
const done = (climbId: string, version: number, status = 5) => ({
  method: 'PUT' as const,
  path: `/climbs/${climbId}`,
  body: { version, status, pin: [1, 2] },
  what: 'Done',
  climb: 'green V3 on Comp Wall 13',
  climbId,
  slug: 'sst',
});
const setOnline = (on: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on });
const offline = () => setOnline(false);
const online = () => setOnline(true);

beforeEach(async () => {
  calls.length = 0;
  for (const x of await store.all()) await store.delete(x.id);
  await setStore(store);
  await setOwner(null);
});
afterEach(() => vi.restoreAllMocks());

describe('offline queue', () => {
  it('sends straight away when online', async () => {
    online();
    answer = async () => ({ version: 2 });
    expect(await sendOrQueue(done('c1', 1))).toEqual({ queued: false, result: { version: 2 } });
    expect(await store.all()).toEqual([]);
  });

  it('keeps a save when the request never reaches the server, and throws a refusal as usual', async () => {
    online();
    answer = async () => {
      throw new TypeError('Failed to fetch');
    };
    expect(await sendOrQueue(done('c1', 1))).toEqual({ queued: true });
    answer = async () => {
      throw new SetterError(409, 'stale');
    };
    await expect(sendOrQueue(done('c1', 1))).rejects.toBeInstanceOf(SetterError);
    expect((await store.all()).map((x) => x.state)).toEqual(['waiting']);
  });

  it('offline it doesn’t even try; back online it sends in order, carrying each climb’s new version on', async () => {
    offline();
    await sendOrQueue(done('c1', 4, 5));
    await sendOrQueue({ ...done('c1', 4, 6), what: 'Status: Checked off' });
    await sendOrQueue(done('c2', 9));
    expect(calls).toEqual([]);
    online();
    let v = 4;
    answer = async (_m, path, body) => {
      const b = body as { version: number };
      if (path === '/climbs/c1') {
        if (b.version !== v) throw new SetterError(409, 'stale');
        return { version: ++v };
      }
      return { version: 10 };
    };
    expect(await replay()).toBe(3);
    expect(calls.map((c) => [c.path, (c.body as { version: number }).version])).toEqual([
      ['/climbs/c1', 4],
      ['/climbs/c1', 5],
      ['/climbs/c2', 9],
    ]);
    expect(await store.all()).toEqual([]);
  });

  it('a later save on the same climb keeps the version an earlier one left, even when the replay stops between them', async () => {
    offline();
    await sendOrQueue(done('c1', 4, 5));
    await sendOrQueue({ ...done('c1', 4, 6), what: 'Status: Checked off' });
    online();
    answer = async () => {
      if (calls.length === 1) return { version: 5 };
      throw new TypeError('Failed to fetch');
    };
    expect(await replay()).toBe(1);
    const [left] = await store.all();
    expect(left!.body).toEqual({ version: 5, status: 6, pin: [1, 2] });
  });

  it('a save waits for the setter who made it: another sign-in on the phone neither sends nor sees it', async () => {
    await setOwner('a@gym.test');
    offline();
    await sendOrQueue(done('c1', 1));
    await setOwner('b@gym.test');
    online();
    answer = async () => ({ version: 2 });
    expect(await replay()).toBe(0);
    expect(calls).toEqual([]);
    expect((await store.all()).map((x) => x.state)).toEqual(['waiting']);
    await setOwner('a@gym.test');
    expect(await replay()).toBe(1);
  });

  it('a save someone else got to first is kept as failed, not forced; a dismissed one is gone', async () => {
    offline();
    await sendOrQueue(done('c1', 1));
    online();
    answer = async (method) => {
      if (method === 'GET') return { version: 3, status: 1, pin: null }; // theirs, not this save
      throw new SetterError(409, 'stale');
    };
    expect(await replay()).toBe(0);
    const [item] = await store.all();
    expect(item!.state).toBe('failed');
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1);
    await replay();
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1); // a failed one is never sent again
    await dismiss(item!.id);
    expect(await store.all()).toEqual([]);
  });

  it('a save that landed but lost its answer is not reported as failed', async () => {
    offline();
    await sendOrQueue(done('c1', 1));
    online();
    answer = async (method) => {
      if (method === 'GET') return { version: 2, status: 5, pin: [1, 2] };
      throw new SetterError(409, 'stale');
    };
    expect(await replay()).toBe(1);
    expect(await store.all()).toEqual([]);
  });

  it('a 403 on replay is failed too; a lost connection stops the replay and keeps the rest', async () => {
    offline();
    await sendOrQueue(done('c1', 1));
    await sendOrQueue(done('c2', 1));
    online();
    answer = async (_m, path) => {
      if (path === '/climbs/c1') throw new SetterError(403, 'not_yours');
      throw new TypeError('Failed to fetch');
    };
    expect(await replay()).toBe(0);
    expect((await store.all()).sort((a, b) => a.at - b.at).map((x) => x.state)).toEqual(['failed', 'waiting']);
  });

  it.each([503, 500, 429, 401])('a passing %i on replay keeps the save waiting, and the next replay sends it', async (status) => {
    offline();
    await sendOrQueue(done('c1', 1, 5));
    await sendOrQueue(done('c1', 1, 6)); // the same climb: never ahead of the save before it
    await sendOrQueue(done('c2', 1));
    online();
    let v = 1;
    let down = true;
    answer = async (_m, path, body) => {
      if (path !== '/climbs/c1') return { version: 2 };
      if (down) throw new SetterError(status, 'unavailable');
      if ((body as { version: number }).version !== v) throw new SetterError(409, 'stale');
      return { version: ++v };
    };
    expect(await replay()).toBe(1);
    expect(calls.map((c) => c.path)).toEqual(['/climbs/c1', '/climbs/c2']);
    expect((await store.all()).map((x) => [x.climbId, x.state])).toEqual([['c1', 'waiting'], ['c1', 'waiting']]);
    down = false;
    expect(await replay()).toBe(2);
    expect(await store.all()).toEqual([]);
  });

  it('a save that has to wait after an earlier one went keeps the version that one left', async () => {
    offline();
    await sendOrQueue(done('c1', 1, 5));
    await sendOrQueue(done('c1', 1, 6));
    online();
    let v = 1;
    let n = 0;
    answer = async (method, _path, body) => {
      if (method === 'GET') return { version: v, status: 5, pin: [1, 2] };
      if (++n === 2) throw new SetterError(503, 'unavailable');
      if ((body as { version: number }).version !== v) throw new SetterError(409, 'stale');
      return { version: ++v };
    };
    expect(await replay()).toBe(1);
    expect(await replay()).toBe(1);
    expect(await store.all()).toEqual([]);
  });

  it('a climb shows what its waiting saves change, the newest last, and keeps the version it was read at', async () => {
    offline();
    await sendOrQueue(done('c1', 1, 5));
    await sendOrQueue(done('c1', 1, 6));
    const read = [{ id: 'c1', status: 1, version: 3 }, { id: 'c2', status: 1, version: 2 }] as never[];
    const shown = withWaiting(read, await store.all());
    expect(shown[0]).toMatchObject({ id: 'c1', status: 6, version: 3 });
    expect(shown[1]).toBe(read[1]);
    online();
    answer = async (method) => {
      if (method === 'GET') return { version: 9, status: 1, pin: null };
      throw new SetterError(409, 'stale');
    };
    await replay();
    expect(withWaiting(read, await store.all())).toEqual(read); // refused: the climb is what the server says
  });

  it('only a 409 is said to be someone else’s change', async () => {
    offline();
    await sendOrQueue(done('c1', 1));
    await sendOrQueue(done('c2', 1));
    online();
    answer = async (method, path) => {
      if (method === 'GET') return { version: 3, status: 1, pin: null };
      throw path === '/climbs/c1' ? new SetterError(409, 'stale') : new SetterError(403, 'not_yours');
    };
    await replay();
    const lines = (await store.all()).sort((a, b) => a.at - b.at || a.climbId.localeCompare(b.climbId)).map(failedLine);
    expect(lines).toEqual(['Couldn’t send: Done on green V3 on Comp Wall 13. Someone changed it.', 'Couldn’t send: Done on green V3 on Comp Wall 13.']);
  });

  it('tells a lost connection from a refusal', () => {
    online();
    expect(isNoConnection(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNoConnection(new SetterError(409, 'taken'))).toBe(false);
  });
});

describe('small helpers', () => {
  it('badge, age, bar and device lines', () => {
    expect(badgeText(3)).toBe('3');
    expect(badgeText(12)).toBe('9+');
    const now = Date.UTC(2026, 11, 7, 12);
    expect(ago(now - 10_000, now)).toBe('just now');
    expect(ago(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(ago(now - 3 * 3_600_000, now)).toBe('3 h ago');
    expect(waitingLine(2, false)).toBe('Saved on this phone, not sent yet (2)');
    expect(waitingLine(1, true)).toBe('Sending 1 saved change…');
    expect(deviceLine('install-needed', false)).toMatch(/Home Screen/);
    expect(deviceLine('ready', true)).toBe('Push is on for this device.');
  });

  it('the bell takes the newest count any read of this gym brought back', () => {
    const qc = new QueryClient();
    expect(latestUnread(qc, 'sst')).toBe(0);
    qc.setQueryData(['setter', 'due', 'sst'], { unread: 2 }, { updatedAt: 1000 });
    qc.setQueryData(['setter', 'day', 'sst', '2026-12-07'], { unread: 3 }, { updatedAt: 2000 });
    qc.setQueryData(['setter', 'due', 'mem'], { unread: 9 }, { updatedAt: 3000 }); // another gym
    expect(latestUnread(qc, 'sst')).toBe(3);
    qc.setQueryData(LIVE_KEYS.unread('sst'), 0, { updatedAt: 4000 }); // marked all read
    expect(latestUnread(qc, 'sst')).toBe(0);
  });

  it('the board filter keeps a setter’s climbs, the pool, a colour, and what isn’t done', () => {
    const c = (claimedBy: string | null, colorId: string, status = 1) => ({ claimedBy, colorId, status });
    const f = (x: Partial<typeof NO_FILTER>) => ({ ...NO_FILTER, ...x });
    expect(keeps(NO_FILTER, c('a', 'red'))).toBe(true);
    expect(keeps(f({ setter: 'a' }), c('a', 'red'))).toBe(true);
    expect(keeps(f({ setter: 'a' }), c('b', 'red'))).toBe(false);
    expect(keeps(f({ setter: 'open' }), c(null, 'red'))).toBe(true);
    expect(keeps(f({ setter: 'a', color: 'green' }), c('a', 'red'))).toBe(false);
    expect(keeps(f({ unfinished: true }), c('a', 'red', 4))).toBe(true);
    expect(keeps(f({ unfinished: true }), c('a', 'red', 5))).toBe(false);
    expect(keeps(f({ unfinished: true, setter: 'a' }), c('b', 'red', 1))).toBe(false);
  });
});

describe('setter push in the iOS app', () => {
  it('turning off sends the token it was turned on with, and no listener is left behind', async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    answer = async () => ({ off: [], devices: 1, webKey: null });
    await turnOnNative();
    expect(calls.at(-1)).toEqual({ method: 'POST', path: '/push/native', body: { token: 'abc123' } });
    await Promise.resolve();
    expect(listening.size).toBe(0);
    answer = async () => ({ off: [], devices: 0, webKey: null });
    await turnOffNative();
    expect(calls.at(-1)).toEqual({ method: 'POST', path: '/push/unsubscribe', body: { token: 'abc123' } });
    vi.unstubAllGlobals();
    answer = async () => ({});
  });

  it('with no token kept and iOS refusing to register, turning off still asks the server to drop this account’s phones', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    apnsFails = true;
    answer = async () => ({ off: [], devices: 0, webKey: null });
    await expect(turnOffNative()).resolves.toEqual({ off: [], devices: 0, webKey: null });
    expect(calls.at(-1)).toEqual({ method: 'POST', path: '/push/unsubscribe', body: { allNative: true } });
    apnsFails = false;
    vi.unstubAllGlobals();
    answer = async () => ({});
  });
});
