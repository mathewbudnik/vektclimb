import { afterEach, describe, expect, it, vi } from 'vitest';
import { mapFirstOn } from './mapFirst';

function stub(search: string, stored: Record<string, string> = {}, broken = false) {
  const store = { ...stored };
  vi.stubGlobal('window', {
    location: { search },
    localStorage: {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        if (broken) throw new Error('storage off');
        store[k] = v;
      },
      removeItem: (k: string) => void delete store[k],
    },
  });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('the map-first switch', () => {
  it('is off with nothing set', () => {
    stub('');
    expect(mapFirstOn()).toBe(false);
  });
  it('turns on with ?mapfirst=1 and stays on after navigation (no query)', () => {
    const store = stub('?mapfirst=1');
    expect(mapFirstOn()).toBe(true);
    expect(store['vekt.mapfirst']).toBe('1');
    stub('?view=individual', store);
    expect(mapFirstOn()).toBe(true);
  });
  it('?mapfirst=0 turns it off and keeps it off after navigation', () => {
    const store = stub('?mapfirst=0', { 'vekt.mapfirst': '1' });
    expect(mapFirstOn()).toBe(false);
    expect(store['vekt.mapfirst']).toBe('0');
    stub('', store);
    expect(mapFirstOn()).toBe(false);
  });
  it('starts on with nothing stored in a build made with VITE_MAPFIRST_DEFAULT=1', () => {
    vi.stubEnv('VITE_MAPFIRST_DEFAULT', '1');
    stub('');
    expect(mapFirstOn()).toBe(true);
  });
  it('a stored ?mapfirst=0 beats the build default', () => {
    vi.stubEnv('VITE_MAPFIRST_DEFAULT', '1');
    stub('', { 'vekt.mapfirst': '0' });
    expect(mapFirstOn()).toBe(false);
  });
  it('reads the stored value alone', () => {
    stub('', { 'vekt.mapfirst': '1' });
    expect(mapFirstOn()).toBe(true);
  });
  it('still follows the link when storage is off', () => {
    stub('?mapfirst=1', {}, true);
    expect(mapFirstOn()).toBe(true);
  });
});
