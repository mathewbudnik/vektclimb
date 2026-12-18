// The weekly goal sheet: pick 1–7 sessions a week, see how often that would have been met, save or remove.
import { useQueryClient } from '@tanstack/react-query';
import type { Weeks } from '@vekt/shared';
import { useEffect, useRef, useState } from 'react';
import { GlassSegmented as Segmented } from '../design/GlassSegmented';
import { nextMondayLabel, sheetHint } from './weekCopy';
import { WEEKS_KEY, putGoal } from './useWeeks';

const OPTIONS = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: String(n) }));

export function GoalSheet({ weeks, onClose }: { weeks: Weeks; onClose: () => void }) {
  const qc = useQueryClient();
  const sheet = useRef<HTMLElement>(null);
  const [pick, setPick] = useState(weeks.nextGoal?.sessions ?? weeks.goal ?? 3);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const hasGoal = weeks.goal !== null || weeks.nextGoal !== null;
  // Remove only helps while a goal will still be in force after any waiting change.
  const canRemove = (weeks.nextGoal ? weeks.nextGoal.sessions : weeks.goal) !== null;
  const last = weeks.weeks.at(-1);

  const dismiss = useRef(onClose);
  dismiss.current = busy ? () => {} : onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    sheet.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus({ preventScroll: true });
    // Capture, so Escape closes this sheet and nothing underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return (e.stopPropagation(), dismiss.current());
      if (e.key !== 'Tab') return;
      const stops = [...(sheet.current?.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"])') ?? [])];
      const first = stops[0];
      const end = stops[stops.length - 1];
      if (!first || !end) return;
      if (!sheet.current?.contains(document.activeElement)) return (e.preventDefault(), (e.shiftKey ? end : first).focus());
      if (e.shiftKey && document.activeElement === first) (e.preventDefault(), end.focus());
      else if (!e.shiftKey && document.activeElement === end) (e.preventDefault(), first.focus());
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      opener?.focus({ preventScroll: true });
    };
  }, []);

  // Save disables the focused button, which drops focus to the page; bring it back when the save ends.
  useEffect(() => {
    if (!busy && !sheet.current?.contains(document.activeElement)) sheet.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus({ preventScroll: true });
  }, [busy]);

  const save = async (sessions: number | null) => {
    setBusy(true);
    setFailed(false);
    try {
      qc.setQueryData(WEEKS_KEY, await putGoal(sessions));
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-fg/40 lg:items-center" onClick={() => dismiss.current()}>
      <section
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="goal-sheet"
        data-goal-sheet
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-t-2xl border border-hair-strong bg-tile px-4 pt-5 pb-[max(env(safe-area-inset-bottom),1rem)] lg:rounded-2xl lg:pb-4"
      >
        <h2 id="goal-sheet" className="text-[17px] font-semibold">
          Weekly goal
        </h2>
        <p className="mt-1 text-[15px] leading-[1.4] text-fg-muted">Sessions per week. A session is a day you log at a gym.</p>
        <div className="mt-4 [&>div]:w-full [&_[role=radio]]:flex-1">
          <Segmented label="Sessions per week" value={String(pick)} options={OPTIONS} onChange={(v) => setPick(Number(v))} />
        </div>
        <p className="mt-4 text-[15px] leading-[1.4]">{sheetHint(weeks.weeks, pick)}</p>
        <p className="mt-1.5 text-[13px] leading-[1.4] text-fg-muted">
          Your streak counts the weeks you meet it.
          {hasGoal && last && ` The new goal starts ${nextMondayLabel(last.weekStart)}.${weeks.goal !== null ? ` This week keeps ${weeks.goal}.` : ' This week has no goal.'}`}
        </p>
        {failed && (
          <p role="alert" className="mt-3 text-[15px] leading-[1.4] font-semibold">
            Couldn't save. Try again.
          </p>
        )}
        <button type="button" data-goal-save onClick={() => void save(pick)} disabled={busy} className="vekt-cta mt-5 min-h-12 w-full text-[17px]">
          Save goal
        </button>
        {canRemove && (
          <button type="button" data-goal-remove onClick={() => void save(null)} disabled={busy} className="vekt-press mt-2 min-h-11 w-full text-[15px] font-medium underline underline-offset-4">
            Remove goal
          </button>
        )}
      </section>
    </div>
  );
}
