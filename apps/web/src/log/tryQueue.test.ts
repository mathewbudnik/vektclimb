import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTryQueue, withPending, type QueuedTry } from './tryQueue';

let n = 0;
const fresh = () => createTryQueue(`vekt-tries-test-${++n}`);
const A = 'u-a';
const B = 'u-b';
const T = 1_765_000_000_000;
const row = (over: Partial<QueuedTry> = {}): QueuedTry => ({ userId: A, gym: 'sst', climbId: 'c1', delta: 1, at: T, ...over });
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const offline = async (): Promise<Response> => {
  throw new TypeError('Failed to fetch');
};

const stub = (f: (url: string, init: RequestInit) => Promise<Response>) => {
  const fn = vi.fn(f);
  vi.stubGlobal('fetch', fn);
  return fn;
};
const bodies = (fetch: ReturnType<typeof stub>) => fetch.mock.calls.map(([u, i]) => [u, JSON.parse(i.body as string)]);

afterEach(() => vi.unstubAllGlobals());

describe('try queue', () => {
  it('flush POSTs each try, oldest first, with its tap time, and clears it', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200, { tries: 1 }));
    await q.add(row({ climbId: 'c1', at: T }));
    await q.add(row({ climbId: 'c2', at: T + 1000 }));
    await q.add(row({ climbId: 'c1', delta: -1, at: T + 2000 }));
    expect(await q.flush(A)).toEqual({ answered: 3, left: 0, blocked: false, sent: [] });
    expect(bodies(fetch)).toEqual([
      ['/api/climbs/c1/tries', { delta: 1, at: T }],
      ['/api/climbs/c2/tries', { delta: 1, at: T + 1000 }],
      ['/api/climbs/c1/tries', { delta: -1, at: T + 2000 }],
    ]);
    const init = fetch.mock.calls[0]![1];
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps every try on a network error, in order, and sends them once back online', async () => {
    const q = fresh();
    const fetch = stub(offline);
    await q.add(row({ climbId: 'c1' }));
    await q.add(row({ climbId: 'c2' }));
    expect(await q.flush(A)).toEqual({ answered: 0, left: 2, blocked: false, sent: [] });
    expect(fetch).toHaveBeenCalledTimes(1); // stops at the first failure, so order holds
    fetch.mockImplementation(async () => answer(200, { tries: 1 }));
    expect(await q.flush(A)).toEqual({ answered: 2, left: 0, blocked: false, sent: [] });
    expect(fetch.mock.calls.slice(1).map(([u]) => u)).toEqual(['/api/climbs/c1/tries', '/api/climbs/c2/tries']);
  });

  // A POST whose answer was lost is replayed; its id lets the server count it once (api-contract-4).
  it('sends a try with its own client id, the same one on every retry; a row saved before ids had none', async () => {
    const q = fresh();
    const fetch = stub(offline);
    await q.add(row({ climbId: 'c1', clientId: 'tap-1' }));
    await q.add(row({ climbId: 'c2' }));
    await q.flush(A);
    fetch.mockImplementation(async () => answer(200, { tries: 1 }));
    await q.flush(A);
    expect(bodies(fetch)).toEqual([
      ['/api/climbs/c1/tries', { delta: 1, at: T, clientId: 'tap-1' }],
      ['/api/climbs/c1/tries', { delta: 1, at: T, clientId: 'tap-1' }],
      ['/api/climbs/c2/tries', { delta: 1, at: T }],
    ]);
  });

  it('keeps the try on a 5xx', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(503));
    await q.add(row());
    expect(await q.flush(A)).toEqual({ answered: 0, left: 1, blocked: false, sent: [] });
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([401, 403])('holds the try on a %i and says the session is blocked', async (status) => {
    const q = fresh();
    stub(async () => answer(status, { error: 'x' }));
    await q.add(row());
    expect(await q.flush(A)).toEqual({ answered: 0, left: 1, blocked: true, sent: [] });
    expect(await q.pending(A, 'sst')).toEqual({ c1: 1 });
  });

  it.each([
    [400, { error: 'invalid' }],
    [404, { error: 'climb_not_found' }],
    [409, { error: 'sent' }],
  ])('drops the try on a %i and goes on to the next', async (status, body) => {
    const q = fresh();
    const fetch = stub(async (u) => (u === '/api/climbs/c1/tries' ? answer(status, body) : answer(200, { tries: 1 })));
    await q.add(row({ climbId: 'c1' }));
    await q.add(row({ climbId: 'c2' }));
    expect(await q.flush(A)).toEqual({ answered: 2, left: 0, blocked: false, sent: status === 409 ? ['c1'] : [] });
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('pending sums the net tries per climb for one player at one gym', async () => {
    const q = fresh();
    stub(offline);
    await q.add(row({ climbId: 'c1' }));
    await q.add(row({ climbId: 'c1' }));
    await q.add(row({ climbId: 'c1', delta: -1 }));
    await q.add(row({ climbId: 'c2' }));
    await q.add(row({ climbId: 'k1', gym: 'katy' }));
    await q.add(row({ climbId: 'c3', userId: B }));
    expect(await q.pending(A, 'sst')).toEqual({ c1: 1, c2: 1 });
    expect(await q.pending(A, 'katy')).toEqual({ k1: 1 });
    expect(await q.pending(B, 'sst')).toEqual({ c3: 1 });
  });

  it("another player's tries are neither sent nor discarded by their flush, and discardOthers drops them", async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200, { tries: 1 }));
    await q.add(row({ climbId: 'c1', userId: A }));
    await q.add(row({ climbId: 'c2', userId: B }));
    await q.flush(B);
    expect(fetch.mock.calls.map(([u]) => u)).toEqual(['/api/climbs/c2/tries']);
    expect(await q.pending(A, 'sst')).toEqual({ c1: 1 });
    await q.add(row({ climbId: 'c4', userId: B }));
    await q.discardOthers(B);
    expect(await q.pending(A, 'sst')).toEqual({});
    expect(await q.pending(B, 'sst')).toEqual({ c4: 1 });
  });

  it('concurrent flushes post each try once', async () => {
    const q = fresh();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetch = stub(async () => {
      await gate;
      return answer(200, { tries: 1 });
    });
    await q.add(row({ climbId: 'c1' }));
    await q.add(row({ climbId: 'c2' }));
    const a = q.flush(A);
    const b = q.flush(A);
    release();
    await Promise.all([a, b]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('a try added during a flush is sent by the next one', async () => {
    const q = fresh();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetch = stub(async () => {
      await gate;
      return answer(200, { tries: 1 });
    });
    await q.add(row({ climbId: 'c1' }));
    const first = q.flush(A);
    await new Promise((r) => setTimeout(r, 20));
    await q.add(row({ climbId: 'c2' }));
    const second = q.flush(A);
    release();
    await Promise.all([first, second]);
    expect(fetch.mock.calls.map(([u]) => u)).toEqual(['/api/climbs/c1/tries', '/api/climbs/c2/tries']);
    expect(await q.pending(A, 'sst')).toEqual({});
  });

  it('without IndexedDB, flush and pending answer empty instead of throwing', async () => {
    const q = createTryQueue('vekt-tries-broken');
    const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new Error('no idb');
    });
    try {
      await expect(q.add(row())).rejects.toThrow();
      expect(await q.flush(A)).toEqual({ answered: 0, left: 0, blocked: false, sent: [] });
      expect(await q.pending(A, 'sst')).toEqual({});
    } finally {
      open.mockRestore();
    }
  });
});

describe('withPending', () => {
  it('adds pending tries to the server counts, never below zero, and keeps the project flag', () => {
    const server = { climbs: { c1: { tries: 2, project: true }, c2: { tries: 1, project: false } } };
    expect(withPending(server, { c1: 1, c2: -3, c3: 2 })).toEqual({
      climbs: { c1: { tries: 3, project: true }, c2: { tries: 0, project: false }, c3: { tries: 2, project: false } },
    });
  });

  it('nothing pending gives the server answer back', () => {
    const server = { climbs: { c1: { tries: 2, project: false } } };
    expect(withPending(server, {})).toBe(server);
  });
});

describe('try queue on a stalled connection', () => {
  it('gives up on a POST that never answers and keeps the try', async () => {
    const stall = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(stall.signal);
    stub((_u, init) => new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal!.reason))));
    const q = fresh();
    await q.add(row());
    const flushed = q.flush(A);
    await vi.waitFor(() => expect(timeout).toHaveBeenCalledWith(15_000));
    stall.abort(new DOMException('timed out', 'TimeoutError'));
    expect(await flushed).toEqual({ answered: 0, left: 1, blocked: false, sent: [] });
    timeout.mockRestore();
  });
});
