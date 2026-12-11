// The sheet's content: an optional note and Send. Online only; a failure keeps the note in the field.
import { MISSING_CLIMB_NOTE_MAX, type MissingClimbReport } from '@vekt/shared';
import { useState } from 'react';
import { pill } from '../design/pill';
import { SHEET_ACTION } from '../safety/ReportSheet';
import { postMissingClimb } from './api';
import { NOTE_LABEL, NOTE_PLACEHOLDER, THANKS, intro, sendError } from './copy';

/** The request body: no `note` key when the field is blank. */
export const requestFor = (gym: string, wallId: string, note: string): MissingClimbReport => {
  const text = note.trim();
  return { gym, wallId, ...(text ? { note: text } : {}) };
};

export type Attempt = { ok: true } | { ok: false; message: string };

export async function attempt(body: MissingClimbReport): Promise<Attempt> {
  try {
    await postMissingClimb(body);
    return { ok: true };
  } catch (e) {
    return { ok: false, message: sendError(e) };
  }
}

export function Sent({ onDone }: { onDone: () => void }) {
  return (
    <div data-missing-sent className="flex flex-col gap-2">
      <p role="status" className="text-[17px] leading-[1.4]">
        {THANKS}
      </p>
      <button type="button" onClick={onDone} className={`${SHEET_ACTION} -ml-2 self-start`}>
        Done
      </button>
    </div>
  );
}

type Props = { gym: string; wallId: string; wallName: string; onDone: () => void };

export function MissingClimbSheet({ gym, wallId, wallName, onDone }: Props) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function send() {
    setBusy(true);
    setError('');
    const result = await attempt(requestFor(gym, wallId, note));
    if (result.ok) setSent(true);
    else setError(result.message);
    setBusy(false);
  }

  if (sent) return <Sent onDone={onDone} />;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[16px] leading-[1.4]">{intro(wallName)}</p>
      <label className="flex flex-col gap-1">
        <span className="text-[15px] font-semibold">{NOTE_LABEL}</span>
        <textarea
          value={note}
          maxLength={MISSING_CLIMB_NOTE_MAX}
          rows={3}
          onChange={(e) => setNote(e.target.value)}
          placeholder={NOTE_PLACEHOLDER}
          className="w-full resize-none rounded-xl border border-hair bg-tile px-3.5 py-2.5 text-[16px] text-fg outline-hidden placeholder:text-fg-muted focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fg"
        />
        <span aria-live="polite" className="self-end text-[13px] text-fg-muted tabular-nums">
          {note.length}/{MISSING_CLIMB_NOTE_MAX}
        </span>
      </label>
      {error && (
        <p role="alert" className="text-[15px] font-medium">
          {error}
        </p>
      )}
      <button type="button" disabled={busy} onClick={() => void send()} className={`${pill} self-start`}>
        Send
      </button>
    </div>
  );
}
