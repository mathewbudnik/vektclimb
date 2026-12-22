// Your logs on this problem: each with Edit and Undo, and the ones still waiting on this phone. Edit and Undo of a log the server holds
// need a connection; a log still waiting on the phone is taken back with no call.
import { NOTE_MAX, SPRAY_LOG_RESULTS, SPRAY_TRIES_MAX, SPRAY_YOUR_LOGS_SHOWN, type SprayLog, type SprayLogPatch, type SprayLogResult } from '@vekt/shared';
import { useEffect, useRef, useState } from 'react';
import { GYM_TZ } from '../feed/cards/parts';
import { LogWhenPicker } from '../log/LogWhenPicker';
import { earliestDay, gymToday, type LogWhen } from '../log/checkIn';
import { SpraySheet } from './SpraySheet';
import { FIELD } from '../lists/styles';
import { pill } from '../design/pill';
import type { PendingLog } from './logQueue';
import { FOCUS_RING } from './chipStyle';
import { GLASS_TAP, useSprayGlass } from './glass';
import { GlassConfirm } from '../design/confirm';
import { GlassWhen, Radio } from './glassRows';
import { SheetRows } from '../design/sheetKit';
import { FillButton, fieldInput, fieldLabel } from '../settings/rows';
import { wholeNumber } from './socialState';
import { cancel, edit, keep, logError, logRow, save, undo, undoAsk, waiting, yourLogs } from './socialCopy';
import { useLogActions } from './useSocial';

const BTN = `${pill} px-4 ${FOCUS_RING}`;
const WORD: Record<SprayLogResult, string> = { flash: 'Flashed', send: 'Sent', attempt: 'Attempt' };

type Props = {
  logs: SprayLog[];
  pending: PendingLog[];
  problemId: string;
  /** The day the problem was published: the earliest day a log can be moved to. */
  publishedAt: number | null;
  /** The phone's queue changed (a waiting log was taken back). */
  onQueueChange: () => void;
};

/** The edit form's picker value for a stored day. */
const whenOf = (day: string, today: string): LogWhen => (day === today ? 'today' : day);

export function LogEditForm({ log, minDay, today, busy, error, onSave, onCancel }: { log: SprayLog; minDay: string; today: string; busy: boolean; error: string; onSave: (patch: SprayLogPatch) => void; onCancel: () => void }) {
  const [result, setResult] = useState<SprayLogResult>(log.result);
  const [tries, setTries] = useState(log.tries === null ? '' : String(log.tries));
  const [when, setWhen] = useState<LogWhen>(whenOf(log.day, today));
  const [note, setNote] = useState(log.note ?? '');
  const day = when === 'today' ? today : when;
  const n = tries === '' ? null : Number(tries);
  const glass = useSprayGlass();
  const submit = () => {
    const patch: SprayLogPatch = {};
    if (result !== log.result) patch.result = result;
    if (n !== log.tries && (n === null || (n >= 1 && n <= SPRAY_TRIES_MAX))) patch.tries = n;
    if (day !== log.day) patch.day = day;
    if (note.trim() !== (log.note ?? '')) patch.note = note.trim();
    if (Object.keys(patch).length === 0) return onCancel();
    onSave(patch);
  };
  if (glass)
    // Map-first: the result as check rows, the kit's fields, the Day row, and the filled Save (YourLogs pads 20px around it).
    return (
      <form
        data-log-edit
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) submit();
        }}
        className="-mx-5 flex flex-col pb-5"
      >
        <div role="radiogroup" aria-label="Result">
          <SheetRows>
            {SPRAY_LOG_RESULTS.map((r) => (
              <Radio key={r} title={WORD[r]} on={result === r} onTap={() => setResult(r)} data={`result-${r}`} />
            ))}
          </SheetRows>
        </div>
        <label className="mx-4 mt-5 flex flex-col gap-2">
          <span className={`${fieldLabel} px-1`}>Tries</span>
          <input aria-label="Tries" type="text" inputMode="numeric" pattern="[0-9]*" maxLength={String(SPRAY_TRIES_MAX).length} value={tries} onChange={(e) => setTries(wholeNumber(e.target.value))} className={`${fieldInput} max-w-28`} />
        </label>
        <GlassWhen value={when} onChange={setWhen} min={minDay} max={today} />
        <label className="mx-4 mt-5 flex flex-col gap-2">
          <span className={`${fieldLabel} px-1`}>Note</span>
          <textarea rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} className={`${fieldInput} h-auto resize-none py-3 leading-[1.4]`} />
        </label>
        {error && <p role="alert" className="mx-5 mt-3 text-[15px]">{error}</p>}
        <div className="mx-4 mt-5 grid grid-cols-2 gap-2">
          <FillButton type="submit" name="save-log" disabled={busy}>{save}</FillButton>
          <FillButton plain name="cancel-log" disabled={busy} onTap={onCancel}>{cancel}</FillButton>
        </div>
      </form>
    );
  return (
    <form
      data-log-edit
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) submit();
      }}
      className="flex flex-col gap-3 pb-3"
    >
      <div role="radiogroup" aria-label="Result" className="flex flex-wrap gap-2">
        {SPRAY_LOG_RESULTS.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={result === r} autoFocus={log.result === r} onClick={() => setResult(r)} className={`vekt-press inline-flex min-h-11 items-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold ${FOCUS_RING} aria-checked:border-fg aria-checked:bg-fg aria-checked:text-bg aria-checked:focus-visible:outline-bg`}>
            {WORD[r]}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-[15px]">
        <span className="font-medium">Tries</span>
        <input aria-label="Tries" type="text" inputMode="numeric" pattern="[0-9]*" maxLength={String(SPRAY_TRIES_MAX).length} value={tries} onChange={(e) => setTries(wholeNumber(e.target.value))} className={`${FIELD} min-h-11 w-24 ${FOCUS_RING}`} />
      </label>
      <LogWhenPicker value={when} onChange={setWhen} min={minDay} max={today} />
      <label className="flex flex-col gap-1 text-[15px]">
        <span className="font-medium">Note</span>
        <textarea rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} className={`${FIELD} h-auto resize-none py-2 ${FOCUS_RING}`} />
      </label>
      {error && <p role="alert" className="text-[15px]">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={`${BTN} bg-fg text-bg`}>{save}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={BTN}>{cancel}</button>
      </div>
    </form>
  );
}

export function YourLogs({ logs, pending, problemId, publishedAt, onQueueChange }: Props) {
  const actions = useLogActions(problemId);
  const [editing, setEditing] = useState<string | null>(null);
  const [asking, setAsking] = useState<SprayLog | { clientId: string; result: SprayLogResult } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const glass = useSprayGlass();
  // Closing the edit form puts focus back on the Edit button it came from.
  const opener = useRef<string | null>(null);
  useEffect(() => {
    if (editing === null && opener.current) {
      document.querySelector<HTMLElement>(`[data-edit-for="${opener.current}"]`)?.focus();
      opener.current = null;
    }
  }, [editing]);
  if (logs.length === 0 && pending.length === 0) return null;
  const today = gymToday(GYM_TZ);
  const minDay = earliestDay(publishedAt, GYM_TZ);

  async function run(job: () => Promise<unknown>, done: () => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await job();
      done();
    } catch (e) {
      setError(logError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-your-logs aria-label={yourLogs} className={`flex flex-col ${glass ? 'px-5 pt-4' : 'px-4 pt-4'}`}>
      {/* Map-first the page's title already says Your logs. */}
      {!glass && <h3 className="pb-1 text-[15px] font-semibold">{yourLogs}</h3>}
      <ul className="flex flex-col">
        {pending.map((p) => (
          <li key={p.body.clientId} data-log-waiting className="flex min-h-11 items-center justify-between gap-2 border-t border-hair text-[15px] first:border-t-0">
            <span>{waiting}</span>
            <button type="button" onClick={() => setAsking({ clientId: p.body.clientId, result: p.body.result })} className={glass ? GLASS_TAP : `${BTN} border-0`}>{undo}</button>
          </li>
        ))}
        {logs.slice(0, SPRAY_YOUR_LOGS_SHOWN).map((l) => (
          <li key={l.id} data-your-log={l.id} className="flex flex-col border-t border-hair first:border-t-0">
            {editing === l.id ? (
              <LogEditForm
                log={l}
                minDay={minDay}
                today={today}
                busy={busy}
                error={error}
                onSave={(patch) => void run(() => actions.edit(l.id, patch), () => setEditing(null))}
                onCancel={() => {
                  setEditing(null);
                  setError('');
                }}
              />
            ) : (
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 text-[15px]">
                <span className="py-2">{logRow(l)}</span>
                <span className={glass ? 'flex gap-2 py-1.5' : 'flex'}>
                  <button type="button" data-edit-for={l.id} onClick={() => { opener.current = l.id; setEditing(l.id); }} className={glass ? GLASS_TAP : `${BTN} border-0`}>{edit}</button>
                  <button type="button" onClick={() => setAsking(l)} className={glass ? GLASS_TAP : `${BTN} border-0`}>{undo}</button>
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
      {asking && (
        <SpraySheet title={undoAsk(asking.result)} onClose={() => setAsking(null)}>
          <div role="group" aria-label={undoAsk(asking.result)} className="flex flex-col gap-3 pb-3">
            {error && <p role="alert" className="text-[15px]">{error}</p>}
            {glass ? (
              // Map-first: the kit's two answers, Undo in red (it takes the log away).
              <GlassConfirm
                yes={undo}
                no={keep}
                busy={busy}
                onYes={() =>
                  void run(
                    () => ('id' in asking ? actions.undo(asking.id) : actions.removeQueued(asking.clientId).then(onQueueChange)),
                    () => setAsking(null),
                  )
                }
                onNo={() => setAsking(null)}
              />
            ) : (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => ('id' in asking ? actions.undo(asking.id) : actions.removeQueued(asking.clientId).then(onQueueChange)),
                    () => setAsking(null),
                  )
                }
                className={`${BTN} bg-fg text-bg`}
              >
                {undo}
              </button>
              <button type="button" disabled={busy} onClick={() => setAsking(null)} className={BTN}>{keep}</button>
            </div>
            )}
          </div>
        </SpraySheet>
      )}
    </section>
  );
}
