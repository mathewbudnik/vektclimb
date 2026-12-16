// Hold a boulder on the map board and drag it onto another to swap them (round 4 A, r4/day.js). A press that stays put
// for the hold lifts the chip: it follows the finger, the map stops moving, and letting go on another chip swaps the two.
// A press that drifts past the slop first is the map's: it pans, and nothing lifts. A press let go before the hold is a
// tap. The decisions are pure (liftStep, liftTarget); the hook owns the timer, the pointer and the lifted chip's transform.
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { pressFeedback } from '../../design/haptics';

type Pt = [number, number];

/**
 * The chip a lifted boulder would land on: the nearest centre within max(30, 0.9 × its width) px of `from`. `self`'s
 * entry is its own place (where it sits un-lifted) and competes too: while that is the nearest, the answer is null, so
 * letting go where it was picked up swaps nothing.
 */
export function liftTarget(from: { x: number; y: number }, chips: { key: string; x: number; y: number; w: number }[], self: string): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const c of chips) {
    const d = Math.hypot(c.x - from.x, c.y - from.y);
    if (d < Math.max(30, 0.9 * c.w) && d < bestD) [best, bestD] = [c.key, d];
  }
  return best === self ? null : best;
}

export type LiftPhase = 'idle' | 'pending' | 'lifted';
export type LiftEvent =
  | { type: 'down' } // a press on a chip that can lift
  | { type: 'move'; dist: number } // px from where it went down
  | { type: 'timer' } // the hold went by
  | { type: 'up' }
  | { type: 'cancel' }; // pointercancel, or a second finger
/**
 * arm: start the hold timer. hold: a move within the slop, kept from the map. pan: past the slop, the press is the map's.
 * lift: the chip lifts. drag: it follows the finger, kept from the map. drop: let go while lifted. tap: let go before the
 * hold. disarm / putBack: the press ended with nothing done.
 */
export type LiftEffect = 'none' | 'arm' | 'hold' | 'pan' | 'lift' | 'drag' | 'drop' | 'tap' | 'disarm' | 'putBack';

export function liftStep(phase: LiftPhase, ev: LiftEvent, slop: number): { phase: LiftPhase; effect: LiftEffect } {
  switch (phase) {
    case 'idle':
      return ev.type === 'down' ? { phase: 'pending', effect: 'arm' } : { phase, effect: 'none' };
    case 'pending':
      if (ev.type === 'move') return ev.dist > slop ? { phase: 'idle', effect: 'pan' } : { phase, effect: 'hold' };
      if (ev.type === 'timer') return { phase: 'lifted', effect: 'lift' };
      if (ev.type === 'up') return { phase: 'idle', effect: 'tap' };
      if (ev.type === 'cancel') return { phase: 'idle', effect: 'disarm' };
      return { phase, effect: 'none' };
    case 'lifted':
      if (ev.type === 'move') return { phase, effect: 'drag' };
      if (ev.type === 'up') return { phase: 'idle', effect: 'drop' };
      if (ev.type === 'cancel') return { phase: 'idle', effect: 'putBack' };
      return { phase, effect: 'none' };
  }
}

/** Near the board's edge, this far in (px), a lifted chip slides the map along, this many px a frame. */
const EDGE = 36;
const EDGE_STEP = 7;
const LIFT_SCALE = 1.3;

type Options = {
  hold: number;
  slop: number;
  /** Chip `a` was let go on chip `b`. */
  onDrop(a: string, b: string): void;
  /** Whether chip `k` may lift now. */
  canLift?(k: string): boolean;
  /** Chip `k` lifted. */
  onLift?(k: string): void;
  /** The chip under the finger (client px) that `self` could swap with; `home` is where `self` sits un-lifted (client px). */
  targetAt?(at: Pt, self: string, home: Pt): string | null;
  /** The board on screen, and the map's pan (answers how far the drawing really moved, px), for sliding along at the edge. */
  edge?: { box(): DOMRect | null; panBy(dx: number, dy: number): Pt };
};

type Press = { key: string; el: HTMLElement; id: number; start: Pt; at: Pt; home: Pt; panned: Pt; edge: Pt; raf: number; timer: ReturnType<typeof setTimeout> | undefined };

/**
 * Pointer handlers for a chip, the chip that is lifted and the one it is over. The lifted chip's transform is written
 * straight to it on every move (no render per move); it renders at `scale(1.3)` and React leaves that alone while it
 * stays the same. `dropped()` is true while the release of a lift is being handled, so the map's tap on it can be ignored.
 */
export function useLift(options: Options) {
  const o = useRef(options);
  o.current = options;
  const phase = useRef<LiftPhase>('idle');
  const p = useRef<Press | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const overRef = useRef<string | null>(null);
  const dropping = useRef(false);

  const step = (ev: LiftEvent) => {
    const r = liftStep(phase.current, ev, o.current.slop);
    phase.current = r.phase;
    return r.effect;
  };
  const offset = (s: Press): Pt => [s.at[0] - s.start[0] - s.panned[0], s.at[1] - s.start[1] - s.panned[1]];
  const place = (s: Press) => {
    const [x, y] = offset(s);
    s.el.style.transform = `translate(${x}px, ${y}px) scale(${LIFT_SCALE})`;
    // The chip's own place moves with the map as it slides along.
    const t = o.current.targetAt?.(s.at, s.key, [s.home[0] + s.panned[0], s.home[1] + s.panned[1]]) ?? null;
    if (t !== overRef.current) {
      overRef.current = t;
      setOver(t);
    }
  };
  const end = () => {
    const s = p.current;
    if (s) {
      clearTimeout(s.timer);
      cancelAnimationFrame(s.raf);
    }
    p.current = null;
    phase.current = 'idle';
    overRef.current = null;
    setLifted(null);
    setOver(null);
  };
  /** Each frame the finger is near an edge, the map slides the other way and the chip stays under the finger. */
  const slide = () => {
    const s = p.current;
    const e = o.current.edge;
    if (s) s.raf = 0;
    if (!s || !e || phase.current !== 'lifted' || (s.edge[0] === 0 && s.edge[1] === 0)) return;
    const [dx, dy] = e.panBy(s.edge[0] * EDGE_STEP, s.edge[1] * EDGE_STEP);
    s.panned = [s.panned[0] + dx, s.panned[1] + dy];
    place(s);
    s.raf = requestAnimationFrame(slide);
  };

  // The lifted chip renders at scale(1.3): once that render lands, it goes back under the finger.
  useLayoutEffect(() => {
    if (lifted && p.current?.key === lifted) place(p.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- place reads through refs
  }, [lifted]);

  useEffect(() => {
    // A second finger anywhere puts the chip back (and the map takes the pinch).
    const second = (e: PointerEvent) => {
      const s = p.current;
      if (!s || e.pointerId === s.id) return;
      if (step({ type: 'cancel' }) !== 'none') end();
    };
    // A lift that never reached the chip (a re-read took it off the page) ends the press, swapping nothing.
    const missed = (e: PointerEvent) => {
      if (p.current?.id === e.pointerId) end();
    };
    window.addEventListener('pointerdown', second, true);
    window.addEventListener('pointerup', missed);
    window.addEventListener('pointercancel', missed);
    return () => {
      window.removeEventListener('pointerdown', second, true);
      window.removeEventListener('pointerup', missed);
      window.removeEventListener('pointercancel', missed);
      const s = p.current;
      if (s) {
        clearTimeout(s.timer);
        cancelAnimationFrame(s.raf);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads everything through refs
  }, []);

  const handlers = (key: string) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (p.current || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (!(o.current.canLift?.(key) ?? true) || step({ type: 'down' }) !== 'arm') return;
      const el = e.currentTarget;
      // Moves off the chip still come to it (a mouse; a finger already does).
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Already gone.
      }
      const at: Pt = [e.clientX, e.clientY];
      const r = el.getBoundingClientRect();
      const s: Press = { key, el, id: e.pointerId, start: at, at, home: [r.left + r.width / 2, r.top + r.height / 2], panned: [0, 0], edge: [0, 0], raf: 0, timer: undefined };
      p.current = s;
      s.timer = setTimeout(() => {
        if (p.current !== s || step({ type: 'timer' }) !== 'lift') return;
        pressFeedback('tick');
        setLifted(key);
        o.current.onLift?.(key);
      }, o.current.hold);
      // The press goes on to the map: a tap there opens the boulder, a drag pans.
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const s = p.current;
      if (!s || e.pointerId !== s.id) return;
      s.at = [e.clientX, e.clientY];
      const effect = step({ type: 'move', dist: Math.hypot(s.at[0] - s.start[0], s.at[1] - s.start[1]) });
      if (effect === 'pan') {
        // The map takes this move and the rest: it pans the whole way from where the press went down.
        clearTimeout(s.timer);
        p.current = null;
        return;
      }
      // Within the slop, and once lifted, the map never sees the press move.
      e.stopPropagation();
      if (effect !== 'drag') return;
      const box = o.current.edge?.box();
      if (box) {
        s.edge = [s.at[0] < box.left + EDGE ? 1 : s.at[0] > box.right - EDGE ? -1 : 0, s.at[1] < box.top + EDGE ? 1 : s.at[1] > box.bottom - EDGE ? -1 : 0];
        if ((s.edge[0] || s.edge[1]) && !s.raf) s.raf = requestAnimationFrame(slide);
      }
      place(s);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
      const s = p.current;
      if (!s || e.pointerId !== s.id) return;
      const effect = step({ type: 'up' });
      const target = overRef.current;
      end();
      if (effect !== 'drop') return;
      // The lift goes on to the map so it lets go of the finger; the tap it reads there is this drop's.
      dropping.current = true;
      setTimeout(() => (dropping.current = false), 0);
      if (target) o.current.onDrop(key, target);
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => {
      const s = p.current;
      if (!s || e.pointerId !== s.id) return;
      step({ type: 'cancel' });
      end();
    },
    // No long-press menu or callout on a chip.
    onContextMenu: (e: ReactMouseEvent<HTMLElement>) => e.preventDefault(),
  });

  return { handlers, lifted, over, dropped: () => dropping.current };
}
