import { afterEach, describe, expect, it, vi } from 'vitest';

const { releasePush } = vi.hoisted(() => ({ releasePush: vi.fn() }));
vi.mock('./push/usePush', () => ({ releasePush }));
vi.mock('./gym/GymContext', () => ({ useGym: () => ({ slug: 'sst' }) }));
vi.mock('@vekt/shared', async (orig) => ({ ...(await orig<typeof import('@vekt/shared')>()), MeSchema: { parse: (b: unknown) => b } }));

import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { fetchMe, retryMe, signOut } from './session';

afterEach(() => {
  vi.unstubAllGlobals();
  releasePush.mockReset();
});

describe('signOut', () => {
  it('drops this device\'s push before signing out, so the next player never gets the last one\'s', async () => {
    const order: string[] = [];
    releasePush.mockImplementation(async () => void order.push('push'));
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (order.push(url), new Response('{}'))));
    await signOut();
    expect(order).toEqual(['push', '/api/auth/sign-out']);
  });

  it('still signs out when dropping push fails', async () => {
    releasePush.mockRejectedValue(new Error('offline'));
    const fetch = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    await signOut();
    expect(fetch).toHaveBeenCalledWith('/api/auth/sign-out', expect.anything());
  });
});

describe('a change of player', () => {
  it('drops the last player\'s data, even where the map still watches it, and keeps the gym', async () => {
    const qc = new QueryClient();
    const answer = (status: number, body: unknown = {}) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
    answer(200, { id: 'a' });
    await fetchMe('sst', qc);
    qc.setQueryData(['sent', 'sst'], new Set(['c1']));
    qc.setQueryData(['profile'], { name: 'A' });
    qc.setQueryData(['gym', 'sst'], { walls: [] });
    // The map's sent marks: signed out, the query is off, and an off query still hands back what the cache holds.
    const sent = new QueryObserver(qc, { queryKey: ['sent', 'sst'], enabled: false });
    const stop = sent.subscribe(() => {});
    answer(200, { id: 'a' });
    await fetchMe('sst', qc);
    expect(sent.getCurrentResult().data).toEqual(new Set(['c1']));

    answer(401);
    await fetchMe('sst', qc);
    expect(sent.getCurrentResult().data).toBeUndefined();
    expect(qc.getQueryData(['profile'])).toBeUndefined();
    expect(qc.getQueryData(['gym', 'sst'])).toEqual({ walls: [] });
    stop();
  });
});

describe('a failed /api/me on weak signal', () => {
  const failWith = async (status: number) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status })));
    return fetchMe('sst', new QueryClient()).catch((e: unknown) => e);
  };

  it('is tried again on a dropped connection or a 5xx, twice at most', async () => {
    expect(retryMe(0, new TypeError('Failed to fetch'))).toBe(true);
    expect(retryMe(0, await failWith(500))).toBe(true);
    expect(retryMe(1, await failWith(503))).toBe(true);
    expect(retryMe(2, await failWith(500))).toBe(false);
  });

  it('is not tried again on a 4xx or a body that does not parse', async () => {
    expect(retryMe(0, await failWith(403))).toBe(false);
    expect(retryMe(0, new Error('bad body'))).toBe(false);
  });
});
