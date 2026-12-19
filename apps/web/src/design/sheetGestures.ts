// A glass sheet's content answers the finger, the wheel and the keyboard like Apple Maps' place card (glass swarm wave 2,
// 2026-12-15): below full height a drag or scroll on the content moves the sheet first, so nothing in it is out of
// reach; at full the content scrolls; a pull down with the content at its top shrinks the sheet, then closes it. The
// decisions are the pure functions in sheetDetents.ts; this file only wires them to the content element.
//
// Touch: native listeners, because React's touch listeners are passive and cannot stop the content scrolling. A drag
// is the sheet's only once it has gone DRAG_SLOP px along the vertical, so taps and sideways scrollers keep theirs. Left
// alone: a second finger, a finger that rested HOLD_MS first (a held press opens a menu or starts a drag and drop),
// and anything inside a field, a [data-sheet-nodrag] element, or an element whose touch-action has no vertical pan (the
// helix in Inspect, a pinch-zoom photo). Also left: a move something else has claimed (prevented) by the time it
// reaches the window, such as a press-and-drag that its hold has started (the setter's dot on the wall drawing, hold
// 250 ms, prevents touchmove on the window), so the sheet decides on a drag's first move there. When the sheet takes a
// drag it cancels the press under the finger (the browser does the same when it starts a scroll), and the click that
// would follow the lift is not sent. A drag that raised the sheet to full runs on into the content (dragSplit), and a
// flick at the end coasts it (coast).
// Wheel: sheetDetents.ts wheelStep; a wheel another element already used (a zooming photo) is left.
// Keyboard: focus moving to something below the bottom of the screen raises the sheet to full. Only focus that shows
// (:focus-visible: the keyboard's, or a text field's): a mouse press focuses a button too, and raising the sheet then
// would move the button away before the click lands.
// Known limit: at full, a drag that starts by scrolling the content stays a scroll when the content reaches its top
// (the browser owns the gesture by then); the next pull down moves the sheet.
import type { MotionValue } from 'motion/react';
import { stopSpring } from './interruptible';
import { HOLD_MS } from './press';
import { addSample, releaseVelocity } from './release';
import { axisOf, coast, dragSplit, flingCloses, sheetTakesDrag, snapDetent, wheelStep, type Detent, type WheelBurst } from './sheetDetents';

export type ContentSheet = {
  /** The sheet's height now. */
  detent: Detent;
  /** Spring to `to` after a drag (with the drag's haptic) at the release speed `v` (px per ms), and close the sheet
   * too when `close`. */
  settle: (to: Detent, close: boolean, v: number) => void;
  /** Move to `to` (a wheel step, focus moving out of sight). */
  step: (to: Detent) => void;
};

const FIELD = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [data-sheet-nodrag]';

/** Whether the element under the finger keeps its own vertical drags: a field, an opt-out, or no vertical pan allowed. */
function keepsOwnDrag(target: EventTarget | null, content: HTMLElement): boolean {
  for (let n = target instanceof Element ? target : null; n && n !== content; n = n.parentElement) {
    if (n.matches(FIELD)) return true;
    const ta = getComputedStyle(n).touchAction;
    if (ta !== 'auto' && ta !== 'manipulation' && !/pan-y|pan-up|pan-down/.test(ta)) return true;
  }
  return false;
}

/** The content, and any scroller inside it under the pointer, are at their top. */
function atTop(target: EventTarget | null, content: HTMLElement): boolean {
  if (content.scrollTop > 0) return false;
  if (!(target instanceof Element) || !content.contains(target)) return true; // a wheel over the header
  for (let n: Element | null = target; n && n !== content; n = n.parentElement) {
    if (n.scrollTop > 0 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return false;
  }
  return true;
}

const touchOf = (list: TouchList, id: number): Touch | undefined => Array.from(list).find((t) => t.identifier === id);

/** Wires the content element of a sheet whose offset is `y`. Returns the unwiring. `sheet` is read at each event. */
export function bindContentGestures(content: HTMLElement, root: HTMLElement, y: MotionValue<number>, sheet: () => ContentSheet): () => void {
  // 'ask': the sheet would take the drag, and waits for its first move to reach the window unclaimed.
  type Drag = { id: number; x0: number; y0: number; t0: number; target: EventTarget | null; mode: 'wait' | 'ask' | 'sheet' | 'off'; from: { y: number; scroll: number; finger: number }; samples: { t: number; y: number }[] };
  let drag: Drag | null = null;
  let pointerId: number | null = null;
  let burst: WheelBurst | null = null;
  let coasting = 0;
  let asking: ((e: TouchEvent) => void) | null = null;
  const unask = () => {
    if (asking) window.removeEventListener('touchmove', asking);
    asking = null;
  };

  const stopCoast = () => {
    cancelAnimationFrame(coasting);
    coasting = 0;
  };
  /** The content keeps scrolling after a flick that had reached full, slowing as a native scroll does. */
  const startCoast = (speed: number) => {
    let v = speed;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = now - last;
      last = now;
      // A frame's time can be just before the flick's own: wait for the next one.
      if (dt <= 0) {
        coasting = requestAnimationFrame(frame);
        return;
      }
      const c = coast(v, dt);
      v = c.v;
      const before = content.scrollTop;
      content.scrollTop = before + c.dx;
      coasting = v !== 0 && content.scrollTop !== before ? requestAnimationFrame(frame) : 0;
    };
    coasting = requestAnimationFrame(frame);
  };
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch') pointerId = e.pointerId;
  };
  const end = (e: TouchEvent | null) => {
    const d = drag;
    drag = null;
    unask();
    if (d?.mode !== 'sheet') return;
    const at = y.get();
    const v = e?.type === 'touchend' ? releaseVelocity(d.samples, e.timeStamp) : 0;
    // A lift after the sheet moved is not a tap on what was under the finger.
    if (e?.cancelable) e.preventDefault();
    const to = snapDetent(at, v, window.innerHeight);
    sheet().settle(to, e?.type === 'touchend' && flingCloses(at, v, window.innerHeight), v);
    // The drag had raised the sheet to full and was scrolling the content: a flick carries the scroll on.
    if (to === 'full' && at <= 0 && v < 0) startCoast(-v);
  };
  const onTouchStart = (e: TouchEvent) => {
    stopCoast();
    unask();
    if (e.touches.length !== 1) {
      // A second finger: a drag in progress lets go where it is, and the rest is not the sheet's.
      if (drag?.mode === 'sheet') end(null);
      drag = null;
      return;
    }
    const t = e.touches[0]!;
    drag = {
      id: t.identifier,
      x0: t.clientX,
      y0: t.clientY,
      t0: e.timeStamp,
      target: e.target,
      mode: keepsOwnDrag(e.target, content) ? 'off' : 'wait',
      from: { y: 0, scroll: 0, finger: 0 },
      samples: [],
    };
  };
  /** The sheet follows the finger: it moves, then the content scrolls (dragSplit). */
  const follow = (d: Drag, e: TouchEvent, t: Touch) => {
    e.preventDefault();
    const next = dragSplit(d.from.y, t.clientY - d.from.finger, d.from.scroll);
    y.set(next.y);
    if (next.scroll !== content.scrollTop) content.scrollTop = next.scroll;
    addSample(d.samples, e.timeStamp, t.clientY);
  };
  const onTouchMove = (e: TouchEvent) => {
    const d = drag;
    if (!d || d.mode === 'off' || d.mode === 'ask') return;
    const t = touchOf(e.touches, d.id);
    if (!t) return;
    if (d.mode === 'sheet') return follow(d, e, t);
    const axis = axisOf(t.clientX - d.x0, t.clientY - d.y0);
    if (!axis) return;
    const takes = axis === 'y' && e.cancelable && !e.defaultPrevented && e.timeStamp - d.t0 < HOLD_MS && sheetTakesDrag(sheet().detent, t.clientY - d.y0, atTop(d.target, content));
    if (!takes) {
      d.mode = 'off';
      return;
    }
    // The sheet's, unless something claims this move on its way up (the setter's held dot prevents it on the window).
    d.mode = 'ask';
    asking = (ev: TouchEvent) => {
      unask();
      if (drag !== d) return;
      // A later move means this one never reached the window: what stopped it keeps the drag.
      if (ev !== e || ev.defaultPrevented) {
        d.mode = 'off';
        return;
      }
      d.mode = 'sheet';
      stopSpring(y); // first: it puts y where the sheet is drawn now
      d.from = { y: y.get(), scroll: content.scrollTop, finger: t.clientY };
      // The press under the finger ends, as it does when the browser starts a scroll (design/press.ts, the row light).
      if (pointerId !== null) d.target?.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId, pointerType: 'touch', isPrimary: true }));
      follow(d, e, t);
    };
    window.addEventListener('touchmove', asking, { passive: false });
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (drag && touchOf(e.changedTouches, drag.id)) end(e);
  };
  const onWheel = (e: WheelEvent) => {
    stopCoast();
    if (e.defaultPrevented || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const s = sheet();
    const r = wheelStep(burst, s.detent, { t: e.timeStamp, dy: e.deltaY, atTop: atTop(e.target, content) });
    burst = r.burst;
    if (r.swallow) e.preventDefault();
    if (r.to) s.step(r.to);
  };
  const onFocusIn = (e: FocusEvent) => {
    const s = sheet();
    if (s.detent !== 'full' && e.target instanceof Element && e.target.matches(':focus-visible') && e.target.getBoundingClientRect().bottom > window.innerHeight) s.step('full');
  };

  const active = { passive: false } as const;
  content.addEventListener('pointerdown', onPointerDown, true);
  content.addEventListener('touchstart', onTouchStart, { passive: true });
  content.addEventListener('touchmove', onTouchMove, active);
  content.addEventListener('touchend', onTouchEnd, active);
  content.addEventListener('touchcancel', onTouchEnd, active);
  content.addEventListener('focusin', onFocusIn);
  root.addEventListener('wheel', onWheel, active);
  return () => {
    stopCoast();
    unask();
    content.removeEventListener('pointerdown', onPointerDown, true);
    content.removeEventListener('touchstart', onTouchStart);
    content.removeEventListener('touchmove', onTouchMove);
    content.removeEventListener('touchend', onTouchEnd);
    content.removeEventListener('touchcancel', onTouchEnd);
    content.removeEventListener('focusin', onFocusIn);
    root.removeEventListener('wheel', onWheel);
  };
}
