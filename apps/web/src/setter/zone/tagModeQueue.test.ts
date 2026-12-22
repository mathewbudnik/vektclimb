// Tag mode's taps go through the offline queue the way status changes do (audit S3).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: { method: string; path: string; body: unknown }[] = [];
let answer: () => Promise<unknown> = async () => ({});

vi.mock('../api', async (orig) => {
  const real = await orig<typeof import('../api')>();
  return { ...real, call: vi.fn(async (method: string, path: string, body?: unknown) => (calls.push({ method, path, body }), answer())) };
});

const { memoryStore, replay, setStore } = await import('../live/offlineQueue');
const { sendTap } = await import('./tagMode');

const store = memoryStore();
const about = { what: 'Tag added: League Boulder', climb: 'V4 on Hummingbird 7', slug: 'sst' };
const body = { ids: ['c1'], add: ['tag-a'], remove: [] };

beforeEach(async () => {
  calls.length = 0;
  for (const x of await store.all()) await store.delete(x.id);
  await setStore(store);
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
});

describe('sending a tap', () => {
  it('posts it to /climbs/tag when there is a connection', async () => {
    const result = { changed: ['c1'], skipped: [], saved: [{ id: 'c1', version: 2, tags: ['tag-a'] }] };
    answer = async () => result;
    expect(await sendTap(body, about)).toEqual({ queued: false, result });
    expect(calls).toEqual([{ method: 'POST', path: '/climbs/tag', body }]);
    expect(await store.all()).toEqual([]);
  });

  it('keeps it on the phone when there is none, named for the offline list', async () => {
    answer = async () => {
      throw new TypeError('Failed to fetch');
    };
    expect(await sendTap(body, about)).toEqual({ queued: true });
    expect(await store.all()).toEqual([expect.objectContaining({ method: 'POST', path: '/climbs/tag', body, climbId: 'c1', state: 'waiting', ...about })]);
  });

  it('a kept tap the server skipped on replay is failed, not counted as sent', async () => {
    answer = async () => {
      throw new TypeError('Failed to fetch');
    };
    await sendTap(body, about);
    answer = async () => ({ changed: [], skipped: [{ id: 'c1', reason: 'stale' }], saved: [] });
    expect(await replay()).toBe(0);
    expect(await store.all()).toEqual([expect.objectContaining({ path: '/climbs/tag', state: 'failed', status: 409 })]);
  });
});
