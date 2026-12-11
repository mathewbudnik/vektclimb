import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkHolds, fetchHoldUse, fetchPhotoHistory, sprayHoldUseKey, sprayPhotosKey } from './resetApi';

const reply = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
afterEach(() => vi.unstubAllGlobals());
const H = '11111111-1111-4111-8111-111111111111';

describe('keys', () => {
  it('are under spray and carry the id', () => {
    expect(sprayPhotosKey('w1')).toEqual(['spray', 'photos', 'w1']);
    expect(sprayHoldUseKey('p1')).toEqual(['spray', 'holdUse', 'p1']);
  });
});

describe('fetchPhotoHistory', () => {
  const photo = { id: 'p1', version: 1, width: 2048, height: 1536, publishedAt: 1, replacedAt: 2, current: false, problemCount: 3 };
  it('reads the wall photo list', async () => {
    const f = reply(200, { photos: [photo] });
    vi.stubGlobal('fetch', f);
    expect(await fetchPhotoHistory('w 1')).toEqual({ photos: [photo] });
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe('/api/spray/walls/w%201/photos');
  });
  it('is null on 404 and throws with the code on other refusals', async () => {
    vi.stubGlobal('fetch', reply(404, { error: 'not_found' }));
    expect(await fetchPhotoHistory('w1')).toBeNull();
    vi.stubGlobal('fetch', reply(500, { error: 'failed' }));
    await expect(fetchPhotoHistory('w1')).rejects.toMatchObject({ status: 500, code: 'failed' });
  });
  it('refuses a body that is not the list shape', async () => {
    vi.stubGlobal('fetch', reply(200, { photos: [{ nope: 1 }] }));
    await expect(fetchPhotoHistory('w1')).rejects.toThrow();
  });
});

describe('fetchHoldUse', () => {
  it('reads the counts and is null on 404', async () => {
    const f = reply(200, { photoId: 'p1', problems: 2, holds: [[H, 1, 1, 0, 0]] });
    vi.stubGlobal('fetch', f);
    expect(await fetchHoldUse('p1')).toEqual({ photoId: 'p1', problems: 2, holds: [[H, 1, 1, 0, 0]] });
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe('/api/spray/photos/p1/hold-use');
    vi.stubGlobal('fetch', reply(404, { error: 'not_found' }));
    expect(await fetchHoldUse('p1')).toBeNull();
  });
  it('refuses a tuple with a negative count', async () => {
    vi.stubGlobal('fetch', reply(200, { photoId: 'p1', problems: 1, holds: [[H, -1, 0, 0, 0]] }));
    await expect(fetchHoldUse('p1')).rejects.toThrow();
  });
});

describe('checkHolds', () => {
  it('posts the ids as JSON and reads the answer', async () => {
    const f = reply(200, { total: 1, drafts: 0, others: 0, problems: [{ id: 'a', name: 'Otter', grade: 3, sends: 2, holds: 1 }] });
    vi.stubGlobal('fetch', f);
    const out = await checkHolds('p1', [H]);
    expect(out.total).toBe(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/spray/photos/p1/hold-check');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ holds: [H] });
  });
  it('throws on a refusal, so the editor can say the check failed', async () => {
    vi.stubGlobal('fetch', reply(404, { error: 'not_found' }));
    await expect(checkHolds('p1', [H])).rejects.toMatchObject({ status: 404 });
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));
    await expect(checkHolds('p1', [H])).rejects.toBeInstanceOf(TypeError);
  });
});
