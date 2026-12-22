import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCENT_KEY, clearOldAccent } from './accent';

afterEach(() => vi.unstubAllGlobals());

describe('clearOldAccent', () => {
  it('drops the saved choice and the attribute on <html>', () => {
    const removed: string[] = [];
    const dataset: Record<string, string> = { accent: 'momentum' };
    vi.stubGlobal('localStorage', { removeItem: (k: string) => removed.push(k) });
    vi.stubGlobal('document', { documentElement: { dataset } });
    clearOldAccent();
    expect(removed).toEqual([ACCENT_KEY]);
    expect(dataset.accent).toBeUndefined();
  });
  it('still drops the attribute when storage throws', () => {
    const dataset: Record<string, string> = { accent: 'momentum-soft' };
    vi.stubGlobal('localStorage', { removeItem: () => { throw new Error('blocked'); } });
    vi.stubGlobal('document', { documentElement: { dataset } });
    expect(() => clearOldAccent()).not.toThrow();
    expect(dataset.accent).toBeUndefined();
  });
});
