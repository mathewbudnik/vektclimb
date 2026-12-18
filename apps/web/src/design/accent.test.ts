import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCENT_KEY, readAccent } from './accent';

afterEach(() => vi.unstubAllGlobals());

describe('readAccent', () => {
  it('is Pink when nothing is saved, the value is junk, or storage throws', () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    expect(readAccent()).toBe('pink');
    vi.stubGlobal('localStorage', { getItem: () => 'teal' });
    expect(readAccent()).toBe('pink');
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(readAccent()).toBe('pink');
  });
  it('reads the old default "indigo" as Pink, and Indigo picked since as Indigo', () => {
    vi.stubGlobal('localStorage', { getItem: () => 'indigo' });
    expect(readAccent()).toBe('pink');
    vi.stubGlobal('localStorage', { getItem: () => 'indigo-v2' });
    expect(readAccent()).toBe('indigo');
  });
  it('reads a saved Momentum choice from its key', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === ACCENT_KEY ? 'momentum-soft' : null) });
    expect(readAccent()).toBe('momentum-soft');
  });
});
