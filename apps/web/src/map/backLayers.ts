// Back steps out of the map's layers one at a time (owner 2026-12-11: "pressing back clears it"): a focused climb
// first, then the wall's sheet, then the page. Each layer that opens adds a history entry at the same address; the
// phone's Back (or the browser's) pops it and the layer closes. A layer closed by hand (×, a tap off, Escape) takes
// its own entry back off, so Back never lands on a layer that is already gone.
// A sheet's pushed pages are layers too (D21): each entry keeps the pages open at it, so a sheet drawn again on one of
// its entries (Back from a climb opened off a pushed page) opens on those pages. A sheet that is closing (its address
// is gone) leaves its pages and the history alone. A page the address itself opens (/lists/$id, /settings/delete) is the
// sheet's first page and has no entry of its own: one Back from the link closes the sheet to the map.
import { useRouter, useRouterState, type RouterHistory } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';

const INDEX = '__TSR_index';
const KEY = 'vektPages';
const indexOf = (state: unknown): number => Number((state as Record<string, unknown> | undefined)?.[INDEX] ?? 0);

/**
 * What a sheet's layer entry keeps: whose it is, the key of the entry under the layers, each layer's index, the pages
 * (the ones the address opened first), and how many of them the address opened.
 */
type Kept = { path: string; base?: string; at: number[]; pages: unknown[]; opened?: number };
type History = Pick<RouterHistory, 'location' | 'push' | 'go' | 'flush'>;

/** The kept pages of the entry history is on, only when it is a layer entry of the sheet at `path` (not a copy of one). */
function keptOf(state: unknown, path: string | null): Kept | null {
  const k = (state as Record<string, unknown> | undefined)?.[KEY] as Kept | undefined;
  return path !== null && k?.path === path && k.at.at(-1) === indexOf(state) ? k : null;
}

/** The pages pushed over a sheet's root, kept in the entry history is on; null when it is not one of that sheet's. */
export function keptPages<P>(state: unknown, path: string): P[] | null {
  return (keptOf(state, path)?.pages as P[] | undefined) ?? null;
}

/** The key of the sheet's own entry, the same on every layer entry over it (a #rate there is one event, not one a page). */
export function baseKey(state: unknown): string | undefined {
  const k = (state as Record<string, unknown> | undefined)?.[KEY] as Kept | undefined;
  if (k && k.at.at(-1) === indexOf(state)) return k.base;
  return (state as { __TSR_key?: string; key?: string } | undefined)?.__TSR_key ?? (state as { key?: string } | undefined)?.key;
}

/** The history index of each layer's entry, bottom first: the ones the entry history is on kept for this sheet, or none. */
export function startLayers(h: Pick<History, 'location'>, path: string | null): number[] {
  return [...(keptOf(h.location.state, path)?.at ?? [])];
}

/** History moved to `at`: drops the layers above it from `stack` and says how many Back closed. Off the sheet's address, none. */
export function layersMoved(stack: number[], at: number, path: string | null, pathname: string): number {
  if (path !== null && pathname !== path) return 0;
  let n = 0;
  while (stack.length > 0 && at < stack[stack.length - 1]!) {
    stack.pop();
    n++;
  }
  return n;
}

/**
 * Pushes an entry for each layer opened, or steps back over the entries of the ones closed. `pages`: the pages open,
 * the first `opened` of them opened by the address (no entry of their own; `level` counts only the ones after).
 */
export function syncLayers(h: History, stack: number[], level: number, path: string | null, pages: readonly unknown[] = [], opened = 0): void {
  if (path !== null && h.location.pathname !== path) return;
  while (stack.length < level) {
    const state = h.location.state as unknown as Record<string, unknown>;
    const n = stack.length + 1;
    const at = [...stack, indexOf(state) + 1];
    const extra = path === null ? { vektLayer: n } : { [KEY]: { path, base: baseKey(state), at, pages: pages.slice(0, opened + n), opened } satisfies Kept };
    h.push(h.location.href, { ...state, ...extra } as never);
    // The router batches pushes made in one tick into one browser entry: write each one out now, so every layer
    // gets its own Back.
    h.flush();
    stack.push(indexOf(h.location.state));
  }
  if (stack.length > level) {
    const extra = stack.length - level;
    const top = stack[stack.length - 1]!;
    stack.length = level;
    // Only step back over entries that are still ours and still on top.
    if (indexOf(h.location.state) === top) h.go(-extra);
  }
}

/**
 * `level`: how many layers are open now. `onPop(n)`: Back closed the top `n` of them. `pages` (a sheet's pushed pages,
 * `level` of them): each entry keeps them, the hook starts on the ones kept at the entry it mounts on (read them with
 * keptPages), and it does nothing once the sheet's address is gone. `opened`: how many of `pages` the address opened
 * the sheet on; they get no entry, until the sheet goes back below them.
 */
export function useBackLayers(level: number, onPop: (n: number) => void, pages?: readonly unknown[], opened = 0) {
  const router = useRouter();
  const h = router.history;
  const [path] = useState(() => (pages ? h.location.pathname : null));
  /** The history index of each layer's entry, bottom first. */
  const stack = useRef<number[] | null>(null);
  stack.current ??= startLayers(h, path);
  /** The pages under the first layer entry: the address's, as kept at the entry it mounts on, else `opened`. */
  const first = useRef<number | null>(null);
  first.current ??= path === null ? 0 : stack.current.length > 0 ? (keptOf(h.location.state, path)?.opened ?? 0) : opened;
  const pop = useRef(onPop);
  pop.current = onPop;
  const kept = useRef(pages);
  kept.current = pages;
  const at = useRouterState({ select: (s) => indexOf(s.location.state) });
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // Back (or anything else that went below a layer's entry) closes that layer.
  useEffect(() => {
    // The history's own pathname, as `path` is: the router's may be decoded differently. And its own index, not the
    // one this draw read: an effect run again on mount (StrictMode) comes after the sheet has pushed its pages' entries,
    // and the index from before them would read as a Back over each.
    const n = layersMoved(stack.current!, indexOf(h.location.state), path, h.location.pathname);
    if (n > 0) pop.current(n);
  }, [at, pathname, path, h]);

  useEffect(() => {
    // Back inside the sheet off the address's page: a page pushed after that is a layer like any other.
    first.current = Math.min(first.current!, level);
    syncLayers(h, stack.current!, level - first.current, path, kept.current, first.current);
  }, [level, h, path]);
}
