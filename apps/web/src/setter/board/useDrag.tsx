// Press-and-drag for the board's chips, with Pointer Events. A press that holds 250 ms (or a mouse or pen that moves 8 px) starts the
// drag, so a tap still opens the climb and a finger that scrolls never drags. Once it has started, the page does not scroll under
// the finger. Esc, or letting go off any target, cancels. Targets are elements marked `data-drop="stretch:pos"` inside `scope`.
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { HOLD_MS, MOVE_PX, startsOnMove, type DragSource, type DropTarget } from './drag';

export const dropId = (t: DropTarget): string => `${t.stretch}:${t.pos}`;

const targetAt = (x: number, y: number, scope: string): DropTarget | null => {
  for (const el of document.elementsFromPoint(x, y)) {
    const spot = el.closest<HTMLElement>('[data-drop]');
    if (!spot || spot.closest<HTMLElement>('[data-wall]')?.dataset.wall !== scope) continue;
    const [stretch, pos] = (spot.dataset.drop ?? '').split(':').map(Number);
    if (Number.isInteger(stretch) && Number.isInteger(pos)) return { stretch: stretch!, pos: pos! };
  }
  return null;
};

type Opts = {
  /** The wall the drag belongs to: only `data-drop` targets inside `data-wall={scope}` count. */
  scope: string;
  /** Whether dropping here would do something; only then is the target ringed. */
  canDrop: (src: DragSource, dst: DropTarget) => boolean;
  /** Let go over a target, or null off any. */
  onDrop: (src: DragSource, dst: DropTarget | null) => void;
  /** What follows the pointer. */
  renderGhost: (src: DragSource) => ReactNode;
};

export type DragHandlers = HTMLAttributes<HTMLElement> & { 'data-drag': DragSource['kind'] };

type Live = { src: DragSource; x: number; y: number; over: string | null };

export function useDrag(opts: Opts): {
  bind: (src: DragSource) => DragHandlers;
  ghost: ReactNode;
  overId: string | null;
  swallowClickCapture: (e: { preventDefault: () => void; stopPropagation: () => void }) => void;
  clearSwallow: () => void;
} {
  const [live, setLive] = useState<Live | null>(null);
  const latest = useRef(opts);
  latest.current = opts;
  const stop = useRef<() => void>(() => undefined);
  const justDragged = useRef(false);
  useEffect(() => () => stop.current(), []);
  const swallowClick = () => {
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 400); // a slow machine can deliver the click late; a new press clears it sooner
  };

  /** Put on a stable ancestor of the chips (a chip loses its handlers while the board is busy): the click that follows letting go of a drag is not a tap. */
  const swallowClickCapture = (e: { preventDefault: () => void; stopPropagation: () => void }) => {
    if (!justDragged.current) return;
    e.preventDefault();
    e.stopPropagation();
  };
  /** Put beside it: any new press ends the swallow, so a button tapped after a drag still works. */
  const clearSwallow = () => {
    justDragged.current = false;
  };

  const bind = (src: DragSource): DragHandlers => ({
    'data-drag': src.kind,
    draggable: false,
    style: { WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' },
    onContextMenu: (e) => e.preventDefault(), // a long press on a phone would open the menu instead
    onPointerDown: (e) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      justDragged.current = false;
      stop.current();
      const el = e.currentTarget;
      const { pointerId, pointerType, clientX: x0, clientY: y0 } = e;
      let started = false;
      let moved = false; // went 8 px or more from where it was pressed: a held press that never moved is a slow tap
      let last = { x: x0, y: y0 };
      const at = (x: number, y: number): Live => {
        const dst = targetAt(x, y, latest.current.scope);
        return { src, x, y, over: dst && latest.current.canDrop(src, dst) ? dropId(dst) : null };
      };
      const begin = () => {
        started = true;
        try {
          el.setPointerCapture(pointerId);
        } catch {
          /* the element went away: the window listeners still follow the pointer */
        }
        setLive(at(last.x, last.y));
      };
      const hold = setTimeout(begin, HOLD_MS);
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        last = { x: ev.clientX, y: ev.clientY };
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) >= MOVE_PX) moved = true;
        if (started) return setLive(at(ev.clientX, ev.clientY));
        // Moving before the hold: a mouse starts the drag, a finger was scrolling (or just shifting), so the press is let go.
        const far = Math.hypot(ev.clientX - x0, ev.clientY - y0);
        if (startsOnMove(pointerType, far)) {
          clearTimeout(hold);
          begin();
        } else if (pointerType === 'touch' && far >= 8) done();
      };
      // Once dragging, a touch move must not scroll the page. It only works if the browser has not begun scrolling, hence the hold first.
      const block = (ev: TouchEvent) => {
        if (started && ev.cancelable) ev.preventDefault();
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const was = started && moved;
        const dst = was ? targetAt(ev.clientX, ev.clientY, latest.current.scope) : null;
        done();
        if (!was) return;
        swallowClick();
        latest.current.onDrop(src, dst);
      };
      const cancel = (ev: PointerEvent) => ev.pointerId === pointerId && done();
      const key = (ev: KeyboardEvent) => {
        if (ev.key !== 'Escape') return;
        // the release that follows must not count as a tap on the chip
        if (started && moved) window.addEventListener('pointerup', swallowClick, { once: true });
        done();
      };
      function done() {
        clearTimeout(hold);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        window.removeEventListener('keydown', key);
        window.removeEventListener('touchmove', block);
        try {
          el.releasePointerCapture(pointerId);
        } catch {
          /* already released */
        }
        stop.current = () => undefined;
        setLive(null);
      }
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      window.addEventListener('keydown', key);
      window.addEventListener('touchmove', block, { passive: false });
      stop.current = done;
    },
  });

  const ghost = live && (
    // Solid and lifted, so it reads as picked up: the chip's own face is see-through, and its words ran into the chip under it (owner 2026-12-15).
    <div className="pointer-events-none fixed z-50 rounded-[10px] bg-[#2B2B31] shadow-[0_14px_30px_rgb(0_0_0/0.6),0_0_0_1px_rgb(255_255_255/0.14)]" style={{ left: live.x, top: live.y, transform: 'translate(-50%, -60%) scale(1.06)' }} aria-hidden="true">
      {opts.renderGhost(live.src)}
    </div>
  );
  return { bind, ghost, overId: live?.over ?? null, swallowClickCapture, clearSwallow };
}
