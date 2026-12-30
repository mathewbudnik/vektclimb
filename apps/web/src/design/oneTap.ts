// A double tap is one tap. When the first touch has put something else under the finger (a page, a question), the second one, in the
// same place, does nothing: on the crew page it could leave a crew. A tap anywhere else counts at once, and so does the same button
// again (a counter). The map keeps its own double tap.
import { useEffect } from 'react';

const TWICE_MS = 400;
const SAME_PX = 30;
const KINDS = ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'mousedown', 'mouseup', 'click'] as const;

const says = (el: Element | null) => el?.getAttribute('aria-label') ?? el?.textContent ?? '';

export function useOneTap(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    let at = -TWICE_MS;
    let x = 0;
    let y = 0;
    let on: Element | null = null;
    let said = '';
    let swallow = false;
    const see = (e: Event) => {
      if (e.type === 'pointerdown') {
        const p = e as PointerEvent;
        const el = e.target as Element;
        const hit = el.closest('[data-map-viewport]') ? null : el.closest('button, a, [role="button"]');
        swallow = on !== null && e.timeStamp - at < TWICE_MS && Math.hypot(p.clientX - x, p.clientY - y) < SAME_PX && !(hit === on && says(hit) === said);
        at = e.timeStamp;
        if (!swallow) {
          x = p.clientX;
          y = p.clientY;
          on = hit;
          said = says(hit);
        }
      }
      if (!swallow || (e.type === 'click' && (e as MouseEvent).detail === 0)) return; // the keyboard's click is not a tap
      e.stopImmediatePropagation();
      if (e.type === 'click' || e.type === 'mousedown') e.preventDefault();
    };
    for (const k of KINDS) window.addEventListener(k, see, { capture: true, passive: k.startsWith('touch') });
    return () => KINDS.forEach((k) => window.removeEventListener(k, see, { capture: true }));
  }, [enabled]);
}
