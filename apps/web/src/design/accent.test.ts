import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCENT_KEY, readAccent } from './accent';

afterEach(() => vi.unstubAllGlobals());

describe('readAccent', () => {
  it('is Indigo when nothing is saved, the value is junk, or storage throws', () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    expect(readAccent()).toBe('indigo');
    vi.stubGlobal('localStorage', { getItem: () => 'teal' });
    expect(readAccent()).toBe('indigo');
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(readAccent()).toBe('indigo');
  });
  it('reads a saved Momentum choice from its key', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === ACCENT_KEY ? 'momentum-soft' : null) });
    expect(readAccent()).toBe('momentum-soft');
  });
});
