import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPopularity } from './usePopularity';

afterEach(() => vi.unstubAllGlobals());

describe('sends this week', () => {
  it('asks the server on every read, not the copy the browser kept: your own send shows at once', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ since: '2026-12-13T00:00:00.000Z', climbs: { c1: 1 } }) });
    vi.stubGlobal('fetch', fetch);
    expect((await fetchPopularity('sst')).climbs).toEqual({ c1: 1 });
    expect(fetch).toHaveBeenCalledWith('/api/gyms/sst/popularity', expect.objectContaining({ cache: 'no-cache' }));
  });
});
