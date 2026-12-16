import { afterEach, describe, expect, it, vi } from 'vitest';
import { PARKED, extrasOn } from './parked';

function stub(search: string, stored: Record<string, string> = {}) {
  const store = { ...stored };
  vi.stubGlobal('window', {
    location: { search },
    localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) },
  });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('the switch for crews, divisions and the feed', () => {
  it('is paused with nothing set', () => {
    stub('');
    expect(extrasOn()).toBe(false);
    expect([PARKED.crews, PARKED.divisions, PARKED.feed]).toEqual([true, true, true]);
  });
  it('?extras=1 brings them back and is remembered; ?extras=0 pauses them again', () => {
    const store = stub('?extras=1');
    expect(extrasOn()).toBe(true);
    expect(PARKED.feed).toBe(false);
    expect(store['vekt.extras']).toBe('1');
    stub('', store);
    expect(extrasOn()).toBe(true);
    stub('?extras=0', store);
    expect(extrasOn()).toBe(false);
  });
  it('a build made with VITE_EXTRAS_DEFAULT=1 starts with them on', () => {
    vi.stubEnv('VITE_EXTRAS_DEFAULT', '1');
    stub('');
    expect(extrasOn()).toBe(true);
  });
  it('trophies and the FA naming stay parked whatever the switch says', () => {
    stub('?extras=1');
    expect([PARKED.trophies, PARKED.faNaming]).toEqual([true, true]);
  });
});
