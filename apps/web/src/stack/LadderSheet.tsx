// The ladder on phones: the floor stack in a bottom sheet, opened from the league card's
// "See the ladder". Built like WeekResult (motion/react, focus on open), with a grab handle and a scrim.
import { motion, useReducedMotion } from 'motion/react';
import { startTransition, useEffect, useRef, useState, type ReactNode } from 'react';

export function LadderSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const reduced = useReducedMotion() ?? false;
  // Captured while rendering: the page goes inert on this commit, which can blur the opener before effects run.
  const opener = useRef<HTMLElement | null>(null);
  if (opener.current === null && typeof document !== 'undefined') opener.current = document.activeElement as HTMLElement | null;
  const close = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  // The stack mounts once the sheet has slid in (at once under reduced motion), as a transition, so
  // its render never shares a frame with the slide on slow phones. Until then the sheet shows a calm line.
  const [ready, setReady] = useState(reduced);
  const settle = () => void (ready || startTransition(() => setReady(true)));
  useEffect(() => {
    // Focus goes to Close on open and back to whatever opened the sheet when it closes.
    const from = opener.current;
    close.current?.focus({ preventScroll: true });
    return () => {
      // If the opener is gone (the window went wide), fall back to the focused floor chip.
      const target = from?.isConnected ? from : document.querySelector<HTMLElement>('[data-floor-pick][aria-pressed="true"]');
      target?.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      if (e.key !== 'Tab' || !sheet.current) return;
      // The Frame's header and tab bar sit outside the inert page: wrap Tab at the sheet's ends.
      const stops = [...sheet.current.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])')].filter((el) => !el.hasAttribute('disabled'));
      const first = stops[0];
      const last = stops[stops.length - 1];
      const at = document.activeElement;
      if (!first || !last) return;
      if (!sheet.current.contains(at)) (e.shiftKey ? last : first).focus();
      else if (e.shiftKey && at === first) last.focus();
      else if (!e.shiftKey && at === last) first.focus();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const slide = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { y: '100%' }, animate: { y: 0 }, exit: { y: '100%' } };

  return (
    <div className="fixed inset-0 z-50">
      <motion.div
        aria-hidden="true"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="absolute inset-0 bg-fg/20"
      />
      <motion.section
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label="The ladder"
        data-ladder
        {...slide}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        onAnimationComplete={settle}
        className="absolute inset-x-0 bottom-0 flex flex-col rounded-t-2xl border-t border-hair-strong bg-tile pb-[env(safe-area-inset-bottom)]"
      >
        <span aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-hair-strong" />
        <header className="flex items-center justify-between gap-3 pr-1 pl-4">
          <h2 className="truncate text-[17px] font-bold">The ladder</h2>
          <button ref={close} type="button" aria-label="Close" onClick={onClose} className="vekt-press grid size-11 shrink-0 place-items-center text-fg">
            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
              <path d="M1 1l14 14M15 1L1 15" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        </header>
        <figure className="relative h-[min(70dvh,560px)] shrink-0">
          {ready ? children : <p className="absolute bottom-4 left-4 text-[15px] text-fg-muted" aria-busy="true">Drawing the floors.</p>}
        </figure>
      </motion.section>
    </div>
  );
}
