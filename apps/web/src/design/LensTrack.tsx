// A row of choices with the liquid glass lens (design/lens.ts) as its selection: the tab bar and the segmented control
// (design/GlassSegmented.tsx) are built on it. Press an item and the lens lifts and magnifies it; slide along the row and
// it rides the finger; let go on another item and that one is picked (press, slide, let go: the owner's 12-17 pick).
//
// The items stay the real controls (links, buttons, radios), so a tap, Enter and Space are theirs. A slide that ends on a
// different item from the one pressed is picked here (`onSlide`), since the browser sends that click to the row, not to
// an item. No pointer capture: it would send the tap's click to the row too, so the slide is followed from the window.
//
// `renderItem(item, i, mirror)` draws an item; with `mirror` true it draws the copy inside the lens, which must be plain
// (no links, no data-* the tests read, no ids): it is aria-hidden.
//
// `transient`: a row with no picked item (the map's dock): the lens shows only while a finger is down and fades once it
// settles. `cancelWhen`: the press now belongs to something else (a hold that opened a menu), so the slide picks nothing.
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';
import { haptics } from './haptics';
import { createLens, nearestItem, type Lens, type Rect } from './lens';
import './glass.css';

/** A finger that travels this far is a slide, not a tap. */
const SLIDE_PX = 8;

export function LensTrack<T>({
  items,
  selected,
  onSlide,
  renderItem,
  className,
  rowClassName,
  lensClassName,
  style,
  radius,
  touchAction = 'pan-y',
  as: Row = 'div',
  dataAttr,
  rowProps,
  transient = false,
  cancelWhen,
}: {
  items: readonly T[];
  /** The picked item, or -1 for none (the lens hides). */
  selected: number;
  /** A slide let go on item i (not the one pressed). */
  onSlide: (i: number) => void;
  renderItem: (item: T, i: number, mirror: boolean) => ReactNode;
  /** The track (the glass around the row). */
  className?: string;
  /** The row's layout; the mirror copy is laid out with the same classes. */
  rowClassName?: string;
  lensClassName?: string;
  style?: CSSProperties;
  radius?: number;
  touchAction?: CSSProperties['touchAction'];
  as?: 'div' | 'ul';
  dataAttr?: Record<string, string>;
  rowProps?: Record<string, string | undefined>;
  transient?: boolean;
  cancelWhen?: () => boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLElement>(null);
  const lensEl = useRef<HTMLDivElement>(null);
  const magEl = useRef<HTMLDivElement>(null);
  const lens = useRef<Lens | null>(null);
  const reduced = useReducedMotion() ?? false;
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const slide = useRef(onSlide);
  slide.current = onSlide;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const cancelRef = useRef(cancelWhen);
  cancelRef.current = cancelWhen;

  /** Each item's box in the track: the row's direct children, in order. */
  const rects = (): Rect[] => {
    const t = track.current?.getBoundingClientRect();
    const kids = row.current ? ([...row.current.children] as HTMLElement[]) : [];
    if (!t) return [];
    return kids.map((k) => {
      const r = k.getBoundingClientRect();
      return { x: r.left - t.left, y: r.top - t.top, w: r.width, h: r.height };
    });
  };
  const rowAt = () => {
    const t = track.current?.getBoundingClientRect();
    const r = row.current?.getBoundingClientRect();
    return t && r ? { x: r.left - t.left, y: r.top - t.top } : { x: 0, y: 0 };
  };

  useLayoutEffect(() => {
    if (!lensEl.current) return;
    const l = createLens({ lens: lensEl.current, mag: magEl.current, rects, row: rowAt, radius, reduced: () => reducedRef.current });
    lens.current = l;
    l.snap(selectedRef.current);
    // The mirror copy is laid out at the row's size, so its items line up with the real ones.
    const size = () => {
      const r = row.current;
      if (magEl.current && r) {
        magEl.current.style.width = `${r.offsetWidth}px`;
        magEl.current.style.height = `${r.offsetHeight}px`;
      }
      if (!l.pressing) l.snap();
    };
    size();
    const ro = new ResizeObserver(size);
    if (track.current) ro.observe(track.current);
    void document.fonts?.ready.then(size);
    return () => {
      ro.disconnect();
      l.destroy();
    };
    // Built once; it reads the live rows and props through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    lens.current?.to(selected);
  }, [selected, items.length]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !track.current) return;
    // The press is this row's: not the map's pan or a sheet's header drag.
    e.stopPropagation();
    const t = track.current.getBoundingClientRect();
    const at = (x: number, y: number) => nearestItem(rects(), x - t.left, y - t.top);
    const start = at(e.clientX, e.clientY);
    if (start < 0) return;
    const id = e.pointerId;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let slid = false;
    let over = start;
    lens.current?.press(start);
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (cancelRef.current?.()) {
        stop();
        lens.current?.release(start);
        return;
      }
      if (!slid && Math.hypot(ev.clientX - x0, ev.clientY - y0) > SLIDE_PX) slid = true;
      lens.current?.follow(ev.clientX - t.left, ev.clientY - t.top);
      const now = at(ev.clientX, ev.clientY);
      if (slid && now !== over) {
        over = now;
        haptics.selectionChanged();
      }
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      stop();
      if (ev.type === 'pointercancel' || cancelRef.current?.()) {
        lens.current?.release(transient ? start : selectedRef.current);
        return;
      }
      const i = at(ev.clientX, ev.clientY);
      const picked = slid && i >= 0 && i !== start;
      // A tap lets the item's own click pick it; until the parent re-renders, settle where it will land.
      lens.current?.release(picked || !slid || transient ? i : selectedRef.current);
      if (picked) slide.current(i);
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  return (
    <div ref={track} {...dataAttr} data-lens-track="" data-lens-transient={transient || undefined} className={`relative isolate ${className ?? ''}`} style={{ touchAction, ...style }} onPointerDown={onPointerDown} onDragStart={(e) => e.preventDefault()}>
      <Row ref={row as never} {...rowProps} className={rowClassName}>
        {items.map((it, i) => renderItem(it, i, false))}
      </Row>
      <div ref={lensEl} aria-hidden="true" data-glass-lens-sel="" className={`vekt-lens ${lensClassName ?? ''}`}>
        <div ref={magEl} className={`vekt-lens-mag ${rowClassName ?? ''}`}>
          {items.map((it, i) => (
            <div key={i} className="contents">
              {renderItem(it, i, true)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
