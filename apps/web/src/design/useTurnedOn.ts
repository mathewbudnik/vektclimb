import { useState } from 'react';

/**
 * True once `on` turns from false to true while the component is mounted, so a motion plays for a change the
 * climber just made and not for a state the page opened with. Worked out in the render that sees the change, so
 * the end state never shows for a frame before its motion starts.
 */
export function useTurnedOn(on: boolean): boolean {
  const [s, setS] = useState({ on, turned: false });
  if (s.on !== on) {
    const next = { on, turned: s.turned || on };
    setS(next);
    return next.turned;
  }
  return s.turned;
}

/** The value before the latest change (the same as `value` until it first changes). */
export function usePrevious<T>(value: T): T {
  const [state, setState] = useState({ value, prev: value });
  if (state.value !== value) {
    setState({ value, prev: state.value });
    return state.value;
  }
  return state.prev;
}
