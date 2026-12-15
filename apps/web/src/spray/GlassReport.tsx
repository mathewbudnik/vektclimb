// Map-first: report a spray problem, comment or list inside a glass sheet. The climb sheet's report form
// (climbsheet/pages.tsx ReportForm, not exported) on a spray target: the reasons as check rows, a note for "Something
// else", Send; then the thanks line and Done. The same call and refresh as the safety sheet (safety/ReportSheet.tsx).
import { REPORT_NOTE_MAX, type ReportReason } from '@vekt/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { haptic } from '../design/haptics';
import { GlassTile, SheetRow, SheetRows } from '../design/sheetKit';
import { MY_REPORTS_KEY, postReport } from '../safety/api';
import { reasonsFor, thanksLine } from '../safety/ReportSheet';
import { ApiError } from '../session';

export type SprayReportTarget = { type: 'spray_problem' | 'spray_comment' | 'spray_list'; id: string };

const PAIR = 'h-[50px] rounded-full text-[16px] font-semibold';
/** A note field on the sheet, as the climb sheet's report form. */
const FIELD = 'w-full rounded-[14px] bg-white/[0.06] px-4 text-[16px] text-fg placeholder:text-[#8E8D95] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30';

/** `onSent` runs as soon as the report is sent, as the safety sheet's does; Done runs `onDone`. */
export function GlassReport({ target, onDone, onSent }: { target: SprayReportTarget; onDone: () => void; onSent?: () => void }) {
  const qc = useQueryClient();
  const reasons = reasonsFor(target.type);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function send() {
    if (!reason || busy) return;
    setBusy(true);
    setError('');
    try {
      const text = note.trim();
      await postReport({ targetType: target.type, targetId: target.id, reason, ...(text && reason === 'other' ? { note: text } : {}) });
      haptic('commit');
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
      <div data-report-sent className="px-5 pt-1">
        <p role="status" className="text-[17px] leading-[1.4]">
          {thanksLine(target.type)}
        </p>
        <div className="mt-4 grid">
          <GlassTile name="report-done" label="Done" onTap={onDone} className={PAIR}>
            Done
          </GlassTile>
        </div>
      </div>
    );

  return (
    <div data-report-form={target.type}>
      <div role="group" aria-label="Why are you reporting this?">
        <SheetRows>
          {reasons.map((r) => (
            <SheetRow key={r.value} title={r.label} checked={reason === r.value} onTap={() => setReason(r.value as ReportReason)} data={`reason-${r.value}`} />
          ))}
        </SheetRows>
      </div>
      {reason === 'other' && (
        <div className="mx-4 mt-3">
          <textarea aria-label="Note" value={note} maxLength={REPORT_NOTE_MAX} rows={3} onChange={(e) => setNote(e.target.value)} placeholder="What happened? (optional)" className={`${FIELD} resize-none py-3 leading-[1.4]`} />
          <p className="type-caption pr-1 text-right text-[#9A99A2] tabular-nums">
            {note.length}/{REPORT_NOTE_MAX}
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="px-5 pt-2 text-[15px]">
          {error}
        </p>
      )}
      <div className="mx-4 mt-4 grid">
        <GlassTile name="report-send" label="Send report" onTap={() => void send()} className={`${PAIR} ${!reason || busy ? 'opacity-40' : ''}`}>
          Send
        </GlassTile>
      </div>
    </div>
  );
}
