// Press-and-drag for the picked climb's dot on the wall drawing. It starts on a 250 ms hold or on a move of 8 px, a finger's
// too: the drawing takes every touch on it (touch-none, WallView3D), so a finger that moves first on the dot is dragging
// it, not scrolling the page (the board's rule, board/drag.ts, is for a list that scrolls). Pointer capture, Esc to
// cancel, and the click after a drag swallowed (400 ms, or until the next press). The dot follows the pointer; it is
// handed on once, on release.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { HOLD_MS, MOVE_PX } from '../board/drag';

type Pt = [number, number];

type Opts = {
  /** Turns a screen position into the spot it means (already snapped), or null when it means none. */
  spotAt: (clientX: number, clientY: number) => Pt | null;
  /** Let go after a drag. */
  onDrop: (spot: Pt) => void;
};

export function useDotDrag(opts: Opts): { spot: Pt | null; handle: { onPointerDown: (e: ReactPointerEvent<Element>) => void; onClickCapture: (e: { preventDefault: () => void; stopPropagation: () => void }) => void } } {
  const [spot, setSpot] = useState<Pt | null>(null);
  const latest = useRef(opts);
  latest.current = opts;
  const stop = useRef<() => void>(() => undefined);
  const justDragged = useRef(false);
  useEffect(() => () => stop.current(), []);
  const swallowClick = () => {
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 400);
  };

  const onPointerDown = (e: ReactPointerEvent<Element>) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    justDragged.current = false;
    stop.current();
    const el = e.currentTarget;
    const { pointerId, clientX: x0, clientY: y0 } = e;
    let started = false;
    let moved = false;
    const begin = () => {
      started = true;
      try {
        el.setPointerCapture(pointerId);
      } catch {
        /* the element went away: the window listeners still follow the pointer */
      }
    };
    const hold = setTimeout(begin, HOLD_MS);
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const far = Math.hypot(ev.clientX - x0, ev.clientY - y0);
      if (far >= MOVE_PX) moved = true;
      if (!started && far >= MOVE_PX) {
        clearTimeout(hold);
        begin();
      }
      if (started && moved) setSpot(latest.current.spotAt(ev.clientX, ev.clientY));
    };
    const block = (ev: TouchEvent) => {
      if (started && ev.cancelable) ev.preventDefault();
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const was = started && moved;
      const dst = was ? latest.current.spotAt(ev.clientX, ev.clientY) : null;
      done();
      if (!was) return;
      swallowClick();
      if (dst) latest.current.onDrop(dst);
    };
    const cancel = (ev: PointerEvent) => ev.pointerId === pointerId && done();
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      // Capture phase on window, so a sheet's own Esc listener on document never sees the press that cancelled the drag.
      if (started) ev.stopPropagation();
      if (started && moved) window.addEventListener('pointerup', swallowClick, { once: true });
      done();
    };
    function done() {
      clearTimeout(hold);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('touchmove', block);
      try {
        el.releasePointerCapture(pointerId);
      } catch {
        /* already released */
      }
      stop.current = () => undefined;
      setSpot(null);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key, true);
    window.addEventListener('touchmove', block, { passive: false });
    stop.current = done;
  };

  const onClickCapture = (e: { preventDefault: () => void; stopPropagation: () => void }) => {
    if (!justDragged.current) return;
    e.preventDefault();
    e.stopPropagation();
  };
  return { spot, handle: { onPointerDown, onClickCapture } };
}
