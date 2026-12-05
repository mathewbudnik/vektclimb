import 'fake-indexeddb/auto';
import type { ClimbTag } from '@vekt/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTagQueue } from './tagQueue';

let n = 0;
const fresh = () => createTagQueue(`vekt-tags-test-${++n}`);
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
    await q.put('c1', tag());
    await q.put('c2', tag({ hold: 'holds-crimp' }));
    await q.flush();
    expect(fetch).toHaveBeenCalledTimes(2);
    const [url, init] = fetch.mock.calls.find(([u]) => u === '/api/climbs/c2/tag')!;
    expect(url).toBe('/api/climbs/c2/tag');
    expect(init.method).toBe('PUT');
    expect(init.credentials).toBe('same-origin');
    expect(JSON.parse(init.body as string)).toEqual(tag({ hold: 'holds-crimp' }));
    await q.flush();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('pending lists what is saved here and not yet accepted, and forgets it once sent', async () => {
    const q = fresh();
    stub(async () => {
      throw new TypeError('offline');
    });
    await q.put('c1', tag({ hold: 'holds-crimp' }));
    await q.flush();
    expect(await q.pending()).toEqual({ c1: tag({ hold: 'holds-crimp' }) });
    stub(async () => answer(200));
    await q.flush();
    expect(await q.pending()).toEqual({});
  });

  it('the latest put for a climb wins', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200));
    await q.put('c1', tag());
    await q.put('c1', tag({ terrain: 'terrain-roof' }));
    await q.flush();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0]![1].body as string).terrain).toBe('terrain-roof');
  });

  it('keeps the tag on a 403 no_send, then sends it next flush', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(403, { error: 'no_send' }));
    await q.put('c1', tag());
    await q.flush();
    await q.flush();
    expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockImplementation(async () => answer(200));
    await q.flush();
    await q.flush();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps the tag on a network error', async () => {
    const q = fresh();
    const fetch = stub(async () => {
      throw new TypeError('Failed to fetch');
    });
    await q.put('c1', tag());
    await q.flush();
    fetch.mockImplementation(async () => answer(200));
    await q.flush();
    await q.flush();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('keeps the tag on a 5xx', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(500));
    await q.put('c1', tag());
    await q.flush();
    await q.flush();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    [400, { error: 'bad' }],
    [403, { error: 'suspended' }],
    [404, {}],
  ])('drops the tag on a %i', async (status, body) => {
    const q = fresh();
    const fetch = stub(async () => answer(status, body));
    await q.put('c1', tag());
    await q.flush();
    await q.flush();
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
    await q.put('c1', tag());
    const a = q.flush();
    const b = q.flush();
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
    await q.put('c1', tag());
    const first = q.flush();
    await new Promise((r) => setTimeout(r, 20));
    await q.put('c1', tag({ terrain: 'terrain-roof' }));
    const second = q.flush();
    const third = q.flush();
    release();
    await Promise.all([first, second, third]);
    expect(fetch.mock.calls.map(([, i]) => JSON.parse(i.body as string).terrain)).toEqual(['terrain-slab', 'terrain-roof']);
    await q.flush();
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
    await q.put('c1', tag());
    const flushing = q.flush();
    await new Promise((r) => setTimeout(r, 20));
    await q.put('c1', tag({ terrain: 'terrain-roof' }));
    release();
    await flushing;
    fetch.mockImplementation(async () => answer(200));
    await q.flush();
    const bodies = fetch.mock.calls.map(([, i]) => JSON.parse(i.body as string).terrain);
    expect(bodies).toContain('terrain-roof');
  });
});
