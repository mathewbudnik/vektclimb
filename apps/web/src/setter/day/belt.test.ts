import { afterEach, describe, expect, it, vi } from 'vitest';

// The belt switch: VITE_BELT turns it on in the live and app builds; a build without it (staging) takes ?belt=1.
const load = async (search: string, storage: Pick<Storage, 'getItem' | 'setItem'>) => {
  vi.resetModules();
  vi.stubGlobal('window', {});
  vi.stubGlobal('location', { search });
  vi.stubGlobal('localStorage', storage);
  return (await import('./DayBoard')).BELT;
};
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('BELT', () => {
  it('is on with ?belt=1 in a build without VITE_BELT', async () => {
    vi.stubEnv('VITE_BELT', '');
    vi.stubEnv('DEV', false);
    expect(await load('?belt=1', memory())).toBe(true);
  });
  it('stays off without the switch', async () => {
    vi.stubEnv('VITE_BELT', '');
    expect(await load('', memory())).toBe(false);
  });
  it('stays off when storage is blocked', async () => {
    vi.stubEnv('VITE_BELT', '');
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(await load('?belt=1', blocked)).toBe(false);
  });
  it('is on from VITE_BELT without reading storage', async () => {
    vi.stubEnv('VITE_BELT', '1');
    const blocked = { getItem: () => { throw new Error('read'); }, setItem: () => { throw new Error('written'); } };
    expect(await load('?belt=1', blocked)).toBe(true);
  });
});
