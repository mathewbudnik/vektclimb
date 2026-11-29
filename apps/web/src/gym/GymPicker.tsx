// The map app-bar title: the gym's name with a caret. Opens a bottom sheet (a centred card on desktop) to switch gyms.
import { PLAYABLE_GYMS, type GymSlug } from '@vekt/shared';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../design/icons';
import { useGym } from './GymContext';

export function GymPicker() {
  const { slug, info, setGym } = useGym();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const choose = (next: GymSlug) => {
    if (next !== slug) setGym(next);
    close();
  };

  useEffect(() => {
    if (!open) return;
    sheet.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key !== 'Tab') return;
      // Keep focus inside the sheet while it is open.
      const stops = [...(sheet.current?.querySelectorAll<HTMLElement>('button') ?? [])];
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`Gym: ${info.name}, change`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="vekt-press inline-flex min-h-11 max-w-full items-center gap-1 rounded-lg px-2"
      >
        <span className="truncate">{info.name}</span>
        <Icon name="caretDown" className="size-4 shrink-0" />
      </button>
      {open &&
        // Portalled out so the sheet is not part of the page heading's accessible name.
        createPortal(
          <div onClick={close} className="fixed inset-0 z-50 flex items-end justify-center bg-fg/40 font-normal lg:items-center">
            <section
              ref={sheet}
              role="dialog"
              aria-modal="true"
              aria-labelledby="gym-picker-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[440px] rounded-t-2xl border border-hair-strong bg-tile px-4 pt-5 pb-4 text-left lg:rounded-2xl"
            >
              <h2 id="gym-picker-title" className="text-[22px] leading-[1.2] font-semibold">Choose your gym</h2>
              <div role="radiogroup" aria-labelledby="gym-picker-title" className="mt-4 flex flex-col gap-2">
                {PLAYABLE_GYMS.map((g) => {
                  const current = g.slug === slug;
                  return (
                    <button
                      key={g.slug}
                      type="button"
                      role="radio"
                      aria-checked={current}
                      onClick={() => choose(g.slug)}
                      className="vekt-press flex min-h-11 w-full items-center justify-between rounded-lg border border-hair-strong px-4 text-left text-[17px] font-semibold"
                    >
                      {g.name}
                      {current && <Icon name="check" className="size-5" />}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>,
        document.body,
      )}
    </>
  );
}
