import { Children, useCallback, useEffect, useRef, useState, type AriaRole, type KeyboardEventHandler, type ReactNode } from 'react';

type Props = {
  label?: string;
  role?: AriaRole;
  /** Child to keep in view: it is scrolled to the center when this changes, and on mount. */
  activeIndex?: number;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  className?: string;
  children: ReactNode;
};

const FADE = 16;

/**
 * One horizontal row of chips for a phone: it scrolls sideways (children snap to the start, no
 * scrollbar), fades 16 px on a side only while more lies beyond it, and keeps the active chip in view.
 */
export function ChipRow({ label, role, activeIndex, onKeyDown, className, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ start: false, end: false });
  const count = Children.count(children);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const start = el.scrollLeft > 1;
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setMore((m) => (m.start === start && m.end === end ? m : { start, end }));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // A child that changes width (a count ticking over) changes scrollWidth without resizing the scroller.
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => ro.disconnect();
  }, [measure, count]);

  useEffect(measure, [measure, count]);

  useEffect(() => {
    if (activeIndex === undefined) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = ref.current;
    const child = el?.children[activeIndex] as HTMLElement | undefined;
    if (!el || !child) return;
    const left = Math.max(0, child.offsetLeft - (el.clientWidth - child.offsetWidth) / 2);
    el.scrollTo({ left, behavior: reduced ? 'auto' : 'smooth' });
  }, [activeIndex]);

  const stops = `${more.start ? 'transparent' : '#000'}, #000 ${FADE}px, #000 calc(100% - ${FADE}px), ${more.end ? 'transparent' : '#000'}`;
  const mask = `linear-gradient(to right, ${stops})`;

  return (
    <div
      ref={ref}
      role={role}
      aria-label={label}
      data-chip-row=""
      onKeyDown={onKeyDown}
      onScroll={measure}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
      className={['relative flex snap-x snap-proximity gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', className].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  );
}
