// Camera gestures for the gym maps (the climber's and the setter's): drag to pan, pinch or wheel to zoom about the
// pointer, double-tap to zoom in, twist to turn (the map stays at whatever angle the fingers leave it), Shift+drag
// with a mouse or the arrow keys to turn in 45° steps. The camera lives in a ref and is handed to `paint` on every
// change; nothing here touches React state, so a gesture costs no render of its own.
import gsap from 'gsap';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { SNAP, clampCamera, flingVelocity, hold, nearestTurn, pinchOf, pinchStep, planUnder, snapAngle, twistPast, viewOf, type Camera, type Pinch } from './camera';
import { HOLD_MS, holdStep, type HoldEffect, type HoldEvent, type HoldPhase } from './hold/holdGesture';
import type { Box, Pt, View } from './model';
import { DECELERATION, glide } from '../design/release';

export type CameraHandle = {
  get(): Camera;
  /** Where the camera is at rest: the end of the tween in flight, or the camera as it stands. */
  rest(): Camera;
  /** Jump to a camera and settle there. */
  set(c: Camera): void;
  /** Ease to a camera, any of whose fields may be left as they are. Instant under reduced motion. */
  /** `swoop`: pan, zoom and turn as one move that eases back a little on the way, so a long turn stays readable. */
  tween(to: Partial<Camera>, opts: { duration: number; ease: gsap.EaseString | gsap.EaseFunction; swoop?: boolean }): gsap.core.Tween;
  /** How many pointers (fingers, a mouse button) are down on the map, as far as it knows. */
  held(): number;
  /** Slide the drawing (dx, dy) screen px at once, no tween; it settles once the slides stop. Answers how far it really moved (less at the gym's edge). */
  panBy(dx: number, dy: number): Pt;
};

type Options = {
  viewportRef: RefObject<HTMLDivElement | null>;
  screen: [number, number] | null;
  /** The projected world box at an angle, and the smallest zoom allowed (the whole gym fits). */
  limitsAt: (angle: number) => { world: Box; min: number; nearest?: number };
  /** Draw this camera. `settled` is false while a gesture or a tween is still moving it. `idle`: a finger just let go,
   * so a costly redraw may wait for a pause (another gesture may follow at once). */
  paint: (c: Camera, settled: boolean, idle?: boolean) => void;
  wallOf: (el: Element | null) => string | null;
  onTap: (wallId: string | null) => void;
  enabled: boolean;
  reduced: boolean;
  /** The gym's opening angle, which the compass returns to. */
  home: number;
  /** Press-and-hold on something the map can log from. Left out: no hold, as before. */
  hold?: {
    /** The holdable element a press landed on, or null. */
    target: (el: Element | null) => Element | null;
    /** HOLD_MS passed without the press moving: the menu opens. `at` is the pointer in client px. False: it was blocked and
     *  said so instead (signed out), so letting go does nothing, however soon. */
    onOpen: (el: Element, at: Pt) => void | false;
    /** The pointer moved while the menu is open. Client px. */
    onMove: (at: Pt) => void;
    /** The menu closes. `at`: where the finger let go (client px); null when it closed without a release
     *  (a second finger, or pointercancel) and nothing may be logged. */
    onEnd: (at: Pt | null) => void;
  };
};

/** A stage's transform at rest. Never `none`: WebKit repaints a whole layer when its transform goes from none to a value. */
export const STAGE_REST = 'translate(0px, 0px) scale(1)';
/** How long a zoom's sharp redraw waits for the fingers to stay still. */
export const IDLE_DRAW_MS = 220;
/** The CSS transform that shows a drawing made at view `from` as view `to`, so a pan or a pinch moves a layer instead of redrawing it. Never `none`, even when they match. */
export const stageTransform = (to: View, from: View) => {
  const s = to.k / from.k;
  return `translate(${to.x - s * from.x}px, ${to.y - s * from.y}px) scale(${s})`;
};

const SLOP = 6;
/** A trackpad's two-finger sideways swipe turns the map this much per px it scrolls (about 230 px per eighth turn). */
const SWIPE_TURN_PER_PX = 0.0034;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_PX = 30;
export const SNAP_MS = 0.28;
/** After this long with no further panBy, the camera settles. */
const PAN_REST_MS = 120;

export function useCamera(options: Options) {
  const o = useRef(options);
  o.current = options;
  const cam = useRef<Camera>({ cx: 500, cy: 300, k: 1, angle: options.home });
  const tw = useRef<gsap.core.Tween | null>(null);
  /** The end of the tween in flight, while there is one. */
  const target = useRef<Camera | null>(null);
  /** Where a running turn tween is heading, so key presses stack. */
  const goal = useRef<number | null>(null);
  /** True from the first moving frame until the camera settles. */
  const unsettled = useRef(false);
  /** The settle after a run of panBy calls. */
  const panRest = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const g = useRef({
    pointers: new Map<number, Pt>(),
    /** Each finger's pointerType ('touch', 'mouse', 'pen'), for letting go of the ones a new first finger replaces. */
    kinds: new Map<number, string>(),
    moved: false,
    start: [0, 0] as Pt,
    downEl: null as Element | null,
    pinch: null as Pinch | null,
    /** Where the map sits on the page, read once when a gesture starts: a read per finger move would force a layout each time. */
    rect: null as DOMRect | null,
    /** Two fingers touched in this gesture: no fling when it ends. */
    pinched: false,
    /** Recent one-finger positions, for the fling. */
    trail: [] as { t: number; p: Pt }[],
    lastTap: null as { t: number; at: Pt } | null,
    /** Press-and-hold: where the press is heading, the climb it landed on, the pointer, and the timer that opens the menu. */
    holdPhase: 'idle' as HoldPhase,
    holdEl: null as Element | null,
    holdId: 0,
    holdAt: [0, 0] as Pt,
    /** When the press went down (performance.now) and the furthest it has been from there while the menu is open. */
    holdDownAt: 0,
    holdDrift: 0,
    /** The hold was answered with a note instead of the menu, so its lift is not a tap. */
    holdBlocked: false,
    holdTimer: undefined as ReturnType<typeof setTimeout> | undefined,
  });

  const clampNow = (c: Camera): Camera => {
    const { screen, limitsAt } = o.current;
    if (!screen) return c;
    const { world, min, nearest } = limitsAt(c.angle);
    return clampCamera(c, world, screen, { min, nearest });
  };
  const apply = (c: Camera, settled: boolean, idle = false) => {
    cam.current = c;
    unsettled.current = !settled;
    o.current.paint(c, settled, idle);
  };
  /** A reduced-motion cross-fade in flight: its stages and the camera it is heading for. */
  const fade = useRef<{ stages: Element[]; end: Camera; applied: boolean } | null>(null);
  const stop = () => {
    const f = fade.current;
    if (f) {
      // Interrupted mid-fade: the end camera lands and the stages come back to full opacity.
      fade.current = null;
      tw.current?.kill();
      gsap.set(f.stages, { clearProps: 'opacity' });
      if (!f.applied) apply(f.end, true);
    }
    tw.current?.kill();
    tw.current = null;
    goal.current = null;
    target.current = null;
    clearTimeout(panRest.current);
  };

  const handle = useMemo<CameraHandle>(() => {
    const self: CameraHandle = {
      get: () => cam.current,
      rest: () => target.current ?? cam.current,
      set(c) {
        stop();
        apply(c, true);
      },
      tween(to, { duration, ease, swoop }) {
        stop();
        const start = cam.current;
        const end: Camera = { ...start, ...to };
        end.angle = nearestTurn(end.angle, start.angle);
        if (duration <= 0) {
          apply(end, true);
          return gsap.to({}, { duration: 0 });
        }
        target.current = end;
        if (o.current.reduced) {
          // No camera moves: the end state replaces the old one in a 150 ms cross-fade through the paper.
          const stages = [...(o.current.viewportRef.current?.querySelectorAll('[data-stage]') ?? [])];
          const f = { stages, end, applied: false };
          fade.current = f;
          const t = gsap.timeline({
            onComplete: () => {
              tw.current = null;
              fade.current = null;
              target.current = null;
              gsap.set(stages, { clearProps: 'opacity' });
            },
          });
          t.to(stages, { opacity: 0, duration: 0.075, ease: 'none' })
            .call(() => {
              f.applied = true;
              apply(end, true);
            })
            .to(stages, { opacity: 1, duration: 0.075, ease: 'none' });
          tw.current = t as unknown as gsap.core.Tween;
          return t as unknown as gsap.core.Tween;
        }
        if (to.angle !== undefined) goal.current = end.angle;
        if (swoop && o.current.screen) {
          const r = end.k / start.k;
          const far = (Math.hypot(end.cx - start.cx, end.cy - start.cy) * Math.min(start.k, end.k)) / Math.hypot(...o.current.screen);
          const level = Math.max(0, 1 - Math.abs(Math.log2(r)) / 1.5);
          const dip = Math.min(0.45, 0.3 * (Math.abs(end.angle - start.angle) / Math.PI) + 0.3 * Math.min(1, far)) * level;
          // The place it is going to is what everything turns about: it slides straight from where it is on screen to the
          // middle, and never swings off (owner 2026-12-20: "it'll zoom into the wrong zone and then pivot"). Going in, the
          // turn leads and the zoom follows; coming out, the other way round.
          const size = o.current.screen;
          const [v0, v1] = [viewOf(start, size), viewOf({ ...start, cx: end.cx, cy: end.cy }, size)];
          const away: Pt = [v0.x - v1.x, v0.y - v1.y];
          const lag = Math.abs(Math.log2(r)) < 0.4 ? 0 : 0.3 * Math.min(1, Math.abs(end.angle - start.angle) / (Math.PI / 2));
          const ez = typeof ease === 'function' ? ease : gsap.parseEase(ease);
          const first = (t: number) => ez(Math.min(1, t / (1 - lag)));
          const second = (t: number) => ez(Math.max(0, (t - lag) / (1 - lag)));
          const q = { t: 0 };
          const s = gsap.to(q, {
            t: 1,
            duration,
            ease: 'none',
            onUpdate: () => {
              const [zoom, turn] = r > 1 ? [second(q.t), first(q.t)] : [first(q.t), second(q.t)];
              // The zoom grows by the same factor each moment; the pan keeps pace with it, so the target never slides off.
              const u = Math.abs(r - 1) < 0.02 ? zoom : (1 - r ** -zoom) / (1 - 1 / r);
              const grow = r ** zoom * (1 - dip * Math.sin(Math.PI * zoom) ** 2);
              const angle = end.angle === start.angle ? start.angle : start.angle + (end.angle - start.angle) * turn;
              const at: Pt = [size[0] / 2 + away[0] * grow * (1 - u), size[1] / 2 + away[1] * grow * (1 - u)];
              apply(hold(size, [end.cx, end.cy], at, start.k * grow, angle), false);
            },
            onComplete: () => {
              tw.current = null;
              goal.current = null;
              target.current = null;
              apply(end, true);
            },
          });
          tw.current = s;
          return s;
        }
        const p = { ...start };
        const t = gsap.to(p, {
          cx: end.cx,
          cy: end.cy,
          k: end.k,
          angle: end.angle,
          duration,
          ease,
          // GSAP rounds what it writes; a camera that is not turning keeps its angle exactly (a glide that carries
          // its own, unchanged angle too: stopped half way, its rounded angle would be what the camera settles at).
          onUpdate: () => apply({ ...p, ...(end.angle === start.angle && { angle: start.angle }) }, false),
          onComplete: () => {
            tw.current = null;
            goal.current = null;
            target.current = null;
            apply(end, true);
          },
        });
        tw.current = t;
        return t;
      },
      held: () => g.current.pointers.size,
      panBy(dx, dy) {
        const screen = o.current.screen;
        if (!screen) return [0, 0];
        stop();
        const c = cam.current;
        const mid: Pt = [screen[0] / 2, screen[1] / 2];
        const next = clampNow(hold(screen, planUnder(c, screen, mid), [mid[0] + dx, mid[1] + dy], c.k, c.angle));
        const [from, to] = [viewOf(c, screen), viewOf(next, screen)];
        apply(next, false);
        panRest.current = setTimeout(() => release(), PAN_REST_MS);
        return [to.x - from.x, to.y - from.y];
      },
    };
    return self;
    // The handle is stable; everything it reads lives in refs.
  }, []);

  /** Let go: the map settles where it is. `snap` eases it to the nearest 45° first. */
  const release = (snap = false) => {
    const c = cam.current;
    const a = snap ? snapAngle(c.angle) : c.angle;
    if (Math.abs(a - c.angle) > 1e-6) handle.tween(clampNow({ ...c, angle: a }), { duration: SNAP_MS, ease: 'power2.inOut' });
    else if (unsettled.current) apply(clampNow(c), true, true);
  };

  /**
   * A one-finger pan let go while moving glides on (rule 2 of docs/plan/apple-motion-rules.md, momentum): it starts at
   * the finger's speed as it lifted and slows like a scroll (design/release.ts glide), so a flick goes further than a
   * slow drag and nothing jumps ahead of the finger. True if it flung.
   */
  const fling = (now: number) => {
    const s = g.current;
    const screen = o.current.screen;
    const v = flingVelocity(s.trail, now);
    const speed = Math.hypot(v[0], v[1]);
    const run = glide(speed, DECELERATION.map);
    if (!screen || o.current.reduced || run.distance < 1) return false;
    const c = cam.current;
    const from = s.trail[s.trail.length - 1]!.p;
    const to: Pt = [from[0] + (v[0] / speed) * run.distance, from[1] + (v[1] / speed) * run.distance];
    handle.tween(clampNow(hold(screen, planUnder(c, screen, from), to, c.k, c.angle)), { duration: run.ms / 1000, ease: run.ease });
    return true;
  };

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = (g.current.rect ??= o.current.viewportRef.current!.getBoundingClientRect());
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const stepHold = (ev: HoldEvent): HoldEffect => {
    const s = g.current;
    const r = holdStep(s.holdPhase, ev);
    s.holdPhase = r.phase;
    return r.effect;
  };
  const clearHoldTimer = () => {
    clearTimeout(g.current.holdTimer);
    g.current.holdTimer = undefined;
  };
  /** HOLD_MS went by with the press still: the menu opens and the pointer is ours until it lets go. */
  const holdFired = () => {
    const s = g.current;
    s.holdTimer = undefined;
    const hd = o.current.hold;
    if (!hd || stepHold({ type: 'timer' }) !== 'open' || !s.holdEl) return;
    stop();
    try {
      o.current.viewportRef.current?.setPointerCapture(s.holdId);
    } catch {
      // The pointer is already gone; the release that follows closes the menu.
    }
    s.holdBlocked = hd.onOpen(s.holdEl, s.holdAt) === false;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const s = g.current;
    // A first finger (isPrimary) means every earlier one of its kind has lifted, whether or not the map heard the lift.
    if (e.isPrimary) for (const [id, kind] of [...s.kinds]) if (id !== e.pointerId && kind === e.pointerType) lose(id);
    // Any glide in flight stops under the finger, one that has not drawn its first frame too (GSAP calls it inactive until
    // then): left running, it turned or zoomed the map under the press and redrew the marks away from under it.
    if (tw.current) stop();
    if (s.pointers.size === 0) s.rect = null;
    s.pointers.set(e.pointerId, local(e));
    s.kinds.set(e.pointerId, e.pointerType);
    // A lift sent to this element after a re-render removed it reaches neither the map nor the window (see lostOnRemoved).
    // The listener is the same function every time, so an element pressed again keeps one.
    e.target.addEventListener('pointerup', lostOnRemoved);
    e.target.addEventListener('pointercancel', lostOnRemoved);
    if (s.pointers.size === 1) {
      s.moved = false;
      s.start = local(e);
      s.downEl = e.target as Element;
      s.pinched = false;
      s.trail = [{ t: e.timeStamp, p: s.start }];
    }
    if (s.pointers.size === 2) {
      const [a, b] = [...s.pointers.values()] as [Pt, Pt];
      s.pinch = pinchOf(a, b);
      s.pinched = true;
      s.moved = true;
    }
    const hd = o.current.hold;
    if (hd) {
      if (s.pointers.size === 1) s.holdPhase = 'idle';
      const el = s.pointers.size === 1 ? hd.target(e.target as Element) : null;
      const effect = stepHold({ type: 'down', pointers: s.pointers.size, onChip: el != null && !(e.pointerType === 'mouse' && e.button !== 0) });
      if (effect === 'arm') {
        s.holdEl = el;
        s.holdId = e.pointerId;
        s.holdAt = [e.clientX, e.clientY];
        s.holdDownAt = performance.now();
        s.holdBlocked = false;
        s.holdDrift = 0;
        s.holdTimer = setTimeout(holdFired, HOLD_MS);
      } else if (effect === 'disarm' || effect === 'close') {
        clearHoldTimer();
        if (effect === 'close') hd.onEnd(null);
      }
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const s = g.current;
    const prev = s.pointers.get(e.pointerId);
    const screen = o.current.screen;
    const c = cam.current;
    const hd = o.current.hold;
    if (prev && hd && s.holdPhase === 'menu') {
      // Keep the finger's stored point current: a second finger landing now pinches from where this one is.
      const at = local(e);
      s.pointers.set(e.pointerId, at);
      s.holdDrift = Math.max(s.holdDrift, Math.hypot(at[0] - s.start[0], at[1] - s.start[1]));
      hd.onMove([e.clientX, e.clientY]);
      return;
    }
    if (!prev || !screen) return;
    const p = local(e);
    if (s.pointers.size === 1) {
      // Under a 6 px slop a press is still a tap; past it, the drag takes the whole distance.
      // A press that may become a hold has a 10 px slop instead; past it the hold is off and the drag takes it all.
      if (!s.moved) {
        const dist = Math.hypot(p[0] - s.start[0], p[1] - s.start[1]);
        if (hd && s.holdPhase === 'pending') {
          s.holdAt = [e.clientX, e.clientY];
          if (stepHold({ type: 'move', dist }) !== 'disarm') return;
          clearHoldTimer();
        } else if (dist < SLOP) return;
        s.moved = true;
        o.current.viewportRef.current?.setPointerCapture(e.pointerId);
      }
      s.pointers.set(e.pointerId, p);
      s.trail.push({ t: e.timeStamp, p });
      if (s.trail.length > 12) s.trail.shift();
      apply(clampNow(hold(screen, planUnder(c, screen, prev), p, c.k, c.angle)), false);
    } else if (s.pointers.size === 2 && s.pinch) {
      s.pointers.set(e.pointerId, p);
      const [a, b] = [...s.pointers.values()] as [Pt, Pt];
      const next = pinchStep(c, screen, s.pinch, a, b);
      s.pinch = next.pinch;
      apply(clampNow(next.camera), false);
    }
  };

  const onPointerUp = (e: Pick<React.PointerEvent, 'type' | 'pointerId' | 'clientX' | 'clientY' | 'timeStamp'>) => {
    const s = g.current;
    if (!s.pointers.has(e.pointerId)) return;
    s.pointers.delete(e.pointerId);
    s.kinds.delete(e.pointerId);
    if (s.pointers.size === 1) s.pinch = null;
    const hd = o.current.hold;
    if (hd) {
      const wasMenu = s.holdPhase === 'menu';
      const effect = stepHold(e.type === 'pointercancel' ? { type: 'cancel' } : { type: 'up', pointers: s.pointers.size, heldMs: performance.now() - s.holdDownAt, drift: s.holdDrift });
      if (effect !== 'none') clearHoldTimer();
      if (effect === 'release') hd.onEnd([e.clientX, e.clientY]);
      else if (effect === 'close' || effect === 'closeTap') hd.onEnd(null);
      // A hold is never a tap and never flings; a slow tap (closeTap) is a tap, so it runs the tap code below, unless the
      // hold was blocked: the note it showed is the answer, and a tap would open the climb over it.
      if (wasMenu && (effect !== 'closeTap' || s.holdBlocked)) {
        s.lastTap = null;
        // A press that stopped a fling or tween left the camera unsettled; this settles it (and does nothing otherwise).
        release();
        return;
      }
    }
    if (s.pointers.size > 0) return;
    if (!s.moved && e.type === 'pointerup') {
      const id = o.current.wallOf(s.downEl);
      const now = performance.now();
      const last = s.lastTap;
      const at = local(e);
      if (!id && last && now - last.t < DOUBLE_TAP_MS && Math.hypot(at[0] - last.at[0], at[1] - last.at[1]) < DOUBLE_TAP_PX) {
        // Double-tap on empty floor: zoom in ×2 about the tap.
        s.lastTap = null;
        const screen = o.current.screen;
        if (screen) {
          const c = cam.current;
          handle.tween(clampNow(hold(screen, planUnder(c, screen, at), at, c.k * 2, c.angle)), { duration: 0.22, ease: 'power2.out' });
        }
        return;
      }
      s.lastTap = id ? null : { t: now, at };
      o.current.onTap(id);
    }
    if (s.moved && !s.pinched && e.type === 'pointerup' && fling(e.timeStamp)) return;
    release();
  };

  /**
   * A finger the map can no longer hear ends as a pointercancel at the map would: no tap, no fling, an open menu closes
   * logging nothing, and the camera settles once no finger is left. Kept, it pinched every later pan about itself and the
   * camera never settled, so the map-first HUD stayed hidden for good (glass-all's fuzz, 2026-12-15).
   */
  const lose = (pointerId: number) => onPointerUp({ type: 'pointercancel', pointerId, clientX: 0, clientY: 0, timeStamp: performance.now() });
  const loseRef = useRef(lose);
  loseRef.current = lose;
  /** On the element a finger went down on: a lift sent to it once a re-render has removed it from the page. */
  const lostOnRemoved = useRef((e: Event) => {
    if (!(e.currentTarget as Node).isConnected) loseRef.current((e as PointerEvent).pointerId);
  }).current;

  /** Turn one 45° step (1 = clockwise), stacking on a turn in flight: the arrow keys and the map's turn buttons. */
  const turnStep = (dir: 1 | -1) => {
    const base = goal.current ?? snapAngle(cam.current.angle);
    handle.tween(clampNow({ ...cam.current, angle: base + dir * SNAP }), { duration: SNAP_MS, ease: 'power2.inOut' });
  };
  /** ← and → turn by 45° steps. Only when the map itself has focus: a focused wall keeps its keys. */
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    turnStep(e.key === 'ArrowRight' ? 1 : -1);
  };

  // The wheel listener registers once (it must be non-passive, so it can't be a React prop). Its
  // settle timer survives re-renders, so a render mid-zoom can't cancel the commit.
  const wheelIdle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** What the wheel burst in progress does, once its first few px say which way the fingers mostly move. */
  const wheelDoes = useRef<'zoom' | 'turn' | null>(null);
  /** The burst's px before it has decided. */
  const wheelSum = useRef<[number, number]>([0, 0]);
  /** Safari's trackpad pinch-and-twist in progress: the camera when it began. */
  const gesture = useRef<Camera | null>(null);
  const { enabled, viewportRef } = options;
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !enabled) return;
    // A trackpad (owner 2026-12-16: turn on the trackpad, no keys): two fingers up and down zoom, sideways turn the map
    // about the screen's middle, a pinch (ctrlKey) zooms. Browsers other than Safari don't report a twist.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const screen = o.current.screen;
      if (!screen) return;
      // Safari can also send its pinch as wheel events; its gesture events already handle it.
      if (gesture.current && e.ctrlKey) return;
      stop();
      const c = cam.current;
      g.current.rect = null;
      // Line-mode wheels (Firefox with a mouse) report lines, not px.
      const unit = e.deltaMode === 1 ? 16 : 1;
      let dx = e.deltaX * unit;
      let dy = e.deltaY * unit;
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      if (e.ctrlKey) wheelDoes.current = 'zoom';
      else if (!wheelDoes.current) {
        // A swipe's first events are tiny and often a little diagonal: decide on the first 6 px, then spend them.
        const sum = wheelSum.current;
        sum[0] += dx;
        sum[1] += dy;
        if (Math.abs(sum[0]) + Math.abs(sum[1]) < 6) {
          clearTimeout(wheelIdle.current);
          wheelIdle.current = setTimeout(() => {
            wheelDoes.current = null;
            wheelSum.current = [0, 0];
          }, 140);
          return;
        }
        wheelDoes.current = Math.abs(sum[0]) > Math.abs(sum[1]) ? 'turn' : 'zoom';
        [dx, dy] = sum;
      } else if (wheelDoes.current === 'zoom' && ax > 4 && ax > ay * 2) wheelDoes.current = 'turn';
      // A new swipe the other way while the last one's momentum still runs: follow the fingers.
      else if (wheelDoes.current === 'turn' && ay > 4 && ay > ax * 2) wheelDoes.current = 'zoom';
      wheelSum.current = [0, 0];
      if (wheelDoes.current === 'turn') {
        // Fingers moving right turn the map the way a drag to the right would.
        const mid: Pt = [screen[0] / 2, screen[1] / 2];
        apply(clampNow(hold(screen, planUnder(c, screen, mid), mid, c.k, c.angle - dx * SWIPE_TURN_PER_PX)), false);
      } else {
        const factor = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015));
        const at = local(e);
        apply(clampNow(hold(screen, planUnder(c, screen, at), at, c.k * factor, c.angle)), false);
      }
      clearTimeout(wheelIdle.current);
      wheelIdle.current = setTimeout(() => {
        wheelDoes.current = null;
        wheelSum.current = [0, 0];
        release();
      }, 140);
    };
    // Safari on a Mac: the trackpad's pinch and twist, with the same gate a touch pinch has before it turns.
    type Gesture = Event & { scale: number; rotation: number; clientX: number; clientY: number };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      // A touch screen's pinch is the pointer handlers' job.
      if (g.current.pointers.size > 0) return;
      stop();
      g.current.rect = null;
      gesture.current = cam.current;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const start = gesture.current;
      const screen = o.current.screen;
      if (!start || !screen) return;
      const { scale, rotation } = e as Gesture;
      const at = local(e as Gesture);
      const c = cam.current;
      apply(clampNow(hold(screen, planUnder(c, screen, at), at, start.k * scale, start.angle + twistPast((rotation * Math.PI) / 180))), false);
    };
    const onGestureEnd = (e: Event) => {
      e.preventDefault();
      if (!gesture.current) return;
      gesture.current = null;
      release();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart);
    el.addEventListener('gesturechange', onGestureChange);
    el.addEventListener('gestureend', onGestureEnd);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('gestureend', onGestureEnd);
      clearTimeout(wheelIdle.current);
    };
  }, [enabled, viewportRef]);

  // Nothing moves after unmount.
  useEffect(
    () => () => {
      clearTimeout(g.current.holdTimer);
      stop();
    },
    [],
  );

  // A lift that lands off the map (a sheet came up over the finger) reaches the window, in the bubble phase, after React
  // has handed the map everything that was for it: a finger still held then is one the map missed. Leaving the page or
  // the app lifts every finger, and the lifts may never come.
  useEffect(() => {
    const missed = (e: PointerEvent) => loseRef.current(e.pointerId);
    const all = () => {
      for (const id of [...g.current.pointers.keys()]) loseRef.current(id);
    };
    const hidden = () => document.visibilityState === 'hidden' && all();
    window.addEventListener('pointerup', missed);
    window.addEventListener('pointercancel', missed);
    window.addEventListener('blur', all);
    window.addEventListener('pagehide', all);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pointerup', missed);
      window.removeEventListener('pointercancel', missed);
      window.removeEventListener('blur', all);
      window.removeEventListener('pagehide', all);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, []);

  /** True when the gesture that just ended moved the map: the click that follows it is not a tap. */
  const dragged = () => g.current.moved;

  return { handle, dragged, turnStep, bind: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onKeyDown } };
}
