import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueue, type QueuedSend } from './queue';
import { postLog } from './useLogQueue';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('postLog', () => {
  it('gives up on a stalled connection instead of holding the queue', async () => {
    const stall = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(stall.signal);
    // A connection that is accepted and then never answers: only an abort ends it.
    vi.stubGlobal(
      'fetch',
      vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal!.reason)))),
    );
    const sent = postLog({ gym: 'sst', sends: [] } as never);
    expect(timeout).toHaveBeenCalledWith(15_000);
    stall.abort(new DOMException('timed out', 'TimeoutError'));
    await expect(sent).rejects.toThrow('timed out');
  });
});

// An installed app older than the server must not lose or replay sends over a value it doesn't know (D28).
describe('postLog with an answer this build cannot fully read', () => {
  let n = 0;
  const ME = 'u1';
  const queued = (clientId: string): QueuedSend => ({ clientId, climbId: `c-${clientId}`, isFlash: false, isRepeat: false, tappedAt: Date.now(), geo: null, gym: 'sst', userId: ME, geoPending: false, queuedAt: Date.now() });
  const withSends = async (...ids: string[]) => {
    const q = createQueue(`vekt-postlog-test-${++n}`);
    for (const id of ids) await q.enqueue(queued(id));
    return q;
  };
  const answer = (res: () => Response) => vi.stubGlobal('fetch', vi.fn(async () => res()));
  const left = async (q: Awaited<ReturnType<typeof withSends>>) => (await q.pending()).map((s) => s.clientId).sort();
  const tier = { tier: 'BASE', provisional: true };
  const accepted = (clientId: string, over: Record<string, unknown> = {}) => ({ clientId, ascentId: `a-${clientId}`, points: 10, kind: 'at', countsForTerritory: true, xp: 10, ...over });

  it('takes a send with an unknown kind or reason off the queue, with no XP to show', async () => {
    const q = await withSends('k1', 'k2');
    answer(() => Response.json({ accepted: [accepted('k1', { kind: 'moonshot' }), accepted('k2', { reason: 'new_reason' })], rejected: [], tier }));
    const res = await q.flush(postLog, ME);
    expect(res?.accepted.map((a) => a.clientId)).toEqual(['k1', 'k2']);
    expect(res?.accepted.every((a) => a.xp === undefined)).toBe(true);
    expect(await left(q)).toEqual([]);
  });

  it('keeps a refusal for an unknown reason, and rate_limited, queued; drops the known ones as before', async () => {
    const q = await withSends('k1', 'k2', 'k3', 'k4');
    answer(() =>
      Response.json({
        accepted: [accepted('k1', { kind: 'moonshot' })],
        rejected: [
          { clientId: 'k2', reason: 'new_refusal' },
          { clientId: 'k3', reason: 'rate_limited' },
          { clientId: 'k4', reason: 'unknown_climb' },
        ],
        tier,
      }),
    );
    await q.flush(postLog, ME);
    expect(await left(q)).toEqual(['k2', 'k3']);
  });

  it('keeps the sends queued when a 200 is not the API answering (a Wi-Fi login page)', async () => {
    const q = await withSends('k1');
    answer(() => new Response('<!doctype html><title>Sign in to Wi-Fi</title>', { status: 200, headers: { 'content-type': 'text/html' } }));
    await expect(q.flush(postLog, ME)).rejects.toThrow();
    expect(await left(q)).toEqual(['k1']);
  });

  it('keeps the sends queued when a 200 is JSON of another shape, or not sent as JSON', async () => {
    const q = await withSends('k1');
    answer(() => Response.json({ ok: true }));
    await expect(q.flush(postLog, ME)).rejects.toThrow();
    answer(() => new Response(JSON.stringify({ accepted: [accepted('k1', { kind: 'moonshot' })], rejected: [], tier }), { status: 200, headers: { 'content-type': 'text/plain' } }));
    await expect(q.flush(postLog, ME)).rejects.toThrow();
    expect(await left(q)).toEqual(['k1']);
  });
});
