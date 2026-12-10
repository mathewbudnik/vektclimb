import { browseKey } from '@vekt/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BROWSE } from './browseFilter';
import { ApiError } from '../session';
import { SPRAY_BROWSE_GC_MS, isCursorRefused, SPRAY_GC_MS, addFootRule, fetchBrowsePage, fetchFootRules, removeFootRule, sprayBrowseCountKey, sprayBrowseKey, sprayFootRulesKey } from './browseApi';

const reply = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
afterEach(() => vi.unstubAllGlobals());

describe('keys', () => {
  it('are stable and carry the canonical filter', () => {
    expect(SPRAY_GC_MS).toBe(86_400_000);
    const k = browseKey('p1', DEFAULT_BROWSE);
    expect(sprayBrowseKey('p1', k)).toEqual(['spray', 'browse', 'p1', k]);
    expect(sprayFootRulesKey('w1')).toEqual(['spray', 'footRules', 'w1']);
  });
  it('the count has a key of its own, so counting never refetches (and so cuts down) a loaded list', () => {
    const k = browseKey('p1', DEFAULT_BROWSE);
    expect(sprayBrowseCountKey('p1', k)).toEqual(['spray', 'browseCount', 'p1', k]);
    expect(sprayBrowseCountKey('p1', k)).not.toEqual(sprayBrowseKey('p1', k));
    expect(sprayBrowseCountKey('p1', k).slice(0, 2)).not.toEqual(sprayBrowseKey('p1', k).slice(0, 2));
  });
  it('browse pages are kept 30 minutes, the rest of the spray data a day', () => {
    expect(SPRAY_BROWSE_GC_MS).toBe(1_800_000);
  });
});

describe('fetchBrowsePage', () => {
  it('asks for one page of the photo with the filter and the cursor', async () => {
    const f = reply(200, { items: [], nextCursor: null, total: 0 });
    vi.stubGlobal('fetch', f);
    const page = await fetchBrowsePage('p 1', { ...DEFAULT_BROWSE, sort: 'hard', gmin: 3, gmax: 5, vq: false, tags: ['holds-crimp'], q: 'otter' }, 'cur');
    expect(page).toEqual({ items: [], nextCursor: null, total: 0 });
    const url = new URL((f.mock.calls[0] as unknown as [string])[0], 'https://x.test');
    expect(url.pathname).toBe('/api/spray/photos/p%201/problems');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ mine: '0', sort: 'hard', gmin: '3', gmax: '5', vq: '0', tag: 'holds-crimp', q: 'otter', cursor: 'cur' });
  });
  it('throws an error with the code and the reason', async () => {
    vi.stubGlobal('fetch', reply(400, { error: 'invalid', reason: 'cursor' }));
    await expect(fetchBrowsePage('p1', DEFAULT_BROWSE, null)).rejects.toMatchObject({ status: 400, code: 'invalid', reason: 'cursor' });
    vi.stubGlobal('fetch', reply(404, { error: 'not_found' }));
    await expect(fetchBrowsePage('p1', DEFAULT_BROWSE, null)).rejects.toMatchObject({ status: 404, code: 'not_found' });
  });
  it('refuses a page that is not the page shape', async () => {
    vi.stubGlobal('fetch', reply(200, { items: [{ nope: 1 }], nextCursor: null, total: 1 }));
    await expect(fetchBrowsePage('p1', DEFAULT_BROWSE, null)).rejects.toThrow();
  });
});

describe('foot rules', () => {
  it('reads the presets, and a wall that is not there has none', async () => {
    vi.stubGlobal('fetch', reply(200, { canEdit: true, presets: [{ id: 'a', label: 'Red feet' }] }));
    expect(await fetchFootRules('w1')).toEqual({ canEdit: true, presets: [{ id: 'a', label: 'Red feet' }] });
    vi.stubGlobal('fetch', reply(404, { error: 'not_found' }));
    expect(await fetchFootRules('w1')).toEqual({ canEdit: false, presets: [] });
    vi.stubGlobal('fetch', reply(500, { error: 'failed' }));
    await expect(fetchFootRules('w1')).rejects.toMatchObject({ status: 500 });
  });
  it('adds with a POST of the label and removes with a DELETE', async () => {
    const f = reply(201, { id: 'a', label: 'Red feet' });
    vi.stubGlobal('fetch', f);
    expect(await addFootRule('w1', 'Red feet')).toEqual({ id: 'a', label: 'Red feet' });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/spray/walls/w1/foot-rules');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ label: 'Red feet' });
    const d = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', d);
    await removeFootRule('a');
    expect(d.mock.calls[0]).toEqual(['/api/spray/foot-rules/a', { method: 'DELETE', credentials: 'same-origin' }]);
  });
  it('a refused add carries the code and the reason', async () => {
    vi.stubGlobal('fetch', reply(400, { error: 'invalid', reason: 'link' }));
    await expect(addFootRule('w1', 'x')).rejects.toMatchObject({ code: 'invalid', reason: 'link' });
    vi.stubGlobal('fetch', reply(409, { error: 'name_taken' }));
    await expect(addFootRule('w1', 'x')).rejects.toMatchObject({ status: 409, code: 'name_taken' });
  });
});

describe('isCursorRefused', () => {
  it('is a 400 invalid with reason cursor, and nothing else', () => {
    expect(isCursorRefused(Object.assign(new ApiError(400, 'invalid'), { reason: 'cursor' }))).toBe(true);
    expect(isCursorRefused(Object.assign(new ApiError(400, 'invalid'), { reason: 'grade' }))).toBe(false);
    expect(isCursorRefused(new ApiError(500, 'failed'))).toBe(false);
    expect(isCursorRefused(new TypeError('x'))).toBe(false);
    expect(isCursorRefused(null)).toBe(false);
  });
});
