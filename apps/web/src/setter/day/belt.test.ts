import { afterEach, describe, expect, it, vi } from 'vitest';

// The belt switch: VITE_BELT alone turns it on (the live, staging and app builds). No address or storage switch.
const load = async (search: string, storage: Pick<Storage, 'getItem' | 'setItem'>) => {
  vi.resetModules();
  vi.stubGlobal('window', {});
  vi.stubGlobal('location', { search });
  vi.stubGlobal('localStorage', storage);
  return (await import('./DayBoard')).BELT;
};
const untouched = { getItem: () => { throw new Error('read'); }, setItem: () => { throw new Error('written'); } };
/** Working storage that remembers every touch. */
const watched = () => {
  const m = new Map<string, string>();
  const touched: string[] = [];
  return { touched, getItem: (k: string) => (touched.push(k), m.get(k) ?? null), setItem: (k: string, v: string) => (touched.push(k), void m.set(k, v)) };
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('BELT', () => {
  it('stays off with ?belt=1 in a build without VITE_BELT, and never touches storage', async () => {
    vi.stubEnv('VITE_BELT', '');
    const storage = watched();
    expect(await load('?belt=1', storage)).toBe(false);
    expect(storage.touched).toEqual([]);
  });
  it('stays off without VITE_BELT', async () => {
    vi.stubEnv('VITE_BELT', '');
    expect(await load('', untouched)).toBe(false);
  });
  it('is on from VITE_BELT without reading storage', async () => {
    vi.stubEnv('VITE_BELT', '1');
    expect(await load('', untouched)).toBe(true);
  });
});
