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
import { playFrames, watchFlight, type Flight } from './interruptible';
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
/** Surfaces on the move: how deep each will be at any time. */
const moving = new Map<object, Flight>();
const listeners = new Set<() => void>();

/** The deepest surface open now, 0 if none. */
export const deepest = (): number => Math.max(0, ...layers.values());

export function setDepth(key: object, d: number): void {
  const had = layers.get(key) ?? 0;
  if (d > 0) layers.set(key, d);
  else layers.delete(key);
  if (had !== d) listeners.forEach((fn) => fn());
}

/** The surface is off on a move (null: it has ended, at depth `d`). */
function setMove(key: object, flight: Flight | null, d: number): void {
  if (flight) moving.set(key, flight);
  else moving.delete(key);
  if (d > 0) layers.set(key, d);
  else layers.delete(key);
  listeners.forEach((fn) => fn());
}

/** The deepest surface at time `t` (ms), moves included. */
const deepestAt = (t: number): number => {
  let d = 0;
  for (const [key, still] of layers) if (!moving.has(key)) d = Math.max(d, still);
  for (const f of moving.values()) d = Math.max(d, f.at(t));
  return d;
};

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
    let flying = false;
    const offFlight = watchFlight(value, (f) => {
      flying = f !== null;
      setMove(key, f && { ...f, at: (t) => map.current(f.at(t)) }, map.current(value.get()));
    });
    const off = value.on('change', (v) => flying || put(v));
    return () => {
      off();
      offFlight();
      setMove(key, null, 0);
    };
  }, [value]);
}

/** A sheet's depth from its offset now (reads the window's height and width). */
export const sheetDepthNow = (offset: number): number => (typeof window === 'undefined' ? 0 : sheetDepth(offset, window.innerHeight, isWide()));

/**
 * Applies the deepest open surface to the screen behind: `region` is scaled back, `dim` (an empty layer over it, under
 * the controls) is faded in. A drag writes the styles straight to the elements, so it re-renders nothing; a surface that
 * springs plays them as one compositor animation each, in step with its own (design/interruptible.ts playFrames).
 */
export function useBackdropDepth(region: RefObject<HTMLElement | null>, dim: RefObject<HTMLElement | null>, reduced: boolean): void {
  useEffect(() => {
    let playing: (Animation | null)[] = [];
    const pushed = (d: number) => {
      const { scale } = backdropFor(d, reduced);
      return scale < 1 ? `scale(${scale})` : 'none';
    };
    const shade = (d: number) => String(backdropFor(d, reduced).dim);
    const apply = () => {
      const before = playing;
      playing = [];
      if (moving.size) {
        const from = performance.now();
        const until = Math.max(...[...moving.values()].map((f) => f.until));
        if (region.current && !reduced) playing.push(playFrames(region.current, from, until, (t) => ({ transform: pushed(deepestAt(t)) })));
        if (dim.current) playing.push(playFrames(dim.current, from, until, (t) => ({ opacity: shade(deepestAt(t)) })));
      } else {
        const d = deepest();
        if (region.current) region.current.style.transform = d > 0 ? pushed(d) : '';
        if (dim.current) dim.current.style.opacity = shade(d);
      }
      before.forEach((a) => a?.cancel());
    };
    apply();
    const off = subscribeDepth(apply);
    return () => {
      off();
      playing.forEach((a) => a?.cancel());
    };
  }, [region, dim, reduced]);
}
