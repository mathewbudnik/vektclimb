import 'fake-indexeddb/auto';
import type { LogRequest, LogResponse, LogSend } from '@vekt/shared';
import { describe, expect, it, vi } from 'vitest';
import { backoffMs, createQueue } from './queue';

let n = 0;
const fresh = () => createQueue(`vekt-log-test-${++n}`);

const send = (over: Partial<LogSend> = {}): LogSend => ({
  clientId: crypto.randomUUID(),
  climbId: 'c1',
  isFlash: false,
  isRepeat: false,
  tappedAt: Date.now(),
  geo: null,
  ...over,
});

const ok = (req: LogRequest): LogResponse => ({
  accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at', countsForTerritory: true })),
  rejected: [],
  tier: { tier: 'BASE', provisional: true },
});

describe('log queue (IndexedDB)', () => {
  it('enqueue twice → 2 pending, oldest first', async () => {
    const q = fresh();
    const a = send({ tappedAt: 2 });
    const b = send({ tappedAt: 1 });
    await q.enqueue(a);
    await q.enqueue(b);
    expect((await q.pending()).map((s) => s.clientId)).toEqual([a.clientId, b.clientId]);
  });

  it('flush success → 0 pending, and posts the queued sends for the gym', async () => {
    const q = fresh();
    const sends = [send(), send({ isFlash: true })];
    for (const s of sends) await q.enqueue(s);
    const post = vi.fn(async (req: LogRequest) => ok(req));
    const res = await q.flush(post);
    expect(post).toHaveBeenCalledWith({ gym: 'sst', sends });
    expect(res?.accepted).toHaveLength(2);
    expect(await q.pending()).toEqual([]);
  });

  it('flush network error → still 2 pending, and the error reaches the caller', async () => {
    const q = fresh();
    await q.enqueue(send());
    await q.enqueue(send());
    await expect(q.flush(async () => Promise.reject(new TypeError('Failed to fetch')))).rejects.toThrow('Failed to fetch');
    expect(await q.pending()).toHaveLength(2);
  });

  it('flush with nothing queued posts nothing and returns null', async () => {
    const q = fresh();
    const post = vi.fn(async (req: LogRequest) => ok(req));
    expect(await q.flush(post)).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('keeps rate_limited sends queued and drops every other answer', async () => {
    const q = fresh();
    const [a, b, c] = [send(), send(), send()];
    for (const s of [a, b, c]) await q.enqueue(s);
    await q.flush(async () => ({
      accepted: [{ clientId: a.clientId, ascentId: 'x', points: 0, kind: 'at', countsForTerritory: false, reason: 'unverified' }],
      rejected: [
        { clientId: b.clientId, reason: 'rate_limited' },
        { clientId: c.clientId, reason: 'unknown_climb' },
      ],
      tier: { tier: 'BASE', provisional: true },
    }));
    expect((await q.pending()).map((s) => s.clientId)).toEqual([b.clientId]);
  });

  it('posts at most 40 per request, oldest first', async () => {
    const q = fresh();
    for (let i = 0; i < 45; i++) await q.enqueue(send({ tappedAt: i }));
    const post = vi.fn(async (req: LogRequest) => ok(req));
    await q.flush(post);
    expect(post.mock.calls[0]![0].sends.map((s) => s.tappedAt)).toEqual(Array.from({ length: 40 }, (_, i) => i));
    expect(await q.pending()).toHaveLength(5);
  });

  it('serializes flushes: two at once never post the same send twice', async () => {
    const q = fresh();
    await q.enqueue(send());
    const post = vi.fn(async (req: LogRequest) => ok(req));
    await Promise.all([q.flush(post), q.flush(post)]);
    expect(post).toHaveBeenCalledTimes(1);
  });
});

describe('backoffMs', () => {
  it('doubles from 1 s and caps at 60 s', () => {
    expect([0, 1, 2, 5, 6, 7, 20].map(backoffMs)).toEqual([1000, 2000, 4000, 32_000, 60_000, 60_000, 60_000]);
  });
});
