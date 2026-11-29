import { useSyncExternalStore } from 'react';
import type { ThemeName } from '../styles/palette';

const readTheme = (): ThemeName => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

const subscribe = (fn: () => void) => {
  const observer = new MutationObserver(fn);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
};

/** The theme on `<html>`. Re-renders when it changes, so anything that reads a theme-dependent ink at render stays current. */
export function useDomTheme(): ThemeName {
  return useSyncExternalStore(subscribe, readTheme, () => 'light' as const);
}
