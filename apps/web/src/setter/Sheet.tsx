// A bottom sheet on a phone, a centred card on a laptop. Escape closes it, it takes focus when it opens, the page
// behind it doesn't scroll, and a swipe at the sheet's own edge doesn't carry on to the page. `footer` stays at the
// panel's bottom edge while the content scrolls. With one sheet open over another, Escape closes only the top one
// (sheetStack).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { closeSheet, isTopSheet, openSheet } from './sheetStack';

type Props = { label: string; onClose: () => void; children: ReactNode; footer?: ReactNode };

export function Sheet({ label, onClose, children, footer }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  // Closing plays the exit (200 ms) before the parent unmounts the sheet; reduced motion closes at once.
  // If the parent keeps the sheet open (unsaved-changes prompt), the sheet slides back in.
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => () => clearTimeout(timer.current), []);
  const leave = useRef(() => {});
  leave.current = () => {
    if (leaving) return;
    if (typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose();
    setLeaving(true);
    timer.current = setTimeout(() => {
      onCloseRef.current();
      setLeaving(false);
    }, 200);
  };
  const close = useRef(() => leave.current());

  useEffect(() => {
    panel.current?.focus();
    const id = {};
    openSheet(id, document.body);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopSheet(id)) close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      closeSheet(id, document.body);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" tabIndex={-1} aria-label="Close" data-leaving={leaving || undefined} className="vekt-scrim absolute inset-0 bg-black/50" onClick={() => leave.current()} />
      <div ref={panel} tabIndex={-1} data-leaving={leaving || undefined} className="vekt-sheet relative flex max-h-[85dvh] w-full max-w-md flex-col overflow-y-auto overscroll-contain rounded-t-3xl bg-overlay shadow-[var(--overlay-shadow)] outline-none lg:rounded-2xl">
        <div className="flex flex-col gap-3 p-5">{children}</div>
        {footer && <div className="sticky bottom-0 mt-auto border-t border-hair bg-overlay px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}
