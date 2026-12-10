import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchBlob = vi.fn();
vi.mock('./api', () => ({ fetchSprayPhotoBlob: (id: string) => fetchBlob(id) }));
const { PHOTO_CACHE_MAX, dropAllPhotoUrls, dropPhotoUrl, photoUrlFor } = await import('./usePhotoUrl');

let n = 0;
const revoked: string[] = [];

beforeEach(() => {
  n = 0;
  revoked.length = 0;
  fetchBlob.mockReset();
  fetchBlob.mockImplementation(async () => new Blob(['x']));
  vi.stubGlobal('URL', { createObjectURL: () => `blob:${++n}`, revokeObjectURL: (u: string) => revoked.push(u) });
  for (const id of ['a', 'b', 'c', 'd', 'e']) dropPhotoUrl(id);
  revoked.length = 0;
  n = 0;
});

describe('photo URL cache', () => {
  it('keeps 3 photos', () => {
    expect(PHOTO_CACHE_MAX).toBe(3);
  });
  it('two callers for one photo make one fetch and share one URL', async () => {
    const [x, y] = await Promise.all([photoUrlFor('a'), photoUrlFor('a')]);
    expect(x).toBe(y);
    expect(await photoUrlFor('a')).toBe(x);
    expect(fetchBlob).toHaveBeenCalledTimes(1);
  });
  it('a 4th photo revokes the least recently used URL', async () => {
    const a = await photoUrlFor('a');
    await photoUrlFor('b');
    await photoUrlFor('c');
    expect(revoked).toEqual([]);
    await photoUrlFor('d');
    expect(revoked).toEqual([a]);
    await photoUrlFor('a');
    expect(fetchBlob).toHaveBeenCalledTimes(5);
  });
  it('using a photo makes it the most recent', async () => {
    await photoUrlFor('a');
    const b = await photoUrlFor('b');
    await photoUrlFor('c');
    await photoUrlFor('a');
    await photoUrlFor('d');
    expect(revoked).toEqual([b]);
  });
  it('a failed fetch is dropped, so the next call fetches again', async () => {
    fetchBlob.mockRejectedValueOnce(new Error('offline'));
    await expect(photoUrlFor('a')).rejects.toThrow('offline');
    await expect(photoUrlFor('a')).resolves.toMatch(/^blob:/);
    expect(fetchBlob).toHaveBeenCalledTimes(2);
  });
  it('dropPhotoUrl revokes and forgets', async () => {
    const a = await photoUrlFor('a');
    dropPhotoUrl('a');
    expect(revoked).toEqual([a]);
    await photoUrlFor('a');
    expect(fetchBlob).toHaveBeenCalledTimes(2);
    dropPhotoUrl('zzz');
  });
  it('dropAllPhotoUrls revokes every kept photo', async () => {
    const a = await photoUrlFor('a');
    const b = await photoUrlFor('b');
    dropAllPhotoUrls();
    expect(revoked.sort()).toEqual([a, b].sort());
  });
});
