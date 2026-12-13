import { useSyncExternalStore } from 'react';

/**
 * Beta accent themes (owner, 2026-12-13): Indigo is VEKT's own, the two Momentum oranges are a trial.
 * The colours are the `[data-accent]` blocks in styles/tokens.css; this file only stores the choice.
 */
export type Accent = 'indigo' | 'momentum' | 'momentum-soft';
export const ACCENT_KEY = 'vekt.accent';
export const ACCENTS: { accent: Accent; label: string }[] = [
  { accent: 'indigo', label: 'Indigo' },
  { accent: 'momentum', label: 'Momentum' },
  { accent: 'momentum-soft', label: 'Soft' },
];

/** The saved choice. Storage can be blocked or hold junk: both read as Indigo. Keep in step with the script in index.html. */
export function readAccent(): Accent {
  try {
    const v = localStorage.getItem(ACCENT_KEY);
    return v === 'momentum' || v === 'momentum-soft' ? v : 'indigo';
  } catch {
    return 'indigo';
  }
}

/** Paint it: Indigo is no attribute at all, so the default CSS is untouched. */
export function applyAccent(a: Accent): void {
  if (a === 'indigo') delete document.documentElement.dataset.accent;
  else document.documentElement.dataset.accent = a;
}

let memory: Accent | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const snapshot = (): Accent => (memory ??= readAccent());
const setAccent = (a: Accent) => {
  memory = a;
  try {
    localStorage.setItem(ACCENT_KEY, a);
  } catch {
    /* private mode or full storage: the choice lasts until reload */
  }
  applyAccent(a);
  listeners.forEach((fn) => fn());
};

export function useAccent(): [Accent, (a: Accent) => void] {
  const accent = useSyncExternalStore(subscribe, snapshot, () => 'indigo' as const);
  return [accent, setAccent];
}
