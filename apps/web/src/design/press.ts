// The glass kit's press (owner, 2026-12-14, halftone-map round 7/8): a control grows to 1.08 under the finger and
// brightens; held 350 ms it grows to 1.14 and can open a menu; let go and it springs back past 1 and settles.
// Ported from the lab's usePress (lab/halftone-map/R7.tsx). The tap itself stays the element's click, so keyboards
// and screen readers work; this file only drives the look and the hold timer.
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { haptics } from './haptics';

export const HOLD_MS = 350;
/** A finger that travels this far is a drag, not a press: the hold is off. */
export const SLOP_PX = 10;

export type PressState = 'up' | 'down' | 'held';

/** Down 1.08, held 1.14. Reduced motion keeps only the brightening, so the size never changes. */
export const pressScale = (s: PressState, reduced: boolean): number => (reduced ? 1 : s === 'held' ? 1.14 : s === 'down' ? 1.08 : 1);

/** Lands with overshoot (springs back past 1, then settles); a quicker, firmer spring on the way in. */
export const SPRING_BACK = { type: 'spring', stiffness: 520, damping: 17, mass: 0.8 } as const;
export const SPRING_IN = { type: 'spring', stiffness: 700, damping: 30 } as const;

type Timers = { set: (fn: () => void, ms: number) => unknown; clear: (id: unknown) => void };
const realTimers: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) };

/**
 * The press as a small state machine, apart from React so the timing can be tested.
 * `release()` answers whether the hold fired, so the click that follows can be swallowed.
 */
export function createPress(opts: { onState: (s: PressState) => void; onHold?: () => void; holdMs?: number; timers?: Timers }) {
  const t = opts.timers ?? realTimers;
  let timer: unknown;
  let held = false;
  let at: [number, number] = [0, 0];
  const stop = () => {
    if (timer !== undefined) t.clear(timer);
    timer = undefined;
  };
  return {
    press(x = 0, y = 0) {
      stop();
      held = false;
      at = [x, y];
      opts.onState('down');
      if (opts.onHold)
        timer = t.set(() => {
          timer = undefined;
          held = true;
          opts.onState('held');
          opts.onHold?.();
        }, opts.holdMs ?? HOLD_MS);
    },
    move(x: number, y: number) {
      if (timer === undefined || Math.hypot(x - at[0], y - at[1]) < SLOP_PX) return;
      stop();
      opts.onState('up');
    },
    /** Finger up: true when the hold already fired. */
    release(): boolean {
      stop();
      opts.onState('up');
      return held;
    },
    cancel() {
      stop();
      held = false;
      opts.onState('up');
    },
  };
}

/**
 * The "next click is the tail of a hold" flag. It is armed at pointerup and cleared a tick later, so only the click that
 * belongs to that pointerup is swallowed (a click that lands elsewhere must not eat a later keyboard Enter or Space).
 */
export function createSwallow() {
  let on = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    arm() {
      on = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        on = false;
      }, 0);
    },
    /** True once if armed; the click calls this. */
    take(): boolean {
      const was = on;
      on = false;
      clearTimeout(timer);
      return was;
    },
    clear() {
      on = false;
      clearTimeout(timer);
    },
    dispose() {
      clearTimeout(timer);
    },
  };
}

/**
 * Wire a control: spread `handlers` on it, animate its scale to `scale`, and put `data-pressed` on it for the CSS
 * brightening. Wrap its onClick with `guardClick` so a hold that opened a menu is not also a tap.
 */
export function usePress(onHold?: (el: HTMLElement) => void, holdLook = false) {
  const [state, setState] = useState<PressState>('up');
  const reduced = useReducedMotion() ?? false;
  const el = useRef<HTMLElement | null>(null);
  const swallow = useRef<ReturnType<typeof createSwallow> | null>(null);
  swallow.current ??= createSwallow();
  const hold = useRef(onHold);
  hold.current = onHold;
  const press = useRef<ReturnType<typeof createPress> | null>(null);
  press.current ??= createPress({
    onState: setState,
    // `holdLook` alone: grow to the held size, but the hold's action (and its tick) belongs to a control inside.
    onHold:
      onHold || holdLook
        ? () => {
            if (!hold.current) return;
            haptics.selectionChanged();
            if (el.current) hold.current(el.current);
          }
        : undefined,
  });
  useEffect(
    () => () => {
      press.current?.cancel();
      swallow.current?.dispose();
    },
    [],
  );
  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      const box = e.currentTarget.getBoundingClientRect();
      // The light under the finger (glass.css reads --px / --py).
      e.currentTarget.style.setProperty('--px', `${e.clientX - box.left}px`);
      e.currentTarget.style.setProperty('--py', `${e.clientY - box.top}px`);
      el.current = e.currentTarget;
      swallow.current!.clear();
      haptics.impactLight();
      press.current!.press(e.clientX, e.clientY);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => press.current!.move(e.clientX, e.clientY),
    onPointerUp: () => {
      if (press.current!.release()) swallow.current!.arm();
    },
    onPointerLeave: () => press.current!.cancel(),
    onPointerCancel: () => press.current!.cancel(),
    // A long press on a phone would open the system's own menu over ours.
    onContextMenu: (e: React.MouseEvent) => onHold && e.preventDefault(),
  };
  const guardClick =
    <E extends React.MouseEvent>(fn?: (e: E) => void) =>
    (e: E) => {
      if (swallow.current!.take()) {
        e.preventDefault();
        return;
      }
      fn?.(e);
    };
  return { state, scale: pressScale(state, reduced), transition: state === 'up' ? SPRING_BACK : SPRING_IN, handlers, guardClick };
}
