// The note step: after a log, one optional private note for the run, kept on the first send that was saved. Collapsed
// by default ("Add a note"); saved through the offline note queue, which waits for the send to be on the server.
import { useState } from 'react';
import { NOTE_MAX } from '@vekt/shared';
import { noteQueue } from './noteQueue';
import type { TickRun } from './TickMoment';

/** The send the run's note belongs to: the first logged climb the server kept, or the first one while the log is queued offline. Null when none was saved. */
export function noteTarget(run: TickRun): string | null {
  const outcome = run.outcome;
  const sends = run.scoutables ?? [];
  if (outcome?.status === 'queued') return sends[0]?.clientId ?? null;
  if (outcome?.status !== 'synced') return null;
  const kept = new Set(outcome.accepted.map((a) => a.clientId));
  return sends.find((s) => kept.has(s.clientId))?.clientId ?? null;
}

const BUTTON = 'vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4';

/** Whether Save is allowed: some text, or an empty text over a saved note (which clears it). */
export const canSave = (text: string, initial: string) => text.trim() !== '' || initial !== '';

/** Writes the note to the offline queue, then asks it to flush. False when the queue write failed (nothing was kept). */
export async function saveNote(userId: string, clientId: string, note: string, queue: Pick<typeof noteQueue, 'put' | 'flush'> = noteQueue): Promise<boolean> {
  try {
    await queue.put(userId, clientId, note);
  } catch {
    return false; // no IndexedDB: the note is not kept
  }
  void queue.flush(userId).catch(() => undefined);
  return true;
}

/** The open note: a text area with a counter. `initial` is the saved note being edited; saving it empty clears it. */
export function NoteForm({
  initial = '',
  failed = false,
  dirty = false,
  saveLabel = 'Save note',
  onSave,
  onCancel,
}: {
  initial?: string;
  failed?: boolean;
  /** Something beside the text changed (the edit panel's day), so Save is allowed on an unchanged empty note. */
  dirty?: boolean;
  saveLabel?: string;
  onSave: (note: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  return (
    <form
      data-note-form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty || canSave(text, initial)) onSave(text.trim());
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="sr-only">Note</span>
        <textarea
          value={text}
          maxLength={NOTE_MAX}
          rows={3}
          onChange={(e) => setText(e.target.value)}
          placeholder="Beta, how it felt, what to try next"
          className="min-h-[88px] w-full resize-none rounded-lg border border-hair bg-bg p-3 text-[16px] text-fg placeholder:text-fg-muted"
        />
      </label>
      {failed && (
        <p role="alert" data-note-error className="text-[15px] font-medium">
          Couldn't save the note
        </p>
      )}
      <div className="flex items-center gap-2">
        <span data-note-count className="text-[13px] text-fg-muted tabular-nums">
          {text.length}/{NOTE_MAX}
        </span>
        <button type="button" onClick={onCancel} className={`${BUTTON} ml-auto`}>
          Cancel
        </button>
        <button type="submit" disabled={!dirty && !canSave(text, initial)} className="vekt-cta min-h-11 px-4 text-[15px] disabled:opacity-40">
          {saveLabel}
        </button>
      </div>
    </form>
  );
}

export function NoteStep({ run, userId }: { run: TickRun; userId: string }) {
  const target = noteTarget(run);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  /** What was saved on this send, so Edit opens it. */
  const [saved, setSaved] = useState('');
  if (!target) return null;
  const save = async (note: string) => {
    if (await saveNote(userId, target, note)) {
      setSaved(note);
      setFailed(false);
      setOpen(false);
    } else {
      setFailed(true); // the form stays open with its text
    }
  };
  if (open) return <NoteForm initial={saved} failed={failed} onSave={(note) => void save(note)} onCancel={() => { setFailed(false); setOpen(false); }} />;
  return (
    <div data-note-step className="flex items-center">
      <button type="button" onClick={() => setOpen(true)} className={BUTTON}>
        {saved ? 'Note saved. Edit' : 'Add a note'}
      </button>
    </div>
  );
}
