// The ladder on phones: the floor stack in a bottom sheet, opened from the league card's
// "See the ladder". Built like WeekResult (motion/react, focus on open), with a grab handle and a scrim.
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function LadderSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const reduced = useReducedMotion() ?? false;
  const close = useRef<HTMLButtonElement>(null);
  // The stack mounts a frame after the sheet, so the tap's task stays short on slow phones.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    // Focus goes to Close on open and back to whatever opened the sheet when it closes.
    const opener = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    return () => opener?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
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
        role="dialog"
        aria-modal="true"
        aria-label="The ladder"
        data-ladder
        {...slide}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="absolute inset-x-0 bottom-0 flex flex-col rounded-t-2xl border-t border-hair-strong bg-bg pb-[env(safe-area-inset-bottom)]"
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
        <figure className="relative h-[min(70vh,560px)] shrink-0">{ready && children}</figure>
      </motion.section>
    </div>
  );
}
