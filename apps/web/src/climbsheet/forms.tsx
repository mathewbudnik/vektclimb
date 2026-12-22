// Report and Block as one form each (wave 2, 2026-12-15): the climb sheet's report page and comment steps, the feed's
// and projects' safety page (feed/glass/SafetyPage.tsx), and, with the map-first switch on, every place the old safety
// bodies (safety/ReportSheet, safety/PersonMenu's BlockStep) were drawn. The safety screens' calls, reasons, wording
// and data-* attributes, in the glass kit: the reasons as a pick list, Send, the thanks line, Block in red.
// Kept apart from pages.tsx so the safety files can use it without an import loop (pages.tsx draws beta video, which
// draws the old report sheet).
import { useQueryClient } from '@tanstack/react-query';
import { useState, type KeyboardEvent } from 'react';
import { REPORT_NOTE_MAX, type ClimbReportReason, type ReportReason, type ReportTarget } from '@vekt/shared';
import { CREW_KEY } from '../crew/useCrew';
import { haptic } from '../design/haptics';
import { GlassTile, SheetRow, SheetRows } from '../design/sheetKit';
import { INBOX_KEY } from '../inbox/useInbox';
import { BLOCKS_KEY, blockPlayer, MY_REPORTS_KEY, postReport } from '../safety/api';
import { reasonsFor, thanksLine } from '../safety/reasons';
import { ApiError } from '../session';
import { LEAGUE_KEY } from '../stack/useLeague';

/** A 50 px glass button in a pair (Send, Done, Block, Cancel, Delete, Keep). */
export const PAIR = 'h-[50px] rounded-full text-[16px] font-semibold';
/** Block and Delete. Inline: the kit's glass sets its own text colour over utility classes (glass.css is unlayered). */
export const RED = { color: 'var(--ink-vermilion-text)' };
/** A text field on a glass sheet, as the comment box. */
export const FIELD = 'w-full rounded-[14px] bg-white/[0.06] px-4 text-[16px] text-fg placeholder:text-[#8E8D95] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30';

/** The arrow keys move the pick through a radio group and the focus with it, as the old report sheet's did. */
function onArrow(e: KeyboardEvent<HTMLElement>, pick: (i: number) => void) {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const at = Math.max(0, radios.indexOf(e.target as HTMLElement));
  const next = (at + step + radios.length) % radios.length;
  e.preventDefault();
  pick(next);
  radios[next]?.focus();
}

/**
 * Why: the reasons as a pick list, a note (a climb's, or "Something else"), Send; then the thanks line, with Block after
 * a climber's report. `onSent` runs once the report is sent, so what was reported can refresh.
 */
export function ReportForm({ target, onDone, onSent, onBlock }: { target: { type: ReportTarget; id: string }; onDone: () => void; onSent?: () => void; onBlock?: () => void }) {
  const qc = useQueryClient();
  const reasons = reasonsFor(target.type);
  const isClimb = target.type === 'climb';
  const [reason, setReason] = useState<ReportReason | ClimbReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const noted = isClimb || reason === 'other';

  async function send() {
    if (!reason || busy) return;
    setBusy(true);
    setError('');
    try {
      const text = note.trim();
      const withNote = text && noted ? { note: text } : {};
      await postReport(
        target.type === 'climb'
          ? { targetType: 'climb', targetId: target.id, reason: reason as ClimbReportReason, ...withNote }
          : { targetType: target.type as Exclude<ReportTarget, 'climb' | 'missing_climb'>, targetId: target.id, reason: reason as ReportReason, ...withNote },
      );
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
        <div className={`mt-4 grid gap-2 ${onBlock ? 'grid-cols-2' : ''}`}>
          {onBlock && (
            <GlassTile name="report-block" label="Block" onTap={onBlock} className={PAIR} style={RED}>
              Block
            </GlassTile>
          )}
          <GlassTile name="report-done" label="Done" onTap={onDone} className={PAIR}>
            Done
          </GlassTile>
        </div>
      </div>
    );

  return (
    <div data-report-form={target.type}>
      <div role="radiogroup" aria-label="Why are you reporting this?" onKeyDown={(e) => onArrow(e, (i) => setReason(reasons[i]!.value))}>
        <SheetRows>
          {reasons.map((r, i) => {
            const picked = reason === r.value;
            return (
              <SheetRow
                key={r.value}
                title={r.label}
                checked={picked}
                onTap={() => setReason(r.value)}
                data={`reason-${r.value}`}
                attrs={{ role: 'radio', 'aria-checked': picked, 'aria-pressed': undefined, tabIndex: picked || (reason === null && i === 0) ? 0 : -1, 'data-reason': r.value }}
              />
            );
          })}
        </SheetRows>
      </div>
      {noted && (
        <div className="mx-4 mt-3">
          <textarea aria-label="Note" value={note} maxLength={REPORT_NOTE_MAX} rows={3} onChange={(e) => setNote(e.target.value)} placeholder={isClimb ? 'Which hold? (optional)' : 'What happened? (optional)'} className={`${FIELD} resize-none py-3 leading-[1.4]`} />
          <p className="type-caption pr-1 text-right text-fg-muted tabular-nums">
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
        <GlassTile name="report-send" label="Send" onTap={() => void send()} className={`${PAIR} ${!reason || busy ? 'opacity-40' : ''}`}>
          Send
        </GlassTile>
      </div>
    </div>
  );
}

/** Block a climber: what it does, then Block or Cancel. The same call and refreshes as the safety screens' block step. */
export function BlockForm({ userId, onBlocked, onCancel }: { userId: string; onBlocked: () => void; onCancel: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function block() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await blockPlayer(userId);
      await Promise.all([CREW_KEY, INBOX_KEY, LEAGUE_KEY, BLOCKS_KEY].map((queryKey) => qc.invalidateQueries({ queryKey })));
      haptic('commit');
      onBlocked();
    } catch {
      setError('Couldn’t block. Try again.');
      setBusy(false);
    }
  }
  return (
    <div data-block-step className="px-5 pt-1">
      <p className="text-[17px] leading-[1.4]">They won't be able to see your posts or reach you. They won't be told.</p>
      {error && (
        <p role="alert" className="mt-2 text-[15px]">
          {error}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <GlassTile name="block" label="Block" onTap={() => void block()} className={`${PAIR} ${busy ? 'opacity-40' : ''}`} style={RED}>
          Block
        </GlassTile>
        <GlassTile name="block-cancel" label="Cancel" onTap={onCancel} className={PAIR}>
          Cancel
        </GlassTile>
      </div>
    </div>
  );
}
