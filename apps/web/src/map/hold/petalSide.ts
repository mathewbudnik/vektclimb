// Which side of the climb the hold menu opens on: a phone setting, kept on the device. Same store pattern as
// design/themeMode.ts so Settings and the map see one value.
import { useSyncExternalStore } from 'react';
import type { Side } from './petalLayout';

export type PetalSide = 'right' | 'left';
export const PETAL_SIDE_KEY = 'vekt.petalSide';

/** The saved choice. Storage can be blocked or hold junk: both read as "right". */
export function readPetalSide(): PetalSide {
  try {
    return localStorage.getItem(PETAL_SIDE_KEY) === 'left' ? 'left' : 'right';
  } catch {
    return 'right';
  }
}

let memory: PetalSide | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const snapshot = (): PetalSide => (memory ??= readPetalSide());
const setSide = (s: PetalSide) => {
  memory = s;
  try {
    localStorage.setItem(PETAL_SIDE_KEY, s);
  } catch {
    /* private mode or full storage: the choice lasts until reload */
  }
  listeners.forEach((fn) => fn());
};

export function usePetalSide(): [PetalSide, (s: PetalSide) => void] {
  const side = useSyncExternalStore(subscribe, snapshot, () => 'right' as const);
  return [side, setSide];
}

export const sideOf = (s: PetalSide): Side => (s === 'left' ? -1 : 1);
