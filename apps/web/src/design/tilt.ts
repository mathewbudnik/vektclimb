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

/** The most a pressed control stretches toward a dragging finger (a share of its size), and how far it follows it, px. */
export const MAX_STRETCH = 0.1;
export const MAX_FOLLOW = 6;

/**
 * The squish and stretch of a press that drags (2026-12-18, Apple's Liquid Glass buttons): the glass follows the finger a
 * few px and stretches along the drag, thinning across it, as if pulled; let go and the same spring as the lean settles
 * it. (dx, dy) is the finger's travel since the press, (w, h) the control's size.
 */
export function stretchFor(dx: number, dy: number, w: number, h: number): { tx: number; ty: number; sx: number; sy: number } {
  const nx = Math.max(-1, Math.min(1, dx / Math.max(60, w)));
  const ny = Math.max(-1, Math.min(1, dy / Math.max(60, h)));
  const along = Math.abs(nx) >= Math.abs(ny);
  const s = MAX_STRETCH * Math.max(Math.abs(nx), Math.abs(ny));
  const r = (v: number) => Math.round(v * 1000) / 1000 || 0;
  return { tx: r(nx * MAX_FOLLOW), ty: r(ny * MAX_FOLLOW), sx: r(along ? 1 + s : 1 - s / 2), sy: r(along ? 1 - s / 2 : 1 + s) };
}

let on: HTMLElement | null = null;
let from: [number, number] = [0, 0];
let size: [number, number] = [0, 0];

const STRETCH_VARS = ['--st-tx', '--st-ty', '--st-sx', '--st-sy'] as const;

function lift() {
  if (on) for (const v of STRETCH_VARS) on.style.removeProperty(v);
  on?.removeAttribute('data-tilt');
  on = null;
}

function move(e: PointerEvent) {
  if (!on) return;
  const s = stretchFor(e.clientX - from[0], e.clientY - from[1], size[0], size[1]);
  on.style.setProperty('--st-tx', `${s.tx}px`);
  on.style.setProperty('--st-ty', `${s.ty}px`);
  on.style.setProperty('--st-sx', `${s.sx}`);
  on.style.setProperty('--st-sy', `${s.sy}`);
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
  from = [e.clientX, e.clientY];
  size = [r.width, r.height];
}

let installed = false;
/** Puts the one listener on the document. Safe to call more than once. */
export function installGlassTilt(doc: Document = document): void {
  if (installed) return;
  installed = true;
  doc.addEventListener('pointerdown', down, { capture: true, passive: true });
  doc.addEventListener('pointermove', move, { capture: true, passive: true });
  for (const type of ['pointerup', 'pointercancel', 'dragstart'] as const) doc.addEventListener(type, lift, { capture: true, passive: true });
  // A finger that slides off the control lets it go, as the press itself does (design/press.ts onPointerLeave).
  doc.addEventListener('pointerout', (e) => on && on.contains(e.target as Node) && !on.contains(e.relatedTarget as Node | null) && lift(), { capture: true, passive: true });
  doc.defaultView?.addEventListener('blur', lift);
}
