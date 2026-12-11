import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNoteQueue } from './noteQueue';

let n = 0;
const fresh = () => createNoteQueue(`vekt-notes-test-${++n}`);
const A = 'u-a';
const B = 'u-b';
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const stub = (f: (url: string, init: RequestInit) => Promise<Response>) => {
  const fn = vi.fn(f);
  vi.stubGlobal('fetch', fn);
  return fn;
};

afterEach(() => vi.unstubAllGlobals());

describe('note queue', () => {
  it('flush PUTs the note to its send and drops it on success', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200, { ok: true }));
    await q.put(A, 'send/1', 'felt hard');
    await q.flush(A);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('/api/me/sends/send%2F1/note');
    expect(init.method).toBe('PUT');
    expect(init.credentials).toBe('same-origin');
    expect(JSON.parse(init.body as string)).toEqual({ note: 'felt hard' });
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await q.pending(A)).toEqual({});
  });

  it('keeps the note on a 404 no_send (the send is not on the server yet) and sends it next flush', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(404, { error: 'no_send' }));
    await q.put(A, 'c1', 'later');
    await q.flush(A);
    expect(await q.pending(A)).toEqual({ c1: 'later' });
    fetch.mockImplementation(async () => answer(200));
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await q.pending(A)).toEqual({});
  });

  it('keeps the note on a network error and on a 5xx', async () => {
    const q = fresh();
    const fetch = stub(async () => {
      throw new TypeError('offline');
    });
    await q.put(A, 'c1', 'x');
    await q.flush(A);
    fetch.mockImplementation(async () => answer(503));
    await q.flush(A);
    expect(await q.pending(A)).toEqual({ c1: 'x' });
  });

  it.each([
    [400, { error: 'bad' }],
    [403, { error: 'suspended' }],
    [404, {}],
  ])('drops the note on a %i', async (status, body) => {
    const q = fresh();
    stub(async () => answer(status, body));
    await q.put(A, 'c1', 'x');
    await q.flush(A);
    expect(await q.pending(A)).toEqual({});
  });

  it("another player's notes are held, and discardOthers removes them", async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200));
    await q.put(A, 'c1', 'mine');
    await q.put(B, 'c2', 'theirs');
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await q.pending(B)).toEqual({ c2: 'theirs' });
    await q.discardOthers(A);
    expect(await q.pending(B)).toEqual({});
  });

  it('a newer put for the same send replaces the older one', async () => {
    const q = fresh();
    const fetch = stub(async () => answer(200));
    await q.put(A, 'c1', 'one');
    await q.put(A, 'c1', 'two');
    await q.flush(A);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0]![1].body as string)).toEqual({ note: 'two' });
  });

  it('drops a note older than 14 days without sending it', async () => {
    let t = 1_000_000;
    const q = createNoteQueue(`vekt-notes-test-${++n}`, { now: () => t });
    const fetch = stub(async () => answer(200));
    await q.put(A, 'c1', 'old');
    t += 14 * 86_400_000 + 1;
    await q.flush(A);
    expect(fetch).not.toHaveBeenCalled();
    expect(await q.pending(A)).toEqual({});
  });

  it('keeps a note just under 14 days old', async () => {
    let t = 1_000_000;
    const q = createNoteQueue(`vekt-notes-test-${++n}`, { now: () => t });
    stub(async () => answer(404, { error: 'no_send' }));
    await q.put(A, 'c1', 'fresh');
    t += 14 * 86_400_000;
    await q.flush(A);
    expect(await q.pending(A)).toEqual({ c1: 'fresh' });
  });

  it('on 404 no_send, drops the note when its send is no longer queued here, keeps it while it is', async () => {
    let queued = true;
    const q = createNoteQueue(`vekt-notes-test-${++n}`, { isQueued: async () => queued });
    stub(async () => answer(404, { error: 'no_send' }));
    await q.put(A, 'c1', 'x');
    await q.flush(A);
    expect(await q.pending(A)).toEqual({ c1: 'x' });
    queued = false;
    await q.flush(A);
    expect(await q.pending(A)).toEqual({});
  });
});
