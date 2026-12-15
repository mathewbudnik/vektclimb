// A photo you can pinch, wheel and button-zoom, and pan. The photo and its children (an SVG in photo pixels) sit in one layer that is
// moved with a CSS transform. The view lives in a ref and is painted straight onto the layer, so a finger move renders nothing in React.
import type { PhotoSize, Pt } from '@vekt/shared';
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Crosshair } from '../design/Frame';
import { REMIX } from '../design/remixIcons';
import { initialGesture, step, type GestureState, type Intent, type Mode, type PointerIn, type Target } from './gesture';
import { viewerHelp } from './holdsCopy';
import { clampView, fitView, frameView, panBy, pinchView, toNorm, toPhotoPx, zoomAt, type Bounds, type Size, type View } from './viewer';
import { GlassIconButton, useSprayGlass } from './glass';

export type Settled = { k: number; zoomed: boolean };
export type KeyContext = { view: View; k: number; /** The middle of what is on screen, as a fraction of the photo. */ centre: Pt };

type Props = {
  photo: PhotoSize;
  url: string;
  alt: string;
  mode: Mode;
  touch: 'none' | 'pan-y';
  className?: string;
  style?: CSSProperties;
  /** Drawn in photo pixels over the photo: one `<svg viewBox="0 0 W H">`. */
  children?: ReactNode;
  /** Every intent after the viewer has acted on pan and pinch itself, with the view as it is now. */
  onIntent?: (intent: Intent, view: View) => void;
  /** What a finger landing at `norm` (a fraction of the photo) is on. Edit mode only. */
  findTarget?: (norm: Pt, k: number) => Target;
  /** Once a gesture, a wheel turn or a button has finished. */
  onSettle?: (s: Settled) => void;
  /** First look at a key on the viewer; return true when handled. */
  onKey?: (e: ReactKeyboardEvent, ctx: KeyContext) => boolean;
  /** 'gated' (a page that scrolls): the wheel zooms only with ctrl or cmd held (trackpad pinch) or once already zoomed. */
  wheel?: 'always' | 'gated';
  /** The line a screen reader hears about the viewer. Default: the hold editor's. */
  help?: string;
  /** Open on these holds, not the whole photo (Fit still shows all of it). */
  frame?: Bounds | null;
  /** Where the zoom buttons sit. */
  controls?: 'top' | 'bottom';
};

const BTN =
  'vekt-press grid size-11 min-h-11 min-w-11 place-items-center rounded-full bg-bg/90 text-fg ring-1 ring-inset ring-hair-strong outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';
const ZOOM_STEP = 1.5;
const KEY_PAN_PX = 40;
const ANIMATE_MS = 160;

const motionOk = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
const sameK = (a: number, b: number) => Math.abs(a - b) < 1e-6;

function Glyph({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const PLUS = 'M11 11V5h2v6h6v2h-6v6h-2v-6H5v-2h6Z';
const MINUS = 'M5 11h14v2H5v-2Z';

export function PhotoViewer({ photo, url, alt, mode, touch, className = '', style, children, onIntent, findTarget, onSettle, onKey, wheel = 'always', help, frame = null, controls = 'bottom' }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const screen = useRef<Size>({ w: 0, h: 0 });
  const gesture = useRef<GestureState>(initialGesture);
  const pinch = useRef<{ a0: Pt; b0: Pt; view: View } | null>(null);
  const wheelTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const glass = useSprayGlass();
  const helpId = useId();
  const size: Size = { w: photo.width, h: photo.height };

  // The props the handlers need, current as of the last render, so the handlers themselves never change.
  const latest = useRef({ mode, onIntent, findTarget, onSettle, onKey, size, wheel, frame });
  latest.current = { mode, onIntent, findTarget, onSettle, onKey, size, wheel, frame };
  /** Where the viewer opens, and what "not zoomed" is measured against. */
  const home = useCallback((sz: Size): View => (latest.current.frame ? frameView(sz, screen.current, latest.current.frame) : fitView(sz, screen.current)), []);

  const paint = useCallback((v: View, animate = false) => {
    view.current = v;
    const el = layer.current;
    if (!el) return;
    el.style.transition = animate && motionOk() ? `transform ${ANIMATE_MS}ms ease-out` : 'none';
    el.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
  }, []);

  const settle = useCallback((v: View) => {
    const { size: sz, onSettle: cb } = latest.current;
    cb?.({ k: v.k, zoomed: v.k > home(sz).k * 1.01 });
  }, [home]);

  // Refit when the box changes size: stay at fit if it was at fit, otherwise keep the view inside the new limits.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      const sz = latest.current.size;
      const before = view.current && screen.current.w > 0 ? home(sz) : null;
      screen.current = { w: r.width, h: r.height };
      const v = !view.current || (before && sameK(view.current.k, before.k)) ? home(sz) : clampView(view.current, sz, screen.current);
      paint(v);
      setReady(true);
      settle(v);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      ro.disconnect();
      view.current = null;
    };
  }, [photo.width, photo.height, frame?.join(), paint, settle, home]); // eslint-disable-line react-hooks/exhaustive-deps

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = box.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const apply = (intent: Intent) => {
    const v = view.current;
    if (!v) return;
    const sz = latest.current.size;
    if (intent.kind === 'pan') paint(panBy(v, intent.dx, intent.dy, sz, screen.current));
    else if (intent.kind === 'pinch') {
      const start = pinch.current && pinch.current.a0[0] === intent.a0[0] && pinch.current.a0[1] === intent.a0[1] && pinch.current.b0[0] === intent.b0[0] && pinch.current.b0[1] === intent.b0[1] ? pinch.current : null;
      pinch.current = start ?? { a0: intent.a0, b0: intent.b0, view: v };
      paint(pinchView(pinch.current.view, intent.a0, intent.b0, intent.a1, intent.b1, sz, screen.current));
    }
    if (view.current) latest.current.onIntent?.(intent, view.current);
  };

  const feed = (e: PointerIn) => {
    const r = step(gesture.current, e, latest.current.mode);
    gesture.current = r.state;
    r.intents.forEach(apply);
    if (r.state.phase === 'idle') {
      pinch.current = null;
      if (view.current && (e.type === 'up' || e.type === 'cancel')) settle(view.current);
    }
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const [x, y] = local(e);
    let target: Target | undefined;
    const { mode: m, findTarget: find, size: sz } = latest.current;
    if (m === 'edit' && find && view.current) target = find(toNorm(toPhotoPx(view.current, [x, y]), sz), view.current.k);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Not every environment can capture; the gesture still works while the finger stays on the viewer.
    }
    feed({ type: 'down', id: e.pointerId, x, y, t: e.timeStamp, ...(target ? { target } : {}) });
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const [x, y] = local(e);
    feed({ type: 'move', id: e.pointerId, x, y, t: e.timeStamp });
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    const [x, y] = local(e);
    feed({ type: 'up', id: e.pointerId, x, y, t: e.timeStamp });
  };
  const onPointerCancel = (e: ReactPointerEvent) => {
    const [x, y] = local(e);
    feed({ type: 'cancel', id: e.pointerId, x, y, t: e.timeStamp });
  };

  // React's onWheel is passive, so the wheel listener is added by hand: it must stop the page from scrolling while the photo zooms.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const v = view.current;
      if (!v) return;
      const { size: sz, wheel: policy } = latest.current;
      if (policy === 'gated' && !e.ctrlKey && !e.metaKey && v.k <= home(sz).k * 1.01) return;
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const next = zoomAt(v, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015)), local(e), latest.current.size, screen.current);
      paint(next);
      clearTimeout(wheelTimer.current);
      wheelTimer.current = setTimeout(() => view.current && settle(view.current), 150);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      clearTimeout(wheelTimer.current);
    };
  }, [paint, settle, home]);

  const zoomBy = (factor: number) => {
    const v = view.current;
    if (!v) return;
    const next = zoomAt(v, factor, [screen.current.w / 2, screen.current.h / 2], latest.current.size, screen.current);
    paint(next, true);
    settle(next);
  };
  const fit = () => {
    if (!view.current) return;
    const next = fitView(latest.current.size, screen.current);
    paint(next, true);
    settle(next);
  };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
    const v = view.current;
    if (!v) return;
    const sz = latest.current.size;
    const centre = toNorm(toPhotoPx(v, [screen.current.w / 2, screen.current.h / 2]), sz);
    if (latest.current.onKey?.(e, { view: v, k: v.k, centre })) {
      e.preventDefault();
      return;
    }
    const pan = (dx: number, dy: number) => {
      paint(panBy(v, dx, dy, sz, screen.current));
      settle(view.current!);
    };
    switch (e.key) {
      case 'ArrowLeft':
        return void (e.preventDefault(), pan(KEY_PAN_PX, 0));
      case 'ArrowRight':
        return void (e.preventDefault(), pan(-KEY_PAN_PX, 0));
      case 'ArrowUp':
        return void (e.preventDefault(), pan(0, KEY_PAN_PX));
      case 'ArrowDown':
        return void (e.preventDefault(), pan(0, -KEY_PAN_PX));
      case '+':
      case '=':
        return void (e.preventDefault(), zoomBy(ZOOM_STEP));
      case '-':
      case '_':
        return void (e.preventDefault(), zoomBy(1 / ZOOM_STEP));
      case '0':
        return void (e.preventDefault(), fit());
    }
  };

  return (
    <div
      ref={box}
      role="application"
      aria-label={alt}
      aria-describedby={helpId}
      tabIndex={0}
      data-photo-viewer={mode}
      className={`group relative select-none overflow-hidden outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg ${touch === 'none' ? 'touch-none' : 'touch-pan-y'} ${className}`}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onPointerCancel}
      onKeyDown={onKeyDown}
    >
      <div ref={layer} className="absolute top-0 left-0 will-change-transform" style={{ width: photo.width, height: photo.height, transformOrigin: '0 0', visibility: ready ? 'visible' : 'hidden' }}>
        <img data-spray-photo src={url} alt="" width={photo.width} height={photo.height} draggable={false} className="block max-w-none select-none" style={{ width: photo.width, height: photo.height }} />
        {children}
      </div>
      {mode === 'edit' && <Crosshair className="top-1/2 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 group-focus-visible:block" />}
      <p id={helpId} className="sr-only">{help ?? viewerHelp(mode)}</p>
      <div className={`absolute right-2 flex gap-2 ${controls === 'top' ? 'top-2' : 'bottom-2'}`} onPointerDown={(e) => e.stopPropagation()}>
        {glass ? (
          <>
            <GlassIconButton label="Zoom out" glyph={<Glyph d={MINUS} />} onClick={() => zoomBy(1 / ZOOM_STEP)} />
            <GlassIconButton label="Zoom in" icon="add" onClick={() => zoomBy(ZOOM_STEP)} />
            <GlassIconButton label="Fit" icon="fit" onClick={fit} />
          </>
        ) : (
          <>
            <button type="button" aria-label="Zoom out" className={BTN} onClick={() => zoomBy(1 / ZOOM_STEP)}>
              <Glyph d={MINUS} />
            </button>
            <button type="button" aria-label="Zoom in" className={BTN} onClick={() => zoomBy(ZOOM_STEP)}>
              <Glyph d={PLUS} />
            </button>
            <button type="button" aria-label="Fit" className={BTN} onClick={fit}>
              <Glyph d={REMIX.fit} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
