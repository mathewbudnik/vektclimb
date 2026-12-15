// The one GlassSheet behind the profile and session sheets, with a stack of pages inside it. A session row on a profile
// replaces the sheet's content with that session, Back returns (Apple Maps: a place opened from a list takes over the
// card); the session's climber opens their profile the same way. Never a sheet opened over a sheet. Each page keeps its
// scroll and its Show all: going back puts it where it was. Escape steps back a page before the sheet closes, as the
// climb and feed sheets do. Scrolling a page down folds the header's second line away (adaptive chrome).
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { GlassSheet, type Detent } from '../design/sheetKit';
import { SessionBody, SessionHeader } from '../sessions/SessionSheetPage';
import { ProfileBody, ProfileHeader } from './ProfilePage';

/** A page in the stack. A profile page remembers whether its session list was opened in full. */
export type SheetPage = { kind: 'profile'; userId?: string; allSessions?: boolean } | { kind: 'session'; id: string };

const pageKey = (p: SheetPage) => (p.kind === 'profile' ? `profile:${p.userId ?? 'me'}` : `session:${p.id}`);

/** The climb sheet's page spring (climbsheet/ClimbSheet.tsx), so every sheet's pages move alike. */
const SPRING = { type: 'spring', stiffness: 520, damping: 44 } as const;

/** The box a GlassSheet scrolls its children in. */
function scrollerOf(el: HTMLElement | null): HTMLElement | null {
  for (let n = el?.parentElement ?? null; n; n = n.parentElement) {
    const y = getComputedStyle(n).overflowY;
    if (y === 'auto' || y === 'scroll') return n;
  }
  return null;
}

/**
 * One page of the stack. A pushed page comes in from the right and the old one leaves to the left; Back the other way
 * (AnimatePresence's `custom` gives a leaving page the current direction). Reduced motion: a fade only. On mount the
 * page puts the sheet's scroll where it was left (the top for a new page).
 */
function PageFrame({ depth, dir, scrollTo, children }: { depth: number; dir: number; scrollTo: number; children: ReactNode }) {
  const reduced = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = scrollerOf(ref.current);
    if (box) box.scrollTop = scrollTo;
  }, []); // only when the page first shows: after that the climber scrolls it
  const shift = reduced ? 0 : 28;
  const variants = {
    enter: (dir: number) => ({ x: shift * dir, opacity: 0 }),
    shown: { x: 0, opacity: 1, transition: reduced ? { duration: 0.12 } : SPRING },
    gone: (dir: number) => ({ x: -shift * dir, opacity: 0, transition: { duration: reduced ? 0.08 : 0.12 } }),
  };
  return (
    <motion.div ref={ref} data-sheet-page={depth} custom={dir} variants={variants} initial="enter" animate="shown" exit="gone">
      {children}
    </motion.div>
  );
}

export function SheetPages({ name, first, startDetent, onClose }: { name: string; first: SheetPage; startDetent: Detent; onClose: () => void }) {
  const [detent, setDetent] = useState<Detent>(startDetent);
  const [stack, setStack] = useState<SheetPage[]>([first]);
  const [dir, setDir] = useState(1);
  const [collapsed, setCollapsed] = useState(false);
  // Scroll of each page under the top one, by depth, so Back lands where the climber left it.
  const saved = useRef<number[]>([]);
  const probe = useRef<HTMLSpanElement>(null);
  const page = stack[stack.length - 1]!;
  const depth = stack.length;

  const push = (next: SheetPage) => {
    saved.current[depth - 1] = scrollerOf(probe.current)?.scrollTop ?? 0;
    setDir(1);
    // A second tap on the row while the old page is still leaving must not stack the same page twice.
    setStack((s) => (pageKey(s[s.length - 1]!) === pageKey(next) ? s : [...s, next]));
  };
  const pop = useCallback(() => {
    setDir(-1);
    setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  }, []);
  const back = depth > 1 ? pop : undefined;
  const showAll = () => setStack((s) => s.map((p, i) => (i === s.length - 1 && p.kind === 'profile' ? { ...p, allSessions: true } : p)));

  // Escape: with the Climber DNA unravelled it is the DNA's (it winds the helix up) and the sheet stays; on a pushed page
  // it steps back. The shell's sheet host closes the sheet on an Escape nobody took (it skips defaultPrevented), and
  // this listener on the document runs before the host's on the window. An open glass menu keeps Escape for itself.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[data-menu-scrim]')) return;
      if (probe.current?.closest('[data-sheet]')?.querySelector('[data-dna-wind]')) e.preventDefault();
      else if (depth > 1) {
        e.preventDefault();
        pop();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [depth, pop]);

  useLayoutEffect(() => {
    const box = scrollerOf(probe.current);
    if (!box) return;
    // Two thresholds, so a scroll resting near one does not flicker the header.
    const onScroll = () => setCollapsed((c) => (c ? box.scrollTop > 8 : box.scrollTop > 40));
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => box.removeEventListener('scroll', onScroll);
  }, []);
  const header =
    page.kind === 'profile' ? (
      <ProfileHeader userId={page.userId} collapsed={collapsed} onBack={back} onClose={onClose} />
    ) : (
      <SessionHeader id={page.id} onBack={back} onClose={onClose} />
    );

  return (
    <GlassSheet name={name} detent={detent} setDetent={setDetent} onClose={onClose} header={header}>
      <span ref={probe} aria-hidden className="block h-0" />
      <AnimatePresence mode="wait" initial={false} custom={dir}>
        <PageFrame key={`${depth}:${pageKey(page)}`} depth={depth} dir={dir} scrollTo={dir < 0 ? (saved.current[depth - 1] ?? 0) : 0}>
          {page.kind === 'profile' ? (
            <ProfileBody userId={page.userId} allSessions={page.allSessions === true} onShowAll={showAll} onSession={(id) => push({ kind: 'session', id })} />
          ) : (
            <SessionBody id={page.id} onClimber={(userId) => push({ kind: 'profile', userId })} />
          )}
        </PageFrame>
      </AnimatePresence>
    </GlassSheet>
  );
}
