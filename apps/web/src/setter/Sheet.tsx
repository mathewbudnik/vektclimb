// Every setter sheet, in the glass kit's sheet (design/sheetKit.tsx GlassSheet): a bottom sheet with a grabber, the
// sheet's own heading as its title beside a round glass Close, and the content under it. It opens at half height when
// everything fits there and at full height when not, so a footer is never off the screen. Escape, Close and a tap on
// the dim page behind slide it away; it takes focus when it opens, and the page behind doesn't scroll. At full height
// `footer` stays at the sheet's bottom edge while the content scrolls; at half it follows the content, because the
// kit's sheet keeps its full height and slides down, so its bottom edge is below the screen. An owner with something to
// lose passes onRequestClose: Close, the scrim and Escape ask it first, and false keeps the sheet up where it is (the
// entry sheet shows "Close without saving?" there). Otherwise the sheet asks its owner to close (onClose) once it has
// slid away; an owner that keeps it open from onClose gets it back, showing whatever it shows now. With one sheet open
// over another, Escape closes only the top one (sheetStack). Sheets render into document.body, so a sheet opened from
// inside another stacks beside it.
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as KeyEvent, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GlassSheet, SheetHeadButton, type Detent } from '../design/sheetKit';
import { DETENT_FRACTION, detentOffset } from '../design/sheetDetents';
import { FootContext } from '../design/foot';
import { closeSheet, isTopSheet, openSheet } from './sheetStack';
import './setter.css';

type Props = {
  label: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** A sheet of pages (Settings): its own header in place of the heading, always full height, content edge to edge. Close stays. */
  header?: ReactNode;
  /** Asked before the sheet hides on Close, the scrim or Escape: false keeps it up (the owner shows its own question). */
  onRequestClose?: () => boolean;
};

/** The grabber and the room above and below the header, px: the height the measure leaves out. */
const CHROME = 24;

/** A sheet's first child, when it is the sheet's own <h2>, becomes the title in the header. */
function splitTitle(children: ReactNode): { title: ReactElement<{ className?: string; children?: ReactNode; id?: string }> | null; rest: ReactNode[] } {
  const all = Children.toArray(children);
  const first = all[0];
  if (isValidElement<{ className?: string; children?: ReactNode; id?: string }>(first) && first.type === 'h2') return { title: first, rest: all.slice(1) };
  return { title: null, rest: all };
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

/** The dim page behind. While it fades out it takes no taps, so a tap on the page right after Close lands there. */
function Scrim({ onTap }: { onTap: () => void }) {
  const present = useIsPresent();
  return (
    <motion.button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      data-sheet-scrim
      className={`${present ? 'pointer-events-auto' : 'pointer-events-none'} absolute inset-0 bg-black/45`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
      onClick={onTap}
    />
  );
}

export function Sheet({ label, onClose, children, footer, header: pageHead, onRequestClose }: Props) {
  const pages = pageHead !== undefined;
  const panel = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // State as well as a ref: what is inside draws its main button here (frame.tsx BottomAction).
  const foot = useRef<HTMLDivElement>(null);
  const [footEl, setFootEl] = useState<HTMLDivElement | null>(null);
  const footRef = useRef((el: HTMLDivElement | null) => {
    foot.current = el;
    setFootEl(el);
  }).current;
  const close = useRef(onClose);
  close.current = onClose;
  const mayClose = useRef(onRequestClose);
  mayClose.current = onRequestClose;
  // Full until measured (the same on the server): a footer at the end of tall content is always on the screen.
  const [detent, setDetent] = useState<Detent>('full');
  const [shown, setShown] = useState(true);
  // Close, the scrim and Escape. Read through refs: this is made once, and the Escape listener holds it.
  const shut = useRef(() => {
    if (mayClose.current?.() === false) return;
    setShown(false);
  }).current;
  // Closes asked for. An owner that closes the sheet unmounts it in the same render as this count goes up; one that
  // keeps it (a question first) renders it again, and then it comes back up.
  const [asked, setAsked] = useState(0);
  const slidAway = () => {
    close.current();
    setAsked((n) => n + 1);
  };
  useEffect(() => {
    if (asked === 0) return;
    setShown(true);
    panel.current?.focus({ preventScroll: true });
  }, [asked]);

  useEffect(() => {
    // On close, focus goes back to what opened the sheet.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus({ preventScroll: true });
    const id = {};
    openSheet(id, document.body);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopSheet(id)) shut();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      closeSheet(id, document.body);
      document.removeEventListener('keydown', onKey);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [shut]);

  // Half height when the header, the content and the footer all fit there; content that grows past it goes full.
  // Measured again when a kept sheet comes back up (its content is drawn afresh).
  useLayoutEffect(() => {
    const el = content.current;
    if (!shown || !el || pages) return;
    const fits = () => (head.current?.offsetHeight ?? 0) + el.offsetHeight + (foot.current?.offsetHeight ?? 0) + CHROME <= window.innerHeight * DETENT_FRACTION.half;
    setDetent(fits() ? 'half' : 'full');
    const ro = new ResizeObserver(() => {
      if (!fits()) setDetent('full');
    });
    ro.observe(el);
    if (foot.current) ro.observe(foot.current);
    return () => ro.disconnect();
  }, [shown, pages]);

  const { title, rest } = splitTitle(children);
  const header = (
    <div ref={head} className="flex items-center gap-3 px-5 pt-3 pb-1">
      {pages ? (
        <div className="min-w-0 flex-1">{pageHead}</div>
      ) : title ? (
        <h2 id={title.props.id} className={`type-title min-w-0 flex-1 text-balance ${title.props.className?.includes('flex') ? 'flex items-center gap-2' : ''}`}>
          {title.props.children}
        </h2>
      ) : (
        <span className="flex-1" />
      )}
      <div className="shrink-0">
        <SheetHeadButton name="close" icon="close" label="Close" onTap={shut} />
      </div>
    </div>
  );

  const sheet = (
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} onKeyDown={keepTab} className="pointer-events-none fixed inset-0 z-40 outline-none">
      <AnimatePresence onExitComplete={slidAway}>
        {shown && <Scrim key="scrim" onTap={shut} />}
        {shown && (
          <GlassSheet key="sheet" name="setter" detent={detent} setDetent={setDetent} onClose={shut} header={header}>
            <div className={`-mb-10 flex flex-col ${detent === 'full' ? 'min-h-[calc(100%+2.5rem)]' : ''}`}>
              <FootContext.Provider value={footEl}>
                <div ref={content} className={pages ? '' : 'flex flex-col gap-3 px-5 pt-2 pb-6'}>{rest}</div>
              </FootContext.Provider>
              {/* Pulled down part way, a sheet of pages keeps its button on the screen. */}
              <div ref={footRef} data-sheet-foot style={pages && detent !== 'full' ? { bottom: detentOffset(detent, window.innerHeight) - 40 } : undefined} className="sticky -bottom-10 mt-auto border-t border-white/[0.08] bg-[var(--gk-sheet-fill)] px-5 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] empty:hidden">{footer}</div>
            </div>
          </GlassSheet>
        )}
      </AnimatePresence>
    </div>
  );
  // Into the page's body, so a sheet opened from inside another (or from inside the map) is never under a transform.
  return typeof document === 'undefined' ? sheet : createPortal(sheet, document.body);
}
