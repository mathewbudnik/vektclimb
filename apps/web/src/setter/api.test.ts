import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SetterDay } from '@vekt/shared';
import { KEYS, SetterError, call, dayPollMs, readDay, readWall } from './api';

const day = (rev: string) => ({ date: '2026-12-07', rev, me: 'a', targets: null, maxGrade: 10, walls: [], colors: [], clashes: [], staff: [], names: {}, warnings: [] }) as SetterDay;

afterEach(() => vi.unstubAllGlobals());

describe('readDay', () => {
  it('a 204 that lands after a mutation answers with the newer cache, not the day read when the poll started', async () => {
    const qc = new QueryClient();
    const key = KEYS.day('sst', '2026-12-07');
    qc.setQueryData(key, day('old'));
    let answer: (r: Response) => void = () => {};
    vi.stubGlobal('fetch', () => new Promise<Response>((resolve) => (answer = resolve)));
    const poll = readDay(qc, 'sst', '2026-12-07');
    qc.setQueryData(key, day('after-place'));
    answer(new Response(null, { status: 204 }));
    expect((await poll).rev).toBe('after-place');
  });

  it('sends the cached rev and parses a changed day', async () => {
    const qc = new QueryClient();
    qc.setQueryData(KEYS.day('sst', '2026-12-07'), day('old'));
    const fetch = vi.fn(async (_url: string) => new Response(JSON.stringify(day('newer')), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    expect((await readDay(qc, 'sst', '2026-12-07')).rev).toBe('newer');
    expect(fetch.mock.calls[0]?.[0]).toContain('?rev=old');
  });
});

describe('readWall', () => {
  const wall = (rev: string) => ({ rev, id: 'w1' }) as unknown as import('@vekt/shared').SetterWall;
  it('sends the set and the cached rev, and keeps the cache on a 204', async () => {
    const qc = new QueryClient();
    qc.setQueryData(KEYS.wall('w1', 'abc'), wall('r1'));
    const fetch = vi.fn(async (_url: string) => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    expect((await readWall(qc, 'w1', 'abc')).rev).toBe('r1');
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/setter/walls/w1?set=abc&rev=r1');
  });
  it('asks without a rev when nothing is cached', async () => {
    const fetch = vi.fn(async (_url: string) => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    await expect(readWall(new QueryClient(), 'w1')).rejects.toBeDefined();
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/setter/walls/w1');
  });
});

describe('call', () => {
  it('carries the worker\'s own words on the error: the wall, the holder, the count', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: 'pending_exists', wall: 'Geo 21', holder: 'Sam', count: 3 }), { status: 409 }));
    const e = await call('PUT', '/x', {}).catch((err) => err as SetterError);
    expect(e).toMatchObject({ status: 409, code: 'pending_exists', wall: 'Geo 21', holder: 'Sam', count: 3 });
  });
});

// D37c: the day poll backs off to 8 s after a quiet minute and returns to 4 s on any change.
describe('dayPollMs', () => {
  const day = { rev: 'a' };

  it('polls every 4 s while the day keeps changing, and for the first minute after a change', () => {
    const first = dayPollMs({ data: undefined, at: 0 }, day, 1000, 1000);
    expect(first).toEqual({ seen: { data: day, at: 1000 }, ms: 4000 });
    expect(dayPollMs(first.seen, day, 59_000, 60_999).ms).toBe(4000);
  });

  it('backs off to 8 s once a full minute goes by with no change (a 204 or an equal answer keeps the same object)', () => {
    const seen = { data: day, at: 1000 };
    expect(dayPollMs(seen, day, 61_000, 61_000)).toEqual({ seen, ms: 8000 });
  });

  it('keeps 4 s while the day has never loaded (a failed first read)', () => {
    expect(dayPollMs({ data: undefined, at: 0 }, undefined, 0, 120_000).ms).toBe(4000);
  });

  it('goes back to 4 s as soon as the day changes, by someone else or by the setter’s own write to the cache', () => {
    const changed = { rev: 'b' };
    expect(dayPollMs({ data: day, at: 1000 }, changed, 90_000, 90_000)).toEqual({ seen: { data: changed, at: 90_000 }, ms: 4000 });
  });
});
