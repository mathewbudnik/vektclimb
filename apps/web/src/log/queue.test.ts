import 'fake-indexeddb/auto';
import type { LogRequest, LogResponse, LogSend } from '@vekt/shared';
import { openDB } from 'idb';
import { describe, expect, it, vi } from 'vitest';
import { GEO_WAIT_MS, LogPostError, backoffMs, acceptedClimbs, createQueue, queuedClimbIds, submit, type LogQueue, type QueuedSend } from './queue';

let n = 0;
const fresh = () => createQueue(`vekt-log-test-${++n}`);
const ME = 'u1';

const send = (over: Partial<QueuedSend> = {}): QueuedSend => ({
  clientId: crypto.randomUUID(),
  climbId: 'c1',
  isFlash: false,
  isRepeat: false,
  tappedAt: Date.now(),
  geo: null,
  gym: 'sst',
  userId: ME,
  geoPending: false,
  queuedAt: Date.now(),
  ...over,
});

const ok = (req: LogRequest): LogResponse => ({
  accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at', countsForTerritory: true })),
  rejected: [],
  tier: { tier: 'BASE', provisional: true },
});

const wireOf = ({ gym: _gym, userId: _u, geoPending: _g, queuedAt: _q, ...s }: QueuedSend): LogSend => s;

describe('wire', () => {
  it('wire keeps tries and drops it when absent', async () => {
    const q = fresh();
    const post = vi.fn(async (req: LogRequest) => ok(req));
    await q.enqueue(send({ clientId: 'w1', tries: 4 }));
    await q.enqueue(send({ clientId: 'w2' }));
    await q.flush(post, ME);
    const sent = post.mock.calls[0]![0].sends;
    expect(sent[0]!.tries).toBe(4);
    expect('tries' in sent[1]!).toBe(false);
  });
});

describe('wire day', () => {
  it('copies day when set and omits it otherwise', async () => {
    const q = fresh();
    const post = vi.fn(async (req: LogRequest) => ok(req));
    await q.enqueue(send({ clientId: 'd1', day: '2026-12-02' }));
    await q.enqueue(send({ clientId: 'd2' }));
    await q.flush(post, ME);
    const sent = post.mock.calls[0]![0].sends;
    expect(sent[0]!.day).toBe('2026-12-02');
    expect('day' in sent[1]!).toBe(false);
  });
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

  it('flush success → 0 pending, and posts the wire sends (no queue fields) for the gym', async () => {
    const q = fresh();
    const sends = [send(), send({ isFlash: true })];
    for (const s of sends) await q.enqueue(s);
    const post = vi.fn(async (req: LogRequest) => ok(req));
    const res = await q.flush(post, ME);
    expect(post).toHaveBeenCalledWith({ gym: 'sst', sends: sends.map(wireOf) });
    expect(res?.accepted).toHaveLength(2);
    expect(await q.pending()).toEqual([]);
  });

  it('flush network error → still 2 pending, and the error reaches the caller', async () => {
    const q = fresh();
    await q.enqueue(send());
    await q.enqueue(send());
    await expect(q.flush(async () => Promise.reject(new TypeError('Failed to fetch')), ME)).rejects.toThrow('Failed to fetch');
    expect(await q.pending()).toHaveLength(2);
  });

  it('flush with nothing queued posts nothing and returns null', async () => {
    const q = fresh();
    const post = vi.fn(async (req: LogRequest) => ok(req));
    expect(await q.flush(post, ME)).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('keeps rate_limited sends queued and drops every other answer', async () => {
    const q = fresh();
    const [a, b, c] = [send(), send(), send()];
    for (const s of [a, b, c]) await q.enqueue(s);
    await q.flush(
      async () => ({
        accepted: [{ clientId: a.clientId, ascentId: 'x', points: 0, kind: 'at', countsForTerritory: false, reason: 'unverified' }],
        rejected: [
          { clientId: b.clientId, reason: 'rate_limited' },
          { clientId: c.clientId, reason: 'unknown_climb' },
        ],
        tier: { tier: 'BASE', provisional: true },
      }),
      ME,
    );
    expect((await q.pending()).map((s) => s.clientId)).toEqual([b.clientId]);
  });

  it('posts at most 40 per request, oldest first', async () => {
    const q = fresh();
    for (let i = 0; i < 45; i++) await q.enqueue(send({ tappedAt: i }));
    const post = vi.fn(async (req: LogRequest) => ok(req));
    await q.flush(post, ME);
    expect(post.mock.calls[0]![0].sends.map((s) => s.tappedAt)).toEqual(Array.from({ length: 40 }, (_, i) => i));
    expect(await q.pending()).toHaveLength(5);
  });

  it('serializes flushes: two at once never post the same send twice', async () => {
    const q = fresh();
    await q.enqueue(send());
    const post = vi.fn(async (req: LogRequest) => ok(req));
    await Promise.all([q.flush(post, ME), q.flush(post, ME)]);
    expect(post).toHaveBeenCalledTimes(1);
  });
});

describe('position pending', () => {
  it('flush skips a send whose position is still coming, then posts it with the patched geo', async () => {
    const q = fresh();
    const s = send({ geoPending: true });
    await q.enqueue(s);
    const post = vi.fn(async (req: LogRequest) => ok(req));
    expect(await q.flush(post, ME)).toBeNull();
    const geo = { lat: 1, lng: 2, accuracy: 10 };
    await q.setGeo([s.clientId], geo);
    await q.flush(post, ME);
    expect(post.mock.calls[0]![0].sends[0]!.geo).toEqual(geo);
  });

  it(`gives up waiting after ${GEO_WAIT_MS} ms and posts without a position`, async () => {
    const q = fresh();
    await q.enqueue(send({ geoPending: true, queuedAt: Date.now() - GEO_WAIT_MS - 1 }));
    const post = vi.fn(async (req: LogRequest) => ok(req));
    await q.flush(post, ME);
    expect(post.mock.calls[0]![0].sends[0]!.geo).toBeNull();
  });
});

describe('one device, several players', () => {
  it("flushes only the signed-in player's sends and holds the rest until discarded", async () => {
    const q = fresh();
    const mine = send();
    const theirs = send({ userId: 'u2' });
    await q.enqueue(theirs);
    await q.enqueue(mine);
    const post = vi.fn(async (req: LogRequest) => ok(req));
    await q.flush(post, ME);
    expect(post.mock.calls[0]![0].sends.map((s) => s.clientId)).toEqual([mine.clientId]);
    expect((await q.pending()).map((s) => s.userId)).toEqual(['u2']);
    await q.discardOthers(ME);
    expect(await q.pending()).toEqual([]);
  });
});

describe('server refusals', () => {
  it('400: splits the batch until the malformed sends stand alone, drops them, saves the rest', async () => {
    const q = fresh();
    const sends = Array.from({ length: 5 }, () => send());
    const bad = sends[3]!.clientId;
    for (const s of sends) await q.enqueue(s);
    const post = vi.fn(async (req: LogRequest) => {
      if (req.sends.some((s) => s.clientId === bad)) throw new LogPostError(400);
      return ok(req);
    });
    const res = await q.flush(post, ME);
    expect(res?.dropped).toEqual([bad]);
    expect(res?.accepted.map((a) => a.clientId).sort()).toEqual(sends.filter((s) => s.clientId !== bad).map((s) => s.clientId).sort());
    expect(await q.pending()).toEqual([]);
  });

  it('400: a split post merges the walls taken from both halves', async () => {
    const q = fresh();
    const sends = Array.from({ length: 4 }, () => send());
    const bad = sends[3]!.clientId;
    for (const s of sends) await q.enqueue(s);
    const take = (wallId: string) => ({ wallId, from: { userId: 'u2', name: 'Rival' }, mine: 3, theirs: 2, heldSince: null });
    const post = vi.fn(async (req: LogRequest) => {
      if (req.sends.length > 2 || req.sends.some((s) => s.clientId === bad)) throw new LogPostError(400);
      return { ...ok(req), takes: [take(`w-${req.sends[0]!.clientId}`)] };
    });
    const res = await q.flush(post, ME);
    expect(res?.takes?.map((t) => t.wallId).sort()).toEqual([`w-${sends[0]!.clientId}`, `w-${sends[2]!.clientId}`].sort());
  });

  it.each([401, 403])('%i: rejects and keeps every send', async (status) => {
    const q = fresh();
    await q.enqueue(send());
    await q.enqueue(send());
    await expect(q.flush(async () => Promise.reject(new LogPostError(status)), ME)).rejects.toMatchObject({ status });
    expect(await q.pending()).toHaveLength(2);
  });
});

describe('submit', () => {
  const base = { clientId: crypto.randomUUID(), climbId: 'c1', isFlash: false, isRepeat: false, tappedAt: 5 };
  const geo = { lat: 1, lng: 2, accuracy: 10 };

  it('queues before asking for the position, then patches it in', async () => {
    const q = fresh();
    let queuedWhileAsking = -1;
    const fix = async () => {
      queuedWhileAsking = (await q.pending()).length;
      return geo;
    };
    const post = vi.fn(async (req: LogRequest) => ok(req));
    expect(await submit(q, [base], ME, 'sst', fix, post)).toEqual({ stored: true });
    expect(queuedWhileAsking).toBe(1);
    expect(post).not.toHaveBeenCalled();
    expect(await q.pending()).toMatchObject([{ clientId: base.clientId, geo, geoPending: false, userId: ME }]);
  });

  it('without IndexedDB: posts directly with the position, nothing queued', async () => {
    const broken: LogQueue = {
      enqueue: () => Promise.reject(new DOMException('blocked', 'InvalidStateError')),
      pending: () => Promise.reject(new Error('no idb')),
      setGeo: () => Promise.reject(new Error('no idb')),
      discardOthers: () => Promise.reject(new Error('no idb')),
      flush: () => Promise.reject(new Error('no idb')),
    };
    const post = vi.fn(async (req: LogRequest) => ok(req));
    const out = await submit(broken, [base], ME, 'memorial', async () => geo, post);
    expect(post).toHaveBeenCalledWith({ gym: 'memorial', sends: [{ ...base, geo }] });
    expect(out).toMatchObject({ stored: false, res: { accepted: [{ clientId: base.clientId }] } });
    // A failed direct post reports null, and is not retried.
    const fail = vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')));
    expect(await submit(broken, [base], ME, 'sst', async () => null, fail)).toEqual({ stored: false, res: null });
    expect(fail).toHaveBeenCalledTimes(1);
  });
});

describe('log queue per gym', () => {
  it('legacy queued send without gym posts to sst', async () => {
    const name = `vekt-log-legacy-${++n}`;
    const old = await openDB(name, 1, {
      upgrade(d) {
        d.createObjectStore('sends', { autoIncrement: true }).createIndex('clientId', 'clientId', { unique: true });
      },
    });
    const { gym: _gym, ...legacy } = send();
    await old.add('sends', legacy);
    old.close();
    const q = createQueue(name);
    const post = vi.fn(async (req: LogRequest) => ok(req));
    await q.flush(post, ME);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0]![0].gym).toBe('sst');
    expect(await q.pending()).toEqual([]);
  });

  it('flush posts one batch per gym', async () => {
    const q = fresh();
    const a = send({ gym: 'sst' });
    const b = send({ gym: 'memorial' });
    const c = send({ gym: 'sst' });
    for (const s of [a, b, c]) await q.enqueue(s);
    const post = vi.fn(async (req: LogRequest) => ok(req));
    const res = await q.flush(post, ME);
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenCalledWith({ gym: 'sst', sends: [wireOf(a), wireOf(c)] });
    expect(post).toHaveBeenCalledWith({ gym: 'memorial', sends: [wireOf(b)] });
    expect(res?.accepted).toHaveLength(3);
    expect(await q.pending()).toEqual([]);
  });
});

describe('flush failure isolation', () => {
  it('sst answered, memorial throws: sst sends are removed, memorial kept, error rethrown', async () => {
    const q = fresh();
    const a = send({ gym: 'sst' });
    const b = send({ gym: 'memorial' });
    for (const s of [a, b]) await q.enqueue(s);
    const post = vi.fn(async (req: LogRequest) => {
      if (req.gym === 'memorial') throw new TypeError('Failed to fetch');
      return ok(req);
    });
    await expect(q.flush(post, ME)).rejects.toThrow('Failed to fetch');
    expect((await q.pending()).map((s) => s.clientId)).toEqual([b.clientId]);
  });
});

describe('backoffMs', () => {
  it('doubles from 1 s and caps at 60 s', () => {
    expect([0, 1, 2, 5, 6, 7, 20].map(backoffMs)).toEqual([1000, 2000, 4000, 32_000, 60_000, 60_000, 60_000]);
  });
});

describe('queuedClimbIds', () => {
  it("is the climbs of this player's queued sends, at every gym, and none of another player's", () => {
    const ids = queuedClimbIds([send({ climbId: 'a' }), send({ climbId: 'b', gym: 'memorial' }), send({ climbId: 'c', userId: 'u2' }), send({ climbId: 'a' })], ME);
    expect([...ids].sort()).toEqual([
      ['a', 'sst'],
      ['b', 'memorial'],
    ]);
  });
});

describe('acceptedClimbs', () => {
  // A send that leaves the queue keeps its climb ticked on the map until the sent list has refetched (fe-climber-4).
  it('is the climbs of the sends the server accepted, from what was queued before the flush', () => {
    const before = [send({ clientId: 'k1', climbId: 'a' }), send({ clientId: 'k2', climbId: 'b', gym: 'memorial' }), send({ clientId: 'k3', climbId: 'c' }), send({ clientId: 'k4', climbId: 'd', userId: 'u2' })];
    const ids = acceptedClimbs(before, [{ clientId: 'k1' }, { clientId: 'k2' }, { clientId: 'k4' }, { clientId: 'gone' }], ME);
    expect([...ids].sort()).toEqual([
      ['a', 'sst'],
      ['b', 'memorial'],
    ]);
  });
});
