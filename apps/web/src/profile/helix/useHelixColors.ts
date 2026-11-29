import { useSyncExternalStore } from 'react';
import type { ThemeName } from '../../styles/palette';
import { helixColors } from './model';

const readTheme = (): ThemeName => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

const subscribe = (fn: () => void) => {
  const observer = new MutationObserver(fn);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
};

/** The helix's ink and paper for the theme on `<html>`. Re-renders when the theme changes. */
export function useHelixColors(): { ink: string; paper: string } {
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'light' as const);
  return helixColors(theme);
}
