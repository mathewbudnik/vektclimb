// The report sheet's content (spec C1 §4): pick a reason, add a note for "Something else", Send.
// The thanks line never says what happens to the reported person; for a player it offers Block next.
// With the map-first switch on, the glass report form (climbsheet/forms.tsx) is drawn in its place: one form app-wide.
import { REPORT_NOTE_MAX, type ClimbReportReason, type ReportReason, type ReportTarget } from '@vekt/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type KeyboardEvent } from 'react';
import { ReportForm } from '../climbsheet/forms';
import { mapFirstOn } from '../map/mapFirst';
import { ApiError } from '../session';
import { MY_REPORTS_KEY, postReport } from './api';
import { reasonsFor, thanksLine } from './reasons';

export { reasonsFor, thanksLine };

export const SHEET_ROW = 'vekt-press flex min-h-[52px] w-full items-center border-t border-hair text-left text-[16px] font-medium';
export const SHEET_ACTION = 'vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4 disabled:no-underline disabled:opacity-40';

type Props = {
  target: { type: ReportTarget; id: string };
  onDone: () => void;
  /** After sending, a player's report offers Block. */
  onBlock?: () => void;
  /** Called once the report is sent, so a screen showing the reported thing can refresh. */
  onSent?: () => void;
};

/**
 * Switch on: the glass form, pulled out over its host's padding (the spray glass sheet's px-4 pt-4 body, the old sheet's
 * px-4), so its rows sit as on the climb sheet's report page. Read once, as the spray screens read the switch.
 */
export function ReportSheet(props: Props) {
  const [glass] = useState(mapFirstOn);
  if (glass)
    return (
      <div className="-mx-4 -mt-4">
        <ReportForm target={props.target} onDone={props.onDone} onSent={props.onSent} onBlock={props.target.type === 'player' ? props.onBlock : undefined} />
      </div>
    );
  return <ClassicReportSheet {...props} />;
}

function ClassicReportSheet({ target, onDone, onBlock, onSent }: Props) {
  const qc = useQueryClient();
  const REASONS = reasonsFor(target.type);
  const isClimb = target.type === 'climb';
  const [reason, setReason] = useState<ReportReason | ClimbReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);

  /** One tab stop for the group; the arrow keys move the choice, as a native radio group does. */
  function onArrow(e: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const at = Math.max(0, radios.current.indexOf(e.target as HTMLButtonElement));
    const next = (at + step + REASONS.length) % REASONS.length;
    setReason(REASONS[next]!.value);
    radios.current[next]?.focus();
  }

  async function send() {
    if (!reason) return;
    setBusy(true);
    setError('');
    try {
      const text = note.trim();
      const withNote = text && (isClimb || reason === 'other') ? { note: text } : {};
      await postReport(
        target.type === 'climb'
          ? { targetType: 'climb', targetId: target.id, reason: reason as ClimbReportReason, ...withNote }
          : { targetType: target.type as Exclude<ReportTarget, 'climb' | 'missing_climb'>, targetId: target.id, reason: reason as ReportReason, ...withNote },
      );
      setSent(true);
      void qc.invalidateQueries({ queryKey: MY_REPORTS_KEY });
      onSent?.();
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'rate_limited' ? 'Too many reports today. Try again tomorrow.' : 'Couldn’t send. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <div data-report-sent className="flex flex-col gap-2">
        <p role="status" className="text-[17px] leading-[1.4]">
          {thanksLine(target.type)}
        </p>
        <div className="-ml-2 flex gap-4">
          {target.type === 'player' && onBlock && (
            <button type="button" onClick={onBlock} className={SHEET_ACTION}>
              Block
            </button>
          )}
          <button type="button" onClick={onDone} className={SHEET_ACTION}>
            Done
          </button>
        </div>
      </div>
    );

  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="Why are you reporting this?" onKeyDown={onArrow} className="flex flex-col border-b border-hair">
        {REASONS.map((r, i) => (
          <button
            key={r.value}
            ref={(el) => {
              radios.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={reason === r.value}
            tabIndex={reason === r.value || (reason === null && i === 0) ? 0 : -1}
            data-reason={r.value}
            onClick={() => setReason(r.value)}
            className={`${SHEET_ROW} justify-between gap-3 ${reason === r.value ? 'font-semibold' : ''}`}
          >
            {r.label}
            <span aria-hidden="true" className={`size-4 shrink-0 rounded-full border border-fg ${reason === r.value ? 'bg-fg' : ''}`} />
          </button>
        ))}
      </div>
      {(isClimb || reason === 'other') && (
        <label className="flex flex-col gap-1">
          <textarea
            aria-label="Note"
            value={note}
            maxLength={REPORT_NOTE_MAX}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isClimb ? 'Which hold? (optional)' : 'What happened? (optional)'}
            className="w-full resize-none rounded-none border-0 border-b border-fg bg-transparent px-0 py-2 text-[16px] text-fg placeholder:text-fg-muted"
          />
          <span className="self-end text-[13px] text-fg-muted tabular-nums">
            {note.length}/{REPORT_NOTE_MAX}
          </span>
        </label>
      )}
      {error && (
        <p role="alert" className="text-[15px] font-medium">
          {error}
        </p>
      )}
      <button type="button" disabled={!reason || busy} onClick={() => void send()} className={`${SHEET_ACTION} -ml-2 self-start`}>
        Send
      </button>
    </div>
  );
}
