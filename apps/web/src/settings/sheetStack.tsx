// A glass sheet with pages, as in iOS Settings: the root list, and pages pushed inside the same sheet. The header shows
// the page's title, a glass Back once a page is pushed, and the sheet's Close. A page slides in from the right and back
// out to it; with reduced motion the pages swap with a fade. The sheet's scroll box goes back to the top on every push
// and pop, so a long page never opens half way down.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from '@tanstack/react-router';
import { SHEET_PAGE_SPRING, SheetHeadButton } from '../design/sheetKit';
import { fieldKeepsEscape } from '../design/escape';
import { keptPages, useBackLayers } from '../map/backLayers';

/** The pages open in a sheet, root first. Pure, so the push and pop rules can be tested. */
export const pushPage = <P,>(stack: readonly P[], page: P): P[] => [...stack, page];
export const popPage = <P,>(stack: readonly P[]): P[] => (stack.length > 1 ? stack.slice(0, -1) : [...stack]);

export type PageStack<P> = { page: P; depth: number; dir: 1 | -1; push: (p: P) => void; pop: () => void };

/**
 * `start`: a page already pushed when the sheet opens (an address that names it), so the sheet's Back goes to the root;
 * the address is its entry, so the phone's or browser's Back closes the sheet from it. Each page pushed after has its
 * own history entry (map/backLayers.ts), so that Back goes one page back before the sheet closes, and a sheet opened
 * again on one of those entries opens on the pages it had.
 */
export function usePageStack<P>(root: P, start?: P): PageStack<P> {
  const router = useRouter();
  const [pages, setPages] = useState<P[]>(() => {
    const kept = keptPages<P>(router.history.location.state, router.history.location.pathname);
    if (kept) return [root, ...kept];
    return start === undefined || start === root ? [root] : [root, start];
  });
  const [dir, setDir] = useState<1 | -1>(1);
  const push = useCallback((p: P) => {
    setDir(1);
    setPages((s) => pushPage(s, p));
  }, []);
  const pop = useCallback(() => {
    setDir(-1);
    setPages((s) => popPage(s));
  }, []);
  const pushed = pages.slice(1);
  useBackLayers(pushed.length, (n) => {
    setDir(-1);
    setPages((s) => s.slice(0, Math.max(1, s.length - n)));
  }, pushed, start === undefined || start === root ? 0 : 1);
  return { page: pages[pages.length - 1]!, depth: pages.length - 1, dir, push, pop };
}

/**
 * Escape on a pushed page goes back a page. At the root it is left to the sheet host (mapfirst/SheetHost.tsx), which
 * closes the sheet. An open menu or zone card takes it first (GlassMenu's data-menu-scrim, the zone card's
 * data-zone-card), as in the host. The key is marked handled rather than stopped, so the host sees it was used and
 * leaves the sheet open, and other listeners still get it.
 */
export function useSheetEscape(depth: number, pop: () => void) {
  useEffect(() => {
    if (depth === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[data-menu-scrim], [data-zone-card]') || fieldKeepsEscape(e)) return;
      e.preventDefault();
      pop();
    };
    // Capture: this runs before the host's listener on window, whatever order the two were added in.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [depth, pop]);
}

/** The sheet header (the kit preview's layout): Back on a pushed page, the title, Close. */
export function StackHeader({ title, onBack, onClose }: { title: string; onBack?: () => void; onClose: () => void }) {
  return (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      {onBack && (
        <SheetHeadButton name="back" icon="arrowLeftS" label="Back" onTap={onBack} />
      )}
      <h2 className="type-title min-w-0 flex-1 truncate" data-sheet-title>
        {title}
      </h2>
      <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
    </div>
  );
}

/** The current page, keyed by `id`: slides with `dir` (1 = pushed, -1 = popped) and starts scrolled to `scrollTo`. */
export function StackPage({ id, dir, scrollTo = 0, children }: { id: string; dir: 1 | -1; scrollTo?: number; children: ReactNode }) {
  const reduced = useReducedMotion() ?? false;
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(id);
  // Where the pages start in the sheet. The scroll box is the parent (GlassSheet's body), under a header that can change height.
  const top = () => (box.current?.parentElement?.offsetTop ?? 0) - (box.current?.parentElement?.scrollTop ?? 0);
  const before = shown.current === id ? 0 : top(); // read before the new page is in
  // The two pages overlap as they change: the old one is taken out of the flow before the frame is drawn, and put where it
  // was, so it leaves from there. Done here, not by AnimatePresence's popLayout: that adds a stylesheet to the document on
  // every change, and the browser then works out the style of the whole map behind again (60 ms a frame).
  useLayoutEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    box.current!.parentElement?.scrollTo({ top: scrollTo });
    const lift = before - top();
    for (const page of box.current!.children as HTMLCollectionOf<HTMLElement>) {
      if (page.dataset.sheetPage === id) page.style.position = page.style.top = '';
      else if (page.style.position !== 'absolute') Object.assign(page.style, { position: 'absolute', top: `${lift}px`, width: '100%' });
    }
  }, [id, scrollTo]);
  // Variants read `custom` at exit time, so a page leaving on Back slides the right way.
  const variants = {
    enter: (d: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: d * 28 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: d * -28 }),
  };
  return (
    <div ref={box} className="relative">
      <AnimatePresence initial={false} custom={dir}>
        <motion.div
          key={id}
          data-sheet-page={id}
          className="flow-root" // keeps its first row's margin inside, so being pinned on the way out does not shift it
          custom={dir}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={reduced ? { duration: 0.12 } : SHEET_PAGE_SPRING}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
