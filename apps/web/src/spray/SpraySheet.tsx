// The spray screens' small sheets: log, grade, add to a list, filter, a problem's ⋯, report, a comment's delete, add a
// spray wall. Off: the old Sheet (safety/PersonMenu.tsx), unchanged. Map-first (owner 2026-12-14, no old UI nested in the
// glass screens): the kit's GlassSheet (design/sheetKit.tsx) with its title and close, over a dim scrim that closes it.
// It is portalled to <body>: these sheets open from inside another glass sheet, and a fixed sheet inside one would be
// held by that sheet's backdrop-filter. As the old sheet: a labelled dialog, the title takes the focus, Escape closes it,
// and taps inside do not reach what is behind. It opens half way up, or all the way when what it holds would run past
// the half; dragging it down to the low stop closes it.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { DETENT_FRACTION } from '../design/sheetDetents';
import { GlassSheet, SheetHeadButton, type Detent } from '../design/sheetKit';
import { Sheet } from '../safety/PersonMenu';
import { useSprayGlass } from './glass';

type Props = { title: string; onClose: () => void; children: ReactNode; /** Map-first: 'full' for the long forms (filter, report). */ detent?: Exclude<Detent, 'small'> };

export function SpraySheet({ title, onClose, children, detent = 'half' }: Props) {
  const glass = useSprayGlass();
  if (!glass) return <Sheet title={title} onClose={onClose}>{children}</Sheet>;
  return (
    <GlassModal title={title} onClose={onClose} start={detent}>
      {children}
    </GlassModal>
  );
}

/** The grabber (5 px and its 6 px margin) and the kit's pb-10 under the sheet's body. The body's pt-4 leaves room for
 * the old sheets' -mt-4 (the grade sheet's chart), as the old sheet's header gap did. */
const CHROME = 11 + 40;

function GlassModal({ title, onClose, start, children }: { title: string; onClose: () => void; start: Detent; children: ReactNode }) {
  const [detent, setDetent] = useState<Detent>(start);
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    // Capture, so Escape closes this sheet and not the screen's own sheet underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  useLayoutEffect(() => {
    // At half the sheet shows only its top half of the screen; anything past it would sit below the screen's edge.
    const el = body.current;
    if (!el) return;
    const fit = () => {
      const need = (head.current?.offsetHeight ?? 0) + el.offsetHeight + CHROME;
      if (need > window.innerHeight * DETENT_FRACTION.half) setDetent((d) => (d === 'half' ? 'full' : d));
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return createPortal(
    // React events bubble through portals: keep taps in here from reaching the screen behind.
    // The dialog box is the whole screen (its scrim and its sheet), so it has a size and reads as visible.
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} data-spray-sheet onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} className="fixed inset-0 z-40">
      <div aria-hidden="true" data-spray-scrim onClick={onClose} className="absolute inset-0 bg-black/35" />
      <GlassSheet
        name="spray-sheet"
        detent={detent}
        setDetent={(d) => (d === 'small' ? onClose() : setDetent(d))}
        onClose={onClose}
        header={
          <div ref={head} className="flex items-start gap-3 px-5 pt-3">
            <h2 ref={heading} id={titleId} tabIndex={-1} className="type-title min-w-0 flex-1 break-words outline-none">
              {title}
            </h2>
            <div className="pt-1">
              <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
            </div>
          </div>
        }
      >
        <div ref={body} className="px-4 pt-4">
          {children}
        </div>
      </GlassSheet>
    </div>,
    document.body,
  );
}
