// After the tick moment's Continue: one ask to turn push on. On an iPhone outside the Home Screen it
// shows how to get there instead, and never asks the browser.
import { useEffect, useRef } from 'react';
import { InstallSteps } from './InstallSteps';

/** `failed`: the last Turn on didn't end with push on. */
type Props = { state: 'ready' | 'install-needed'; busy: boolean; failed?: boolean; onTurnOn(): void; onNotNow(): void };

export function PushAskSheet({ state, busy, failed = false, onTurnOn, onNotNow }: Props) {
  const sheet = useRef<HTMLElement>(null);
  const dismiss = useRef(onNotNow);
  dismiss.current = busy ? () => {} : onNotNow; // while the browser asks, Escape does nothing, like Not now

  useEffect(() => {
    sheet.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    // Capture, so Escape closes this sheet and not the wall sheet underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return (e.stopPropagation(), dismiss.current());
      if (e.key !== 'Tab') return;
      // Keep focus inside the sheet while it is open.
      const stops = [...(sheet.current?.querySelectorAll<HTMLElement>('button') ?? [])];
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  // Turn on is disabled while the browser asks, which drops focus to the page; bring it back when the ask ends.
  useEffect(() => {
    if (!busy && !sheet.current?.contains(document.activeElement)) sheet.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [busy]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-fg/40 lg:items-center">
      <section
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="push-ask"
        data-push-ask
        className="w-full max-w-[440px] rounded-t-2xl border border-hair-strong bg-tile px-4 pt-5 pb-[max(env(safe-area-inset-bottom),1rem)] lg:rounded-2xl lg:pb-4"
      >
        <h2 id="push-ask" className="text-[22px] leading-[1.2] font-semibold">
          Get told when someone takes your wall
        </h2>
        {state === 'ready' ? (
          <>
            <p className="mt-2 text-[15px] leading-[1.4] text-fg-muted">One ping when your wall flips, so you can go take it back. Change it any time in Settings.</p>
            {failed && (
              <p role="alert" className="mt-3 text-[15px] leading-[1.4] font-semibold">
                Couldn't turn it on. Try again, or use Settings.
              </p>
            )}
            <button
              type="button"
              onClick={onTurnOn}
              disabled={busy}
              className="vekt-press mt-5 h-14 w-full rounded-2xl bg-indigo text-[17px] font-bold text-white shadow-[0_4px_0_0_#4B00AD] active:translate-y-1 active:shadow-none disabled:opacity-60"
            >
              Turn on
            </button>
            <button type="button" onClick={onNotNow} disabled={busy} className="vekt-press mt-2 min-h-11 w-full text-[15px] text-fg-muted">
              Not now
            </button>
          </>
        ) : (
          <>
            <div className="mt-3">
              <InstallSteps />
            </div>
            <button
              type="button"
              onClick={onNotNow}
              className="vekt-press mt-5 h-14 w-full rounded-2xl bg-indigo text-[17px] font-bold text-white shadow-[0_4px_0_0_#4B00AD] active:translate-y-1 active:shadow-none"
            >
              Got it
            </button>
          </>
        )}
      </section>
    </div>
  );
}
