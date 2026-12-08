import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SetterDay } from '@vekt/shared';
import { KEYS, SetterError, call, readDay, readWall } from './api';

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
