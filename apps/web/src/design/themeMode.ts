import { useSyncExternalStore } from 'react';
import type { ThemeName } from '../styles/palette';

export type ThemeMode = 'system' | 'light' | 'dark';
export const THEME_KEY = 'vekt.theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** The saved choice. Storage can be blocked or hold junk: both read as "system". */
export function readMode(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function saveMode(m: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, m);
  } catch {
    /* private mode or full storage: the choice lasts until reload */
  }
}

/** The wall display is always dark. Keep in step with the script in index.html. */
export function resolveTheme(mode: ThemeMode, prefersDark: boolean, pathname: string): ThemeName {
  if (pathname === '/tv' || pathname.startsWith('/tv/')) return 'dark';
  if (mode === 'system') return prefersDark ? 'dark' : 'light';
  return mode;
}

// One shared store, so Settings and the Shell see the same mode at once.
let memory: ThemeMode | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const snapshot = (): ThemeMode => (memory ??= readMode());
const setMode = (m: ThemeMode) => {
  memory = m;
  saveMode(m);
  listeners.forEach((fn) => fn());
};

export function useThemeMode(): [ThemeMode, (m: ThemeMode) => void] {
  const mode = useSyncExternalStore(subscribe, snapshot, () => 'system' as const);
  return [mode, setMode];
}

const subscribeDark = (fn: () => void) => {
  const mq = window.matchMedia(DARK_QUERY);
  mq.addEventListener('change', fn);
  return () => mq.removeEventListener('change', fn);
};
const prefersDarkNow = () => window.matchMedia(DARK_QUERY).matches;

/** The theme to paint for this path: the chosen mode, following the phone while it is "system". */
export function useResolvedTheme(pathname: string): ThemeName {
  const [mode] = useThemeMode();
  const prefersDark = useSyncExternalStore(subscribeDark, prefersDarkNow, () => false);
  return resolveTheme(mode, prefersDark, pathname);
}
