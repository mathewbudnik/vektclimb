// Rule 3 of docs/plan/apple-motion-rules.md (owner 2026-12-16): depth. Menus float above the content, not inside it; the
// bigger the surface, the deeper its shadow (the --elev-* tokens in styles/tokens.css: controls 1, menus and cards 2,
// sheets 3); while a menu or sheet is up, what is behind is dimmed and pushed back a little.
//
// Each open menu or sheet reports how deep it is, 0 to 1 (useDepthLayer, fed by its own open spring or its height, so
// the backdrop moves with it and turns round with it). The screen behind applies the deepest one (useBackdropDepth):
// at 1 it is scaled to 0.95 and covered by 45% black. Menus and cards count MENU_DEPTH. A sheet counts by its height,
// 0 at its smallest and 1 at full, so the map under a small or half sheet stays nearly as it was and can still be
// used; on a wide screen the sheet is a side panel beside the map and counts 0.
import type { MotionValue } from 'motion/react';
import { useEffect, useRef, type RefObject } from 'react';
import { detentOffset } from './sheetDetents';

/** How deep a menu or card sits. */
export const MENU_DEPTH = 0.5;
/** Scale lost by the screen behind at depth 1. */
export const PUSH_BACK = 0.05;
/** Black over the screen behind at depth 1. */
export const DIM = 0.45;

/** Wide screens show sheets as a side panel (sheetKit's lg: classes). */
const WIDE = '(min-width: 1024px)';
let wideQuery: MediaQueryList | null = null;
const isWide = () => typeof window !== 'undefined' && (wideQuery ??= window.matchMedia(WIDE)).matches;

/** A sheet `offset` px down from fully open: 0 at its smallest height (or lower), 1 at full; 0 beside a wide map. */
export function sheetDepth(offset: number, vh: number, wide: boolean): number {
  if (wide) return 0;
  const small = detentOffset('small', vh);
  return Math.min(1, Math.max(0, (small - offset) / small));
}

/** What depth `d` does to the screen behind. Reduced motion keeps the dim and drops the scale. */
export const backdropFor = (d: number, reduced: boolean): { scale: number; dim: number } => ({ scale: reduced ? 1 : 1 - PUSH_BACK * d, dim: DIM * d });

// ----- the store: one number per open surface -----

const layers = new Map<object, number>();
const listeners = new Set<() => void>();

/** The deepest surface open now, 0 if none. */
export const deepest = (): number => Math.max(0, ...layers.values());

export function setDepth(key: object, d: number): void {
  const had = layers.get(key) ?? 0;
  if (d > 0) layers.set(key, d);
  else layers.delete(key);
  if (had !== d) listeners.forEach((fn) => fn());
}

export function subscribeDepth(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** Reports a surface's depth while it is mounted: `toDepth` of `value` on every change (a sheet's y, a menu's progress). */
export function useDepthLayer(value: MotionValue<number>, toDepth: (v: number) => number): void {
  const map = useRef(toDepth);
  map.current = toDepth;
  useEffect(() => {
    const key = {};
    const put = (v: number) => setDepth(key, map.current(v));
    put(value.get());
    const off = value.on('change', put);
    return () => {
      off();
      setDepth(key, 0);
    };
  }, [value]);
}

/** A sheet's depth from its offset now (reads the window's height and width). */
export const sheetDepthNow = (offset: number): number => (typeof window === 'undefined' ? 0 : sheetDepth(offset, window.innerHeight, isWide()));

/**
 * Applies the deepest open surface to the screen behind: `region` is scaled back, `dim` (an empty layer over it, under
 * the controls) is faded in. Styles are written straight to the elements, so a sheet drag re-renders nothing.
 */
export function useBackdropDepth(region: RefObject<HTMLElement | null>, dim: RefObject<HTMLElement | null>, reduced: boolean): void {
  useEffect(() => {
    const apply = () => {
      const d = deepest();
      const { scale, dim: shade } = backdropFor(d, reduced);
      const r = region.current;
      if (r) {
        r.style.transform = scale < 1 ? `scale(${scale})` : '';
        r.style.willChange = d > 0 && !reduced ? 'transform' : '';
      }
      if (dim.current) dim.current.style.opacity = String(shade);
    };
    apply();
    return subscribeDepth(apply);
  }, [region, dim, reduced]);
}
