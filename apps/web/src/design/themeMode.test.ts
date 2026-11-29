import { afterEach, describe, expect, it, vi } from 'vitest';
import { readMode, resolveTheme, saveMode } from './themeMode';

afterEach(() => vi.unstubAllGlobals());

const stubStorage = (storage: Partial<Storage>) => vi.stubGlobal('localStorage', storage);

describe('resolveTheme', () => {
  it('system follows the phone', () => {
    expect(resolveTheme('system', true, '/')).toBe('dark');
    expect(resolveTheme('system', false, '/')).toBe('light');
  });
  it('a chosen mode beats the phone', () => {
    expect(resolveTheme('light', true, '/')).toBe('light');
    expect(resolveTheme('dark', false, '/')).toBe('dark');
  });
  it('the TV is always dark', () => {
    expect(resolveTheme('light', false, '/tv/sst')).toBe('dark');
    expect(resolveTheme('light', false, '/tv')).toBe('dark');
    expect(resolveTheme('light', false, '/tvx')).toBe('light');
  });
});

describe('readMode and saveMode', () => {
  it('fall back to system when storage throws', () => {
    stubStorage({ getItem: () => { throw new Error('blocked'); } });
    expect(readMode()).toBe('system');
  });
  it('treats junk as system', () => {
    stubStorage({ getItem: () => 'blue' });
    expect(readMode()).toBe('system');
  });
  it('reads a saved mode', () => {
    stubStorage({ getItem: () => 'dark' });
    expect(readMode()).toBe('dark');
  });
  it('saveMode does not throw when storage does', () => {
    stubStorage({ setItem: () => { throw new Error('full'); } });
    expect(() => saveMode('dark')).not.toThrow();
  });
});
