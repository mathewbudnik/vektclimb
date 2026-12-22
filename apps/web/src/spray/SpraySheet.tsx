// The spray screens' small sheets: log, grade, add to a list, filter, a problem's ⋯, report, a comment's delete, add a
// spray wall. Off: the old Sheet (safety/PersonMenu.tsx), unchanged. Map-first (owner 2026-12-14, no old UI nested in the
// glass screens): the kit's GlassSheet (design/sheetKit.tsx) with its title and close, over a dim scrim that closes it.
// It is portalled to <body>: these sheets open from inside another glass sheet, and a fixed sheet inside one would be
// held by that sheet's backdrop-filter. As the old sheet: a labelled dialog, the title takes the focus, Escape closes it,
// and taps inside do not reach what is behind. It opens half way up, or all the way when what it holds would run past
// the half; dragging it down to the low stop closes it. Close, the scrim, Escape and that drag slide it away on the spring
// that opened it and fade the scrim (as setter/Sheet.tsx), and the owner hears onClose once it has gone.
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as KeyEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { DETENT_FRACTION } from '../design/sheetDetents';
import { GlassSheet, SheetHeadButton, type Detent } from '../design/sheetKit';
import { Sheet } from '../safety/PersonMenu';
import { useSprayGlass } from './glass';

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Map-first: 'full' for the long forms (filter, report). */
  detent?: Exclude<Detent, 'small'>;
  /** Map-first: closing goes back a step inside this same sheet (the hold picker to the filters), so the content changes in place with no slide. */
  back?: boolean;
};

export function SpraySheet({ title, onClose, children, detent = 'half', back = false }: Props) {
  const glass = useSprayGlass();
  if (!glass) return <Sheet title={title} onClose={onClose}>{children}</Sheet>;
  return (
    <GlassModal title={title} onClose={onClose} start={detent} back={back}>
      {children}
    </GlassModal>
  );
}

/** What Tab stops on inside a sheet. */
const STOPS = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Tab from the last stop goes to the first, and Shift+Tab from the first to the last, so focus stays in the sheet. */
function keepTab(e: KeyEvent<HTMLElement>) {
  const box = e.currentTarget;
  // A sheet opened from inside this one is portalled beside it; its keys bubble here through React and are its own.
  if (e.key !== 'Tab' || !box.contains(e.target as Node)) return;
  const stops = [...box.querySelectorAll<HTMLElement>(STOPS)].filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0);
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (!first || !last) return e.preventDefault();
  const at = document.activeElement;
  // Before the first stop counts too: the sheet itself or its title, which take the focus when it opens.
  const before = at === first || (at instanceof Node && !!(first.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_PRECEDING));
  if (e.shiftKey && before) (e.preventDefault(), last.focus());
  else if (!e.shiftKey && at === last) (e.preventDefault(), first.focus());
}

/** The grabber (5 px and its 6 px margin) and the kit's pb-10 under the sheet's body. The body's pt-4 leaves room for
 * the old sheets' -mt-4 (the grade sheet's chart), as the old sheet's header gap did. */
const CHROME = 11 + 40;

/** The dim page behind. While it fades out it takes no taps, so a tap on the page right after Close lands there. */
function Scrim({ onTap }: { onTap: () => void }) {
  const present = useIsPresent();
  return (
    <motion.div
      aria-hidden="true"
      data-spray-scrim
      onClick={onTap}
      className={`${present ? 'pointer-events-auto' : 'pointer-events-none'} absolute inset-0 bg-black/35`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
    />
  );
}

function GlassModal({ title, onClose, start, back, children }: { title: string; onClose: () => void; start: Detent; back: boolean; children: ReactNode }) {
  const [detent, setDetent] = useState<Detent>(start);
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const stepBack = useRef(back);
  stepBack.current = back;
  const [shown, setShown] = useState(true);
  const shut = useRef(() => (stepBack.current ? close.current() : setShown(false))).current;
  // An owner that closes the sheet unmounts it once it has slid away; one that keeps it renders it again, and it comes back up.
  const [asked, setAsked] = useState(0);
  const slidAway = () => {
    close.current();
    setAsked((n) => n + 1);
  };
  useEffect(() => {
    if (asked === 0) return;
    setShown(true);
    heading.current?.focus({ preventScroll: true });
  }, [asked]);
  useEffect(() => {
    // On close, focus goes back to what opened the sheet.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    heading.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    // Capture, so Escape closes this sheet and not the screen's own sheet underneath. Not while it slides away.
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      shut();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [shown, shut]);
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
  }, [shown]);
  return createPortal(
    // React events bubble through portals: keep taps in here from reaching the screen behind.
    // The dialog box is the whole screen (its scrim and its sheet), so it has a size and reads as visible.
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} data-spray-sheet onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onKeyDown={keepTab} className="pointer-events-none fixed inset-0 z-40">
      <AnimatePresence onExitComplete={slidAway}>
        {shown && <Scrim key="scrim" onTap={shut} />}
        {shown && (
          <GlassSheet
            key="sheet"
            name="spray-sheet"
            detent={detent}
            setDetent={(d) => (d === 'small' ? shut() : setDetent(d))}
            onClose={shut}
            header={
              <div ref={head} className="flex items-center gap-3 px-5 pt-3">
                <h2 ref={heading} id={titleId} tabIndex={-1} className="type-title min-w-0 flex-1 break-words outline-none">
                  {title}
                </h2>
                <SheetHeadButton name="close" icon="close" label="Close" onTap={shut} />
              </div>
            }
          >
            <div ref={body} className="px-4 pt-4">
              {children}
            </div>
          </GlassSheet>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
