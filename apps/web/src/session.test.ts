import { afterEach, describe, expect, it, vi } from 'vitest';

const { releasePush } = vi.hoisted(() => ({ releasePush: vi.fn() }));
vi.mock('./push/usePush', () => ({ releasePush }));
vi.mock('./gym/GymContext', () => ({ useGym: () => ({ slug: 'sst' }) }));

import { signOut } from './session';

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
