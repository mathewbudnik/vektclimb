import 'fake-indexeddb/auto';
import type { SprayLogCreate } from '@vekt/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SPRAY_LOG_MAX_AGE_MS, createSprayLogQueue, type PendingLog } from './logQueue';

let n = 0;
const A = 'u-a';
const B = 'u-b';
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const id = (k: number) => `00000000-0000-4000-8000-${String(k).padStart(12, '0')}`;
const row = (k: number, over: Partial<PendingLog> = {}): PendingLog => ({ userId: A, problemId: 'p1', body: { clientId: id(k), result: 'send' }, at: 1_000, ...over });
const fresh = (post: (p: string, b: SprayLogCreate) => Promise<Response>, now = () => 1_000, getUser?: () => Promise<string | null>) => createSprayLogQueue(`vekt-spray-logs-test-${++n}`, { post, now, getUser });

afterEach(() => vi.unstubAllGlobals());

describe('spray log queue', () => {
  it('put then flush posts once and clears', async () => {
    const post = vi.fn(async () => answer(201));
    const q = fresh(post);
    await q.put(row(1));
    await q.flush(A);
    await q.flush(A);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('p1', { clientId: id(1), result: 'send' });
    expect(await q.pending(A, 'p1')).toEqual([]);
  });
  it('clears on 2xx, 400, 404, 409 and any other 403', async () => {
    for (const [status, body] of [[200, {}], [400, { error: 'bad_day' }], [404, { error: 'not_found' }], [409, { error: 'problem_hidden' }], [403, { error: 'own_thing' }]] as const) {
      const q = fresh(async () => answer(status, body));
      await q.put(row(1));
      await q.flush(A);
      expect(await q.pending(A, 'p1'), String(status)).toEqual([]);
    }
  });
  it('keeps on a network error, 5xx, 429, 401 and a 403 suspended or profile_incomplete', async () => {
    const cases: (() => Response)[] = [() => answer(500), () => answer(429, { error: 'rate_limited' }), () => answer(401, { error: 'unauthorized' }), () => answer(403, { error: 'suspended' }), () => answer(403, { error: 'profile_incomplete' })];
    for (const make of cases) {
      const q = fresh(async () => make());
      await q.put(row(1));
      await q.flush(A);
      expect((await q.pending(A, 'p1')).length).toBe(1);
    }
    const q = fresh(async () => {
      throw new TypeError('offline');
    });
    await q.put(row(1));
    await q.flush(A);
    expect((await q.pending(A, 'p1')).length).toBe(1);
  });
  it('drops a 15-day-old row without posting', async () => {
    const post = vi.fn(async () => answer(201));
    let now = 1_000;
    const q = fresh(post, () => now);
    await q.put(row(1, { at: 1_000 }));
    now = 1_000 + 15 * 86_400_000;
    expect(SPRAY_LOG_MAX_AGE_MS).toBe(14 * 86_400_000);
    await q.flush(A);
    expect(post).not.toHaveBeenCalled();
    expect(await q.pending(A, 'p1')).toEqual([]);
  });
  it('holds another player rows, and discardOthers drops them', async () => {
    const post = vi.fn(async () => answer(201));
    const q = fresh(post);
    await q.put(row(1, { userId: B }));
    await q.flush(A);
    expect(post).not.toHaveBeenCalled();
    expect(await q.pending(B, 'p1')).toHaveLength(1);
    await q.discardOthers(A);
    expect(await q.pending(B, 'p1')).toEqual([]);
  });
  it('pending is per problem and remove takes a row back', async () => {
    const q = fresh(async () => answer(500));
    await q.put(row(1));
    await q.put(row(2, { problemId: 'p2' }));
    expect((await q.pending(A, 'p1')).map((r) => r.body.clientId)).toEqual([id(1)]);
    await q.remove(id(1));
    expect(await q.pending(A, 'p1')).toEqual([]);
    expect(await q.pending(A, 'p2')).toHaveLength(1);
  });
  it('calls made during a run coalesce into one more run', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const post = vi.fn(async () => {
      await gate;
      return answer(201);
    });
    const q = fresh(post);
    await q.put(row(1));
    const a = q.flush(A);
    const b = q.flush(A);
    const c = q.flush(A);
    release();
    await Promise.all([a, b, c]);
    expect(post).toHaveBeenCalledTimes(1);
  });
  it('checks who is signed in before each post and stops when it is not the row owner', async () => {
    const post = vi.fn(async () => answer(201));
    let who: string | null = A;
    const q = fresh(post, () => 1_000, async () => who);
    await q.put(row(1, { at: 1 }));
    await q.put(row(2, { at: 2 }));
    await q.put(row(3, { at: 3 }));
    post.mockImplementation(async () => {
      who = B; // signed out and in as someone else during the first post
      return answer(201);
    });
    await q.flush(A);
    expect(post).toHaveBeenCalledTimes(1);
    expect(await q.pending(A, 'p1')).toHaveLength(2);
  });
  it('posts nothing when nobody is signed in', async () => {
    const post = vi.fn(async () => answer(201));
    const q = fresh(post, () => 1_000, async () => null);
    await q.put(row(1));
    await q.flush(A);
    expect(post).not.toHaveBeenCalled();
    expect(await q.pending(A, 'p1')).toHaveLength(1);
  });
  it('a coalesced second run for another player posts only that player rows, each checked', async () => {
    const post = vi.fn(async () => answer(201));
    const q = fresh(post, () => 1_000, async () => A);
    await q.put(row(1, { userId: B }));
    await q.flush(B); // signed in as A: B's row is never posted
    expect(post).not.toHaveBeenCalled();
  });
  it('tells listeners after a put, a remove and when a flush has finished', async () => {
    const q = fresh(async () => answer(201));
    const heard: boolean[] = [];
    const off = q.subscribe((flushed) => heard.push(flushed));
    await q.put(row(1));
    expect(heard).toEqual([false]);
    await q.flush(A);
    expect(heard).toEqual([false, true]);
    await q.remove(id(9));
    expect(heard).toEqual([false, true, false]);
    off();
    await q.put(row(2));
    expect(heard).toHaveLength(3);
  });
});
