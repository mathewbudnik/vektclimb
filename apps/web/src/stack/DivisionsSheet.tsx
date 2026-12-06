// All divisions: a bottom sheet of nine plain rows, opened from the header crest. Built like WeekResult
// (motion/react, focus on open), with a grab handle and a scrim. Tap a row to view that division.
import { motion, useReducedMotion } from 'motion/react';
import { startTransition, useEffect, useRef, useState } from 'react';
import { DivisionCrest } from './DivisionCrest';

type Props = {
  floors: string[];
  focus: number;
  /** The viewer's own floor, if any. */
  mine: number | null;
  /** Climbers per floor this week. */
  counts?: number[];
  onPick: (floor: number) => void;
  onClose: () => void;
};

export function DivisionsSheet({ floors, focus, mine, counts, onPick, onClose }: Props) {
  const reduced = useReducedMotion() ?? false;
  // Captured while rendering: the page goes inert on this commit, which can blur the opener before effects run.
  const opener = useRef<HTMLElement | null>(null);
  if (opener.current === null && typeof document !== 'undefined') opener.current = document.activeElement as HTMLElement | null;
  const close = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  // The frame (scrim, panel, header, Close) commits first; the nine rows follow in a transition,
  // so the open never lands as one long task on slow phones. The empty list holds the height.
  const [ready, setReady] = useState(false);
  useEffect(() => startTransition(() => setReady(true)), []);
  useEffect(() => {
    // Focus goes to Close on open and back to whatever opened the sheet when it closes.
    const from = opener.current;
    close.current?.focus({ preventScroll: true });
    return () => {
      const target = from && from !== document.body && from.isConnected ? from : document.querySelector<HTMLElement>('[data-divisions-open]');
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
        aria-label="All divisions"
        data-divisions-sheet
        {...slide}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[90dvh] max-w-[480px] flex-col rounded-t-2xl bg-bg pb-[env(safe-area-inset-bottom)]"
      >
        <span aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-hair" />
        <header className="flex items-center justify-between gap-3 pr-1 pl-4">
          <h2 className="truncate text-[17px] font-semibold">All divisions</h2>
          <button ref={close} type="button" aria-label="Close" onClick={onClose} className="vekt-press grid size-11 shrink-0 place-items-center text-fg">
            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
              <path d="M1 1l14 14M15 1L1 15" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        </header>
        <ul className="overflow-y-auto" style={ready ? undefined : { minHeight: `${floors.length * 3.5}rem` }}>
          {ready && floors.map((name, i) => {
            const n = counts?.[i];
            const meta = i === mine ? 'Your division' : n != null ? `${n} ${n === 1 ? 'climber' : 'climbers'}` : null;
            return (
              <li key={name} className="border-t border-hair">
                <button
                  type="button"
                  data-division-row={i}
                  aria-current={i === focus ? 'true' : undefined}
                  onClick={() => onPick(i)}
                  className="vekt-press flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left"
                >
                  <DivisionCrest floor={i} size={28} animated={false} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{name}</span>
                    {meta && <span className={`block text-[13px] ${i === mine ? 'text-yours' : 'text-fg-muted'}`}>{meta}</span>}
                  </span>
                  {i === focus && (
                    <svg viewBox="0 0 24 24" className="size-6 shrink-0" fill="currentColor" aria-hidden="true">
                      <path d="M10 15.172l9.192-9.193 1.415 1.414L10 18l-6.364-6.364 1.414-1.414z" />
                    </svg>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </motion.section>
    </div>
  );
}
