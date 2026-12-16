// The glass tips toward your finger (owner, 2026-12-15, the "tilt" mock-up): on a press a glass control leans a few
// degrees toward the point under the finger, shrinks a little and lights up there; let go and it springs back past
// flat and settles. One capture-phase listener on the document drives every glass control, pill, menu row and filled
// action, portalled menus included, so no control carries code of its own. It only sets CSS variables and
// `data-tilt`; design/glass.css draws the lean (and skips it under prefers-reduced-motion, keeping the press light).
// It also places the finger light (--px / --py), which the glass controls, rows and menu rows read.

/** What leans: glass that is itself the control. A glass track, card or bar around controls (a segmented switch, the
 *  queue pill) does not, and neither does anything marked `data-no-tilt`; Glass (GlassButton.tsx), which wraps a link
 *  or a button, opts in with `data-tilt-host`. */
export const TILT_SELECTOR = '.vekt-glass, .vekt-glass-m, .vekt-glass-row, .vekt-cta';
const CONTROL = 'button, a[href], label, summary, [role="button"], [role="menuitem"], [role="menuitemradio"], [role="radio"], [role="tab"], [role="switch"], [role="option"], [data-tilt-host]';
/** A finger on a text field or a native picker is typing or choosing, not pressing (and a picker can swallow the
 *  pointerup, which would leave the control tipped). */
const FIELD = 'input:not([type="checkbox"]):not([type="radio"]), select, textarea';

/** The element that leans for a press on `target`, or null. */
export function tiltTarget(target: Element | null): HTMLElement | null {
  const el = target?.closest?.(TILT_SELECTOR) as HTMLElement | null;
  if (!el || !el.matches(CONTROL) || el.closest('[data-no-tilt]') || target!.closest(FIELD)) return null;
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
  return el;
}
/** The most a control leans, at its very edge, in degrees. */
export const MAX_TILT = 5;

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * The lean for a press at (x, y) inside a w x h box: the pressed side goes away from you. rotateY is negative for a
 * press left of centre (the left edge goes back), rotateX positive for a press above it (the top edge goes back). The
 * perspective grows with the control, so a wide row and a round button lean by the same look.
 */
export function tiltFor(x: number, y: number, w: number, h: number): { rx: number; ry: number; perspective: number } {
  const nx = w > 0 ? clamp((x / w) * 2 - 1) : 0;
  const ny = h > 0 ? clamp((y / h) * 2 - 1) : 0;
  const round = (v: number) => Math.round(v * 100) / 100 || 0;
  return { rx: round(-ny * MAX_TILT), ry: round(nx * MAX_TILT), perspective: Math.round(Math.min(600, Math.max(140, Math.max(w, h) * 2))) };
}

let on: HTMLElement | null = null;

function lift() {
  on?.removeAttribute('data-tilt');
  on = null;
}

function down(e: PointerEvent) {
  if (e.button !== 0) return;
  const el = tiltTarget(e.target as Element | null);
  if (!el) return;
  lift();
  const r = el.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  const t = tiltFor(x, y, r.width, r.height);
  el.style.setProperty('--px', `${x}px`);
  el.style.setProperty('--py', `${y}px`);
  el.style.setProperty('--tilt-x', `${t.rx}deg`);
  el.style.setProperty('--tilt-y', `${t.ry}deg`);
  el.style.setProperty('--tilt-p', `${t.perspective}px`);
  el.setAttribute('data-tilt', '');
  on = el;
}

let installed = false;
/** Puts the one listener on the document. Safe to call more than once. */
export function installGlassTilt(doc: Document = document): void {
  if (installed) return;
  installed = true;
  doc.addEventListener('pointerdown', down, { capture: true, passive: true });
  for (const type of ['pointerup', 'pointercancel', 'dragstart'] as const) doc.addEventListener(type, lift, { capture: true, passive: true });
  // A finger that slides off the control lets it go, as the press itself does (design/press.ts onPointerLeave).
  doc.addEventListener('pointerout', (e) => on && on.contains(e.target as Node) && !on.contains(e.relatedTarget as Node | null) && lift(), { capture: true, passive: true });
  doc.defaultView?.addEventListener('blur', lift);
}
