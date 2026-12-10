import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RATE_MAX_AGE_MS, createRateQueue } from './rateQueue';

let n = 0;
const fresh = (opts = {}) => createRateQueue(`vekt-ratings-test-${++n}`, opts);
const A = 'u-a';
const B = 'u-b';
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const stub = (f: (url: string, init: RequestInit) => Promise<Response>) => {
  const fn = vi.fn(f);
  vi.stubGlobal('fetch', fn);
  return fn;
};
const rating = { stars: 4 as const, gradeVote: 1 as const };

afterEach(() => vi.unstubAllGlobals());

describe('rate queue', () => {
  it('flush PUTs the rating to the climb and drops it on success', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200, {}));
    await q.put(A, 'climb/1', rating);
    await q.flush(A);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('/api/climbs/climb%2F1/rating');
    expect(init.method).toBe('PUT');
    expect(init.credentials).toBe('same-origin');
    expect(JSON.parse(init.body as string)).toEqual({ stars: 4, gradeVote: 1 });
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await q.pending(A)).toEqual({});
  });

  it('keeps a 403 no_send while the send is still queued here, drops it once it is not', async () => {
    let queued = true;
    const asked: string[] = [];
    const q = fresh({ isQueued: async (climbId: string) => (asked.push(climbId), queued) });
    stub(async () => answer(403, { error: 'no_send' }));
    await q.put(A, 'c1', rating);
    await q.flush(A);
    expect(await q.pending(A)).toEqual({ c1: rating });
    expect(asked).toEqual(['c1']);
    queued = false;
    await q.flush(A);
    expect(await q.pending(A)).toEqual({});
  });

  it('keeps the rating on a network error, a 5xx and a 429', async () => {
    const q = fresh();
    const fetch = stub(async () => {
      throw new TypeError('offline');
    });
    await q.put(A, 'c1', rating);
    await q.flush(A);
    fetch.mockImplementation(async () => answer(503));
    await q.flush(A);
    fetch.mockImplementation(async () => answer(429, { error: 'rate_limited' }));
    await q.flush(A);
    expect(await q.pending(A)).toEqual({ c1: rating });
  });

  it.each([
    [400, { error: 'invalid' }],
    [404, { error: 'climb_not_found' }],
    [403, { error: 'suspended' }],
  ])('drops the rating on a %i', async (status, body) => {
    const q = fresh();
    stub(async () => answer(status, body));
    await q.put(A, 'c1', rating);
    await q.flush(A);
    expect(await q.pending(A)).toEqual({});
  });

  it('on 409 grade_hidden retries with the stars only, then clears', async () => {
    const q = fresh();
    const fetch = stub(async (_u, init) => (JSON.parse(init.body as string).gradeVote === null ? answer(200) : answer(409, { error: 'grade_hidden' })));
    await q.put(A, 'c1', rating);
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1]![1].body as string)).toEqual({ stars: 4 });
    expect(await q.pending(A)).toEqual({});
  });

  it('on 409 grade_hidden with no stars, clears without a retry', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(409, { error: 'grade_hidden' }));
    await q.put(A, 'c1', { gradeVote: 0 });
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await q.pending(A)).toEqual({});
  });

  it("another player's ratings are held, and discardOthers removes them", async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200));
    await q.put(A, 'c1', rating);
    await q.put(B, 'c2', rating);
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await q.pending(B)).toEqual({ c2: rating });
    await q.discardOthers(A);
    expect(await q.pending(B)).toEqual({});
  });

  it('merges queued partials per climb, later winning per part, and flushes the merged partial', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200));
    await q.put(A, 'c1', { stars: 1 });
    await q.put(A, 'c1', { gradeVote: -1 });
    expect(await q.pending(A)).toEqual({ c1: { stars: 1, gradeVote: -1 } });
    await q.put(A, 'c1', { stars: 5 });
    await q.put(A, 'c2', { gradeVote: null });
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[0]![1].body as string)).toEqual({ stars: 5, gradeVote: -1 });
    expect(JSON.parse(fetch.mock.calls[1]![1].body as string)).toEqual({ gradeVote: null }); // an untouched part is never sent
  });

  it('a put made while an older one is in flight survives that flush', async () => {
    const q = fresh();
    let release: () => void = () => {};
    const fetch = stub(() => new Promise<Response>((resolve) => (release = () => resolve(answer(200)))));
    await q.put(A, 'c1', { stars: 1 });
    const flushing = q.flush(A);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await q.put(A, 'c1', { stars: 5 });
    release();
    await flushing;
    expect(await q.pending(A)).toEqual({ c1: { stars: 5 } });
  });

  it('drops a rating older than 14 days without sending it, and keeps one just under', async () => {
    let t = 1_000_000;
    const q = fresh({ now: () => t });
    const fetch = stub(async () => answer(403, { error: 'no_send' }));
    await q.put(A, 'c1', rating);
    t += RATE_MAX_AGE_MS;
    await q.flush(A);
    expect(await q.pending(A)).toEqual({ c1: rating });
    fetch.mockClear();
    t += 1;
    await q.flush(A);
    expect(fetch).not.toHaveBeenCalled();
    expect(await q.pending(A)).toEqual({});
  });
});
