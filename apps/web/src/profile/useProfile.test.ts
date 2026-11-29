import { QueryClient } from '@tanstack/react-query';
import type { Me, Profile } from '@vekt/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROFILE_KEY, prefetchProfileIfSignedIn } from './useProfile';

const body: Profile = {
  level: 1, xp: 0, xpToNext: 100, wallMap: false,
  styles: { SLAB: 0, CRIMP: 0, OVERHANG: 0, COMPRESSION: 0, DYNAMIC: 0 },
  titles: [], banners: [], faNames: [], faRights: [], history: [],
};

const stubFetch = () => {
  const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify(body), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => vi.unstubAllGlobals());

describe('prefetchProfileIfSignedIn', () => {
  it('prefetches for a complete profile', async () => {
    const fetchMock = stubFetch();
    const qc = new QueryClient();
    prefetchProfileIfSignedIn(qc, { profileComplete: true } as Me);
    // No queryFn: this joins the in-flight prefetch above, so awaiting it waits for that fetch to land.
    await qc.prefetchQuery({ queryKey: PROFILE_KEY });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/me/profile');
    expect(qc.getQueryData(PROFILE_KEY)).toEqual(body);
  });

  it('skips a signed-out player', () => {
    const fetchMock = stubFetch();
    prefetchProfileIfSignedIn(new QueryClient(), null);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('skips mid-onboarding', () => {
    const fetchMock = stubFetch();
    prefetchProfileIfSignedIn(new QueryClient(), { profileComplete: false } as Me);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
