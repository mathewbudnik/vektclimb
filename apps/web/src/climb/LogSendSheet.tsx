// The climb page's Log send sheet (owner 2026-12-11, a close copy of Kaya's): stars, Sent or Flash, the day, the tries
// before the send, how the grade felt and a private note, then Done. Every part but the style is optional; nothing is
// saved until Done.
import { NOTE_MAX, type RatingBody } from '@vekt/shared';
import { useEffect, useId, useState, type ReactNode } from 'react';
import type { LogWhen } from '../log/checkIn';
import { LogWhenPicker } from '../log/LogWhenPicker';
import { GRADE_OPTIONS, Star } from './RatingPanel';
import type { GradeVote } from './rating';

export type LogSendChoice = {
  flash: boolean;
  when: LogWhen;
  /** Tries before the send; 0 with a flash. */
  tries: number;
  /** Only the parts touched; empty when none were. */
  rating: RatingBody;
  note: string;
};

/** What Done sends: a flash has no tries before it, and untouched rating parts are left out. */
export function choiceOf(s: { flash: boolean; when: LogWhen; tries: number; stars: number | null; vote: GradeVote | null; note: string }): LogSendChoice {
  return {
    flash: s.flash,
    when: s.when,
    tries: s.flash ? 0 : s.tries,
    rating: { ...(s.stars !== null && { stars: s.stars as NonNullable<RatingBody['stars']> }), ...(s.vote !== null && { gradeVote: s.vote }) },
    note: s.note.trim(),
  };
}

const LINE = 'flex min-h-14 items-center justify-between gap-3 border-b border-hair';
const LABEL = 'text-[13px] font-semibold tracking-wide uppercase';

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={LINE}>
      <span className={LABEL}>{label}</span>
      {children}
    </div>
  );
}

export function LogSendSheet({
  name,
  grade,
  tries: triesNow,
  canFlash,
  min,
  max,
  busy,
  notice,
  onDone,
  onCancel,
}: {
  /** "Green V6" */
  name: string;
  grade: string;
  /** The climber's tries on this climb so far. */
  tries: number;
  /** No tries yet and not sent before. */
  canFlash: boolean;
  min: string;
  max: string;
  busy: boolean;
  /** Why the last Done saved nothing; the sheet stays open so nothing typed is lost. */
  notice?: ReactNode;
  onDone: (c: LogSendChoice) => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const [flash, setFlash] = useState(false);
  const [when, setWhen] = useState<LogWhen>('today');
  const [tries, setTries] = useState(triesNow);
  const [stars, setStars] = useState<number | null>(null);
  const [vote, setVote] = useState<GradeVote | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  // A grade nobody knows ("V?") has nothing to feel softer or harder than.
  const votes = !grade.includes('?');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onCancel();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onCancel]);

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end">
      <button type="button" aria-label="Cancel" tabIndex={-1} onClick={onCancel} className="absolute inset-0 cursor-default bg-black/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-log-sheet
        className="relative flex max-h-[calc(100dvh-3rem)] flex-col rounded-t-[18px] border-t border-hair-strong bg-tile lg:mx-auto lg:mb-6 lg:w-[440px] lg:rounded-[18px] lg:border"
      >
        <div className="flex h-14 shrink-0 items-center border-b border-hair px-2">
          <button type="button" data-log-cancel onClick={onCancel} className={`vekt-press min-h-11 px-2 ${LABEL} text-fg-muted`}>
            Cancel
          </button>
          <h2 id={titleId} className="flex-1 text-center text-[17px] font-semibold">
            Log send
          </h2>
          <span className="w-[72px]" aria-hidden="true" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <p className="pt-4 text-center text-[15px] text-fg-muted">{name}</p>
          <p className="pt-3 text-center text-[15px]">Rate the climb</p>
          <div role="group" aria-label="Stars" className="flex justify-center gap-1 pt-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" data-log-star={n} aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`} aria-pressed={stars !== null && n <= stars} onClick={() => setStars(stars === n ? null : n)} className="vekt-press grid size-11 place-items-center">
                <Star on={stars !== null && n <= stars} />
              </button>
            ))}
          </div>
          <div role="group" aria-label="How you sent it" className="flex justify-center gap-2 pt-3 pb-3">
            <button type="button" data-log-style="sent" aria-pressed={!flash} onClick={() => setFlash(false)} className="vekt-chip px-4 text-[14px]">
              Sent
            </button>
            {canFlash && (
              <button
                type="button"
                data-log-style="flash"
                aria-pressed={flash}
                onClick={() => {
                  setFlash(true);
                  setTries(0);
                }}
                className="vekt-chip px-4 text-[14px]"
              >
                Flash
              </button>
            )}
          </div>
          <div className="flex flex-col gap-2 border-y border-hair py-3">
            <span className={LABEL}>Day</span>
            <LogWhenPicker value={when} onChange={setWhen} min={min} max={max} />
          </div>
          {!flash && (
            <Line label="Tries before this send">
              <span className="flex items-center gap-1">
                <button type="button" data-log-tries-less aria-label="One fewer try" disabled={tries === 0} onClick={() => setTries((t) => Math.max(0, t - 1))} className="vekt-chip size-10 justify-center px-0 text-[18px]">
                  −
                </button>
                <span data-log-tries className="min-w-8 text-center text-[16px] font-semibold tabular-nums">
                  {tries}
                </span>
                <button type="button" data-log-tries-more aria-label="One more try" onClick={() => setTries((t) => t + 1)} className="vekt-chip size-10 justify-center px-0 text-[18px]">
                  +
                </button>
              </span>
            </Line>
          )}
          {votes && (
            <div className="flex flex-col gap-2 border-b border-hair py-3">
              <span className={LABEL}>How did the grade feel</span>
              <div role="group" aria-label="How did the grade feel" className="flex gap-2">
                {GRADE_OPTIONS.map((o) => (
                  <button key={o.vote} type="button" data-log-vote={o.vote} aria-pressed={vote === o.vote} onClick={() => setVote(vote === o.vote ? null : o.vote)} className="vekt-chip flex-1 justify-center px-3 text-[14px]">
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {noteOpen ? (
            <label className="flex flex-col gap-2 py-3">
              <span className={LABEL}>Note (only you see it)</span>
              <textarea data-log-note value={note} maxLength={NOTE_MAX} rows={3} autoFocus onChange={(e) => setNote(e.target.value)} className="rounded-[12px] border border-hair-strong bg-bg p-3 text-[15px]" />
            </label>
          ) : (
            <button type="button" data-log-note-open onClick={() => setNoteOpen(true)} className={`vekt-press ${LINE} w-full text-left`}>
              <span className={LABEL}>Add a note</span>
              <span aria-hidden="true" className="text-fg-muted">›</span>
            </button>
          )}
          {notice}
        </div>
        <div className="shrink-0 px-4 pt-2 pb-[max(env(safe-area-inset-bottom),1rem)]">
          <button type="button" data-log-done disabled={busy} onClick={() => onDone(choiceOf({ flash, when, tries, stars, vote, note }))} className="vekt-cta h-12 w-full text-[16px]">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
