import { useSyncExternalStore } from 'react';

/**
 * Beta accent themes (owner, 2026-12-13): the two Momentum oranges are a trial. Pink is the default since 2026-12-18
 * (owner 12-17: "pink replaces electric indigo everywhere"); Indigo, the old default, stays a choice for now.
 * The colours are the `[data-accent]` blocks in styles/tokens.css; this file only stores the choice.
 * Storage: a saved "indigo" was the old default (nobody picked it on purpose before pink existed), so it reads as Pink;
 * picking Indigo now saves "indigo-v2".
 */
export type Accent = 'pink' | 'indigo' | 'momentum' | 'momentum-soft';
export const ACCENT_KEY = 'vekt.accent';
export const ACCENTS: { accent: Accent; label: string }[] = [
  { accent: 'pink', label: 'Pink' },
  { accent: 'indigo', label: 'Indigo' },
  { accent: 'momentum', label: 'Momentum' },
  { accent: 'momentum-soft', label: 'Soft' },
];

/** The saved choice. Storage can be blocked or hold junk: both read as Pink. Keep in step with the script in index.html. */
export function readAccent(): Accent {
  try {
    const v = localStorage.getItem(ACCENT_KEY);
    return v === 'momentum' || v === 'momentum-soft' ? v : v === 'indigo-v2' ? 'indigo' : 'pink';
  } catch {
    return 'pink';
  }
}

/** Paint it: Pink is no attribute at all, so the default CSS is untouched. */
export function applyAccent(a: Accent): void {
  if (a === 'pink') delete document.documentElement.dataset.accent;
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
    localStorage.setItem(ACCENT_KEY, a === 'indigo' ? 'indigo-v2' : a);
  } catch {
    /* private mode or full storage: the choice lasts until reload */
  }
  applyAccent(a);
  listeners.forEach((fn) => fn());
};

export function useAccent(): [Accent, (a: Accent) => void] {
  const accent = useSyncExternalStore(subscribe, snapshot, () => 'pink' as const);
  return [accent, setAccent];
}
