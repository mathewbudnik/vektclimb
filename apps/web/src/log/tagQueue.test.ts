import 'fake-indexeddb/auto';
import type { ClimbTag } from '@vekt/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTagQueue } from './tagQueue';

let n = 0;
const fresh = () => createTagQueue(`vekt-tags-test-${++n}`);
const A = 'u-a';
const B = 'u-b';
const tag = (over: Partial<ClimbTag> = {}): ClimbTag => ({ terrain: 'terrain-slab', hold: null, movement: null, ...over });
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

const stub = (f: (url: string, init: RequestInit) => Promise<Response>) => {
  const fn = vi.fn(f);
  vi.stubGlobal('fetch', fn);
  return fn;
};

afterEach(() => vi.unstubAllGlobals());

describe('tag queue', () => {
  it('flush PUTs each pending tag and clears it', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200, { ok: true }));
    await q.put(A, 'c1', tag());
    await q.put(A, 'c2', tag({ hold: 'holds-crimp' }));
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
    const [url, init] = fetch.mock.calls.find(([u]) => u === '/api/climbs/c2/tag')!;
    expect(url).toBe('/api/climbs/c2/tag');
    expect(init.method).toBe('PUT');
    expect(init.credentials).toBe('same-origin');
    expect(JSON.parse(init.body as string)).toEqual(tag({ hold: 'holds-crimp' }));
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('pending lists what is saved here and not yet accepted, and forgets it once sent', async () => {
    const q = fresh();
    stub(async () => {
      throw new TypeError('offline');
    });
    await q.put(A, 'c1', tag({ hold: 'holds-crimp' }));
    await q.flush(A);
    expect(await q.pending(A)).toEqual({ c1: tag({ hold: 'holds-crimp' }) });
    stub(async () => answer(200));
    await q.flush(A);
    expect(await q.pending(A)).toEqual({});
  });

  it('the latest put for a climb wins', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200));
    await q.put(A, 'c1', tag());
    await q.put(A, 'c1', tag({ terrain: 'terrain-roof' }));
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0]![1].body as string).terrain).toBe('terrain-roof');
  });

  it('keeps the tag on a 403 no_send, then sends it next flush', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(403, { error: 'no_send' }));
    await q.put(A, 'c1', tag());
    await q.flush(A);
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockImplementation(async () => answer(200));
    await q.flush(A);
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps the tag on a network error', async () => {
    const q = fresh();
    const fetch = stub(async () => {
      throw new TypeError('Failed to fetch');
    });
    await q.put(A, 'c1', tag());
    await q.flush(A);
    fetch.mockImplementation(async () => answer(200));
    await q.flush(A);
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('keeps the tag on a 5xx', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(500));
    await q.put(A, 'c1', tag());
    await q.flush(A);
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    [400, { error: 'bad' }],
    [403, { error: 'suspended' }],
    [404, {}],
  ])('drops the tag on a %i', async (status, body) => {
    const q = fresh();
    const fetch = stub(async () => answer(status, body));
    await q.put(A, 'c1', tag());
    await q.flush(A);
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('concurrent flushes do not double-send', async () => {
    const q = fresh();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetch = stub(async () => {
      await gate;
      return answer(200);
    });
    await q.put(A, 'c1', tag());
    const a = q.flush(A);
    const b = q.flush(A);
    release();
    await Promise.all([a, b]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('a flush asked for mid-run runs again after it, sending the newer tag', async () => {
    const q = fresh();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetch = stub(async () => {
      await gate;
      return answer(200);
    });
    await q.put(A, 'c1', tag());
    const first = q.flush(A);
    await new Promise((r) => setTimeout(r, 20));
    await q.put(A, 'c1', tag({ terrain: 'terrain-roof' }));
    const second = q.flush(A);
    const third = q.flush(A);
    release();
    await Promise.all([first, second, third]);
    expect(fetch.mock.calls.map(([, i]) => JSON.parse(i.body as string).terrain)).toEqual(['terrain-slab', 'terrain-roof']);
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('a put made during a flush is sent, not lost', async () => {
    const q = fresh();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetch = stub(async () => {
      await gate;
      return answer(200);
    });
    await q.put(A, 'c1', tag());
    const flushing = q.flush(A);
    await new Promise((r) => setTimeout(r, 20));
    await q.put(A, 'c1', tag({ terrain: 'terrain-roof' }));
    release();
    await flushing;
    fetch.mockImplementation(async () => answer(200));
    await q.flush(A);
    const bodies = fetch.mock.calls.map(([, i]) => JSON.parse(i.body as string).terrain);
    expect(bodies).toContain('terrain-roof');
  });

  it('keeps the tag on a 401, then sends it next flush', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(401, { error: 'signin' }));
    await q.put(A, 'c1', tag());
    await q.flush(A);
    expect(await q.pending(A)).toEqual({ c1: tag() });
    fetch.mockImplementation(async () => answer(200));
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await q.pending(A)).toEqual({});
  });

  it("another player's pending tag is neither sent nor returned, and is kept for them", async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200));
    await q.put(A, 'c1', tag({ hold: 'holds-crimp' }));
    await q.put(B, 'c2', tag({ hold: 'holds-jug' }));
    expect(await q.pending(B)).toEqual({ c2: tag({ hold: 'holds-jug' }) });
    await q.flush(B);
    expect(fetch.mock.calls.map(([u]) => u)).toEqual(['/api/climbs/c2/tag']);
    expect(await q.pending(B)).toEqual({});
    expect(await q.pending(A)).toEqual({ c1: tag({ hold: 'holds-crimp' }) });
    await q.flush(A);
    expect(fetch.mock.calls.map(([u]) => u)).toEqual(['/api/climbs/c2/tag', '/api/climbs/c1/tag']);
  });

  it('two players tagging the same climb keep a row each', async () => {
    const q = fresh();
    stub(async () => answer(200));
    await q.put(A, 'c1', tag({ hold: 'holds-crimp' }));
    await q.put(B, 'c1', tag({ hold: 'holds-jug' }));
    expect(await q.pending(A)).toEqual({ c1: tag({ hold: 'holds-crimp' }) });
    expect(await q.pending(B)).toEqual({ c1: tag({ hold: 'holds-jug' }) });
  });

  it('discardOthers deletes every other player\'s tags', async () => {
    const q = fresh();
    await q.put(A, 'c1', tag());
    await q.put(B, 'c2', tag());
    await q.discardOthers(B);
    expect(await q.pending(A)).toEqual({});
    expect(await q.pending(B)).toEqual({ c2: tag() });
  });

  it('a flush asked for mid-run by another player runs for that player', async () => {
    const q = fresh();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetch = stub(async () => {
      await gate;
      return answer(200);
    });
    await q.put(A, 'c1', tag());
    await q.put(B, 'c2', tag());
    const first = q.flush(A);
    await new Promise((r) => setTimeout(r, 20));
    const second = q.flush(B);
    release();
    await Promise.all([first, second]);
    expect(fetch.mock.calls.map(([u]) => u)).toEqual(['/api/climbs/c1/tag', '/api/climbs/c2/tag']);
  });

  it('rows saved before players were recorded are dropped', async () => {
    const { openDB } = await import('idb');
    const name = `vekt-tags-test-${++n}`;
    const v1 = await openDB(name, 1, { upgrade: (d) => void d.createObjectStore('tags', { keyPath: 'climbId' }) });
    await v1.put('tags', { climbId: 'c1', tag: tag() });
    v1.close();
    const q = createTagQueue(name);
    const fetch = stub(async () => answer(200));
    await q.flush(A);
    expect(fetch).not.toHaveBeenCalled();
    expect(await q.pending(A)).toEqual({});
  });
});
