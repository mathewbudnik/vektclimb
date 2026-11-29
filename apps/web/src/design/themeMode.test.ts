import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readMode, resolveTheme, saveMode, THEME_KEY, useThemeMode, type ThemeMode } from './themeMode';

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

describe('the setter from useThemeMode', () => {
  it('saves the mode and changes the resolved theme', () => {
    const store = new Map<string, string>();
    stubStorage({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) });
    let set: (m: ThemeMode) => void = () => {};
    renderToStaticMarkup(createElement(() => ((set = useThemeMode()[1]), null)));
    set('dark');
    expect(store.get(THEME_KEY)).toBe('dark');
    expect(resolveTheme(readMode(), false, '/')).toBe('dark');
    set('light');
    expect(store.get(THEME_KEY)).toBe('light');
    expect(resolveTheme(readMode(), true, '/')).toBe('light');
  });
  it('still applies for the session when storage throws', () => {
    stubStorage({ setItem: () => { throw new Error('blocked'); } });
    let set: (m: ThemeMode) => void = () => {};
    renderToStaticMarkup(createElement(() => ((set = useThemeMode()[1]), null)));
    expect(() => set('light')).not.toThrow();
  });
});
