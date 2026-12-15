// Press and hold a wall on the map-first map: its zone card opens out of what was held (lab/halftone-map/R7.tsx
// useZoneHold, round 8 and 9: the hold is on the zone, a drag that starts there still pans, moving cancels it).
// The map's elements belong to the renderer, so this listens on the document instead of putting handlers on them.
// A climb mark is left alone: holding one is the quick log's flick.
import { useEffect, useRef } from 'react';
import { haptics } from '../design/haptics';
import { HOLD_MS } from '../design/press';

/** A press that moves this far is a pan, not a hold (R7). */
const SLOP = 8;

/** The wall a press on the map-first map holds: a wall's name or count, or the wall itself. Null for anything else. */
export function heldWall(el: Element | null): { wallId: string; anchor: Element } | null {
  if (!el?.closest('[data-map-region]') || el.closest('[data-chip-wall], [data-chip-hit], button, a, input')) return null;
  const named = el.closest('[data-zoom-wall]');
  const id = named?.getAttribute('data-zoom-wall');
  if (named && id) return { wallId: id, anchor: named };
  const wall = el.closest('[data-wall-id]');
  const wallId = wall?.getAttribute('data-wall-id');
  return wall && wallId ? { wallId, anchor: wall } : null;
}

/**
 * `onHold(wallId, anchor)` once a press has stayed put for the kit's hold time. The camera is then told the press was
 * cancelled, so lifting the finger is not also a tap (no zoom, no wall opening under the card).
 */
export function useZoneHold(onHold: (wallId: string, anchor: DOMRect) => void, enabled = true) {
  const hold = useRef(onHold);
  hold.current = onHold;
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pointer = -1;
    let start: [number, number] = [0, 0];
    const clear = () => {
      clearTimeout(timer);
      timer = undefined;
      pointer = -1;
    };
    const down = (e: PointerEvent) => {
      clear();
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const target = e.target as Element | null;
      const held = heldWall(target);
      if (!held || !target) return;
      pointer = e.pointerId;
      start = [e.clientX, e.clientY];
      const { pointerId, pointerType } = e;
      timer = setTimeout(() => {
        clear();
        haptics.selectionChanged();
        // A label redrawn meanwhile is no longer in the page: the map itself takes the cancel then.
        const at = target.isConnected ? target : target.ownerDocument.querySelector('[data-map-viewport]');
        at?.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId, pointerType, isPrimary: true }));
        hold.current(held.wallId, held.anchor.getBoundingClientRect());
      }, HOLD_MS);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId === pointer && Math.hypot(e.clientX - start[0], e.clientY - start[1]) >= SLOP) clear();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === pointer) clear();
    };
    // Capture: the map's own handlers stop some presses from bubbling, and this must see the press first anyway.
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    return () => {
      clear();
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
    };
  }, [enabled]);
}
