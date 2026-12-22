// The Plastic reader and the worker's sign-in, against recorded answers (no network).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GYMS, gymInfo } from '@vekt/shared';
import { fetchGymData, fetchWalls, PlasticError, plasticQuery, refreshBearer, wallsFingerprint } from '../src/plastic/client';
import { toSnapshot, type PlasticGymData } from '../src/plastic/toSnapshot';
import { AUTH_BLOCK_MS, PlasticAuthBlocked, plasticBearer } from '../src/sync/plasticAuth';
import { recordedFetch } from './plastic-recorded';
import { NOW, fixture, type Fixture } from './sets-fixture';

const slot = { posX: -1, posY: -1, scaleX: 1, scaleY: 1, rotate: 0 };
const wall = (id: string, over: Record<string, unknown> = {}) => ({
  id, name: `Wall ${id}`, climb_type_id: '1', wall_set_id: `set-${id}`, current_set_date: '2026-12-03', current_set_count: 1,
  wall_map: { canvas_points: '0,0 100,0' }, ...over,
});
const climb = (id: string, wall_id: string) => ({
  id, grade_id: 'g4', circuit_id: 'c1', location: '50,0', date_set: '2026-12-03T00:00:00.000Z', tag_ids: [], wall_id, stripped: false,
});
const raw = (wallIds: string[], extraWalls: ReturnType<typeof wall>[] = []): PlasticGymData => ({
  gymMap: { layers: [{ walls: [...wallIds, ...extraWalls.map((w) => w.id)].map((wall_id) => ({ wall_id, ...slot })) }] },
  wallsForGym: [...wallIds.map((id) => wall(id)), ...extraWalls],
  wallsets: Object.fromEntries([...wallIds, ...extraWalls.map((w) => w.id)].map((id) => [`set-${id}`, { climbs: [climb(`c-${id}`, id)] }])),
  circuits: [{ id: 'c1', color: '#112233', color_secondary: null }],
  grades: [{ id: 'g4', name: 'V4' }],
  tags: [],
});
const status = (code: number) => new Response('{}', { status: code });

describe('plastic client', () => {
  it.each(GYMS.map((g) => g.slug))('reads %s with its own Plastic id and leaves out its hidden and rope walls', async (slug) => {
    const gym = gymInfo(slug);
    const hidden = gym.excludeWallIds.map((id) => wall(id));
    const r = recordedFetch({ [gym.plasticId]: raw(['1', '2'], [...hidden, wall('rope', { climb_type_id: '2' })]) });
    const data = await fetchGymData(plasticQuery(r.fetch, 'b', 0), gym);
    expect(r.documents.filter((d) => d.includes('gym_id')).every((d) => d.includes(`gym_id: "${gym.plasticId}"`))).toBe(true);
    expect(r.calls.filter((c) => c.startsWith('wallset')).sort()).toEqual(['wallset set-1', 'wallset set-2']);
    const snap = toSnapshot(data, slug, '2026-12-04T00:00:00.000Z');
    expect(snap.gym.slug).toBe(slug);
    expect(snap.walls.map((w) => w.sourceId)).toEqual(['1', '2']);
    expect(snap.climbs.map((c) => [c.sourceId, c.wallSourceId, c.grade, c.holdColor, c.pin])).toEqual([
      ['c-1', '1', 'V4', '#112233', [50, 0]],
      ['c-2', '2', 'V4', '#112233', [50, 0]],
    ]);
  });

  it('sends queries only, with the bearer and browser headers', async () => {
    const seen: RequestInit[] = [];
    const r = recordedFetch({ '37': raw(['1']) });
    await fetchGymData(plasticQuery(async (u, i) => (seen.push(i!), r.fetch(u, i)), 'the-bearer', 0), gymInfo('sst'));
    expect(r.documents.length).toBeGreaterThan(4);
    expect(r.documents.every((d) => d.startsWith('{') && !/mutation/i.test(d))).toBe(true);
    const headers = seen[0]!.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer the-bearer');
    expect(headers.origin).toBe('https://set.plastick.rocks');
  });

  it('an HTTP error on any query throws with the status and no partial data', async () => {
    const r = recordedFetch({ '37': raw(['1', '2']) }, (call) => (call === 'wallset set-2' ? status(502) : undefined));
    await expect(fetchGymData(plasticQuery(r.fetch, 'b', 0), gymInfo('sst'))).rejects.toMatchObject({ message: 'wallset set-2 failed: HTTP 502', status: 502 });
  });

  it('a GraphQL error throws', async () => {
    const r = recordedFetch({ '37': raw(['1']) }, (call) =>
      call === 'tags' ? new Response(JSON.stringify({ errors: [{ message: 'nope' }] })) : undefined,
    );
    await expect(fetchGymData(plasticQuery(r.fetch, 'b', 0), gymInfo('sst'))).rejects.toThrow('tags failed: nope');
  });

  it('a wall set Plastic does not return throws: it must not read as a stripped wall', async () => {
    const data = raw(['1', '2']);
    delete data.wallsets['set-2'];
    const r = recordedFetch({ '37': data });
    await expect(fetchGymData(plasticQuery(r.fetch, 'b', 0), gymInfo('sst'))).rejects.toThrow('wallset set-2 failed: no climbs list');
  });

  it('the fingerprint changes when a wall is reset, stripped or gains a climb, and ignores hidden walls', async () => {
    const gym = gymInfo('memorial');
    const base = wallsFingerprint(gym, [wall('1'), wall('2')]);
    expect(wallsFingerprint(gym, [wall('2'), wall('1')])).toBe(base);
    expect(wallsFingerprint(gym, [wall('1'), wall('2'), wall(gym.excludeWallIds[0]!), wall('r', { climb_type_id: '2' })])).toBe(base);
    expect(wallsFingerprint(gym, [wall('1'), wall('2', { current_set_count: 0 })])).not.toBe(base);
    expect(wallsFingerprint(gym, [wall('1'), wall('2', { current_set_date: '2026-12-04' })])).not.toBe(base);
    expect(wallsFingerprint(gym, [wall('1'), wall('2', { wall_set_id: 'new' })])).not.toBe(base);
    const r = recordedFetch({ [gym.plasticId]: raw(['1', '2']) });
    expect(wallsFingerprint(gym, await fetchWalls(plasticQuery(r.fetch, 'b', 0), gym))).toBe(base);
  });

  it('gives up on a request Plastic never answers: sign-in after 10 s, a read after 15 s', async () => {
    vi.useFakeTimers();
    // AbortSignal.timeout runs on the runtime's own clock, which fake timers don't reach: route it through setTimeout.
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
      const c = new AbortController();
      setTimeout(() => c.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms);
      return c.signal;
    });
    try {
      /** Plastic never answers: the call settles only when its signal aborts. */
      const hang = (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)));
      const outcome = (p: Promise<unknown>) => {
        const seen = { settled: false };
        p.catch(() => {}).finally(() => (seen.settled = true));
        return { seen, p };
      };
      const signIn = outcome(refreshBearer(hang, 'r'));
      await vi.advanceTimersByTimeAsync(9_999);
      expect(signIn.seen.settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(signIn.p).rejects.toThrow();
      const read = outcome(plasticQuery(hang, 'b', 0)('q', '{ ok }'));
      await vi.advanceTimersByTimeAsync(14_999);
      expect(read.seen.settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(read.p).rejects.toThrow();
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it('refreshBearer reports a rotated refresh token only when Plastic sends a different one', async () => {
    const same = recordedFetch({}, undefined, () => ({ token: 'b1', refresh_token: 'old' }));
    expect(await refreshBearer(same.fetch, 'old')).toEqual({ bearer: 'b1' });
    const rotated = recordedFetch({}, undefined, () => ({ token: 'b1', refresh_token: 'new' }));
    expect(await refreshBearer(rotated.fetch, 'old')).toEqual({ bearer: 'b1', refreshToken: 'new' });
    const none = recordedFetch({}, undefined, () => ({ message: 'ok' }));
    await expect(refreshBearer(none.fetch, 'old')).rejects.toBeInstanceOf(PlasticError);
  });
});

describe('worker sign-in', () => {
  let f: Fixture;
  beforeEach(() => {
    f = fixture();
    f.env.PLASTIC_REFRESH_TOKEN = 'secret-one';
  });

  it('caches the bearer for 50 minutes, then signs in again', async () => {
    const r = recordedFetch({});
    expect(await plasticBearer(f.env, r.fetch, NOW)).toBe('recorded-bearer');
    await plasticBearer(f.env, r.fetch, NOW + 49 * 60_000);
    expect(r.calls).toEqual(['refresh']);
    await plasticBearer(f.env, r.fetch, NOW + 51 * 60_000);
    expect(r.calls).toEqual(['refresh', 'refresh']);
  });

  it('a rejected sign-in is not retried for 6 hours, unless the secret changes', async () => {
    const r = recordedFetch({}, (call) => (call === 'refresh' ? status(401) : undefined));
    await expect(plasticBearer(f.env, r.fetch, NOW)).rejects.toMatchObject({ status: 401 });
    await expect(plasticBearer(f.env, r.fetch, NOW + AUTH_BLOCK_MS - 1)).rejects.toBeInstanceOf(PlasticAuthBlocked);
    expect(r.calls).toEqual(['refresh']);
    await expect(plasticBearer(f.env, r.fetch, NOW + AUTH_BLOCK_MS)).rejects.toMatchObject({ status: 401 });
    expect(r.calls).toEqual(['refresh', 'refresh']);

    f.env.PLASTIC_REFRESH_TOKEN = 'secret-two';
    const ok = recordedFetch({});
    expect(await plasticBearer(f.env, ok.fetch, NOW + AUTH_BLOCK_MS + 1)).toBe('recorded-bearer');
  });

  it('a server error does not block the next sign-in', async () => {
    const r = recordedFetch({}, (call) => (call === 'refresh' ? status(503) : undefined));
    await expect(plasticBearer(f.env, r.fetch, NOW)).rejects.toMatchObject({ status: 503 });
    await expect(plasticBearer(f.env, r.fetch, NOW + 1)).rejects.toMatchObject({ status: 503 });
    expect(r.calls).toEqual(['refresh', 'refresh']);
  });

  it('keeps a rotated refresh token and signs in with it next time; a new secret wins', async () => {
    const sent: string[] = [];
    const r = recordedFetch({}, undefined, () => ({ token: 'b', refresh_token: 'rotated-1' }));
    const spy: typeof r.fetch = async (u, i) => (sent.push((JSON.parse(String(i!.body)) as { refresh_token: string }).refresh_token), r.fetch(u, i));
    await plasticBearer(f.env, spy, NOW);
    await plasticBearer(f.env, spy, NOW + 60 * 60_000);
    expect(sent).toEqual(['secret-one', 'rotated-1']);
    f.env.PLASTIC_REFRESH_TOKEN = 'secret-two';
    await plasticBearer(f.env, spy, NOW + 120 * 60_000);
    expect(sent[2]).toBe('secret-two');
  });
});
