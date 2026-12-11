// The ⋯ on one of your sends on the session page (K6): Edit (the day and the note) and Delete (an inline confirm).
// Online only: a failed call shows one plain line and the row stays as it was. `useAscentMenu` hands the page the
// trigger (for the row) and the panel (under the row); `AscentMenu` is the two together.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SessionDetail } from '@vekt/shared';
import { ApiError } from '../session';
import { RemixIcon } from '../design/remixIcons';
import { GYM_TZ } from '../feed/cards/parts';
import { earliestDay, gymToday, type LogWhen } from '../log/checkIn';
import { LogWhenPicker } from '../log/LogWhenPicker';
import { NoteForm } from '../log/NoteStep';
import { deleteAscent, editAscent, editBody, failureLine, whenOf, type AscentChange } from './ascentApi';
import { deleteNote } from './sessionCopy';

type Send = Pick<SessionDetail['climbs'][number], 'ascentId' | 'scored' | 'note' | 'canMoveDay'>;
type Props = { c: Send; sessionDay: string; gameOn: boolean; onChanged: (change: AscentChange) => void; /** The server says the send is gone: the page reloads to match. */ onGone?: () => void };

const ITEM = 'vekt-press flex min-h-[44px] w-full items-center rounded-lg px-3 py-2 text-left text-[15px] font-semibold hover:bg-fg/5';
const LINK = 'vekt-press inline-flex min-h-[44px] items-center px-3 text-[15px] font-medium underline underline-offset-4';

export function MenuList({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div role="menu" className="absolute top-full right-0 z-10 flex w-44 flex-col rounded-2xl bg-bg p-1 shadow-lg ring-1 ring-hair">
      <button type="button" role="menuitem" onClick={onEdit} className={ITEM}>
        Edit
      </button>
      <button type="button" role="menuitem" onClick={onDelete} className={ITEM}>
        Delete
      </button>
    </div>
  );
}

export function DeleteConfirm({ gameOn, scored, busy, error, onDelete, onKeep }: { gameOn: boolean; scored: boolean; busy: boolean; error: string | null; onDelete: () => void; onKeep: () => void }) {
  const game = deleteNote(gameOn, scored);
  return (
    <div data-ascent-confirm role="group" aria-label="Delete this send" className="flex flex-col gap-1 pb-3">
      <p className="text-[15px] font-semibold">Delete this send?</p>
      <p className="text-[13px] text-fg-muted">It comes off your sessions and pyramid. This can't be undone.</p>
      {game && <p className="text-[13px] text-fg-muted">{game}</p>}
      {error && (
        <p role="alert" data-ascent-error className="text-[15px] font-medium">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2 pt-1">
        <button type="button" disabled={busy} onClick={onDelete} className="vekt-press inline-flex min-h-[44px] items-center rounded-full border border-red px-4 text-[15px] font-semibold text-red disabled:opacity-40">
          Delete
        </button>
        <button type="button" disabled={busy} onClick={onKeep} className={LINK}>
          Keep
        </button>
      </div>
    </div>
  );
}

export function EditPanel({ canMoveDay, sessionDay, savedNote, busy, error, onSave, onCancel }: { canMoveDay: boolean; sessionDay: string; savedNote: string; busy: boolean; error: string | null; onSave: (p: { when: LogWhen; note: string }) => void; onCancel: () => void }) {
  const today = gymToday(GYM_TZ);
  const [when, setWhen] = useState<LogWhen>(whenOf(sessionDay, today));
  const dayMoved = canMoveDay && editBody({ sessionDay, today, savedNote, canMoveDay, when, note: savedNote }).day !== undefined;
  return (
    <div data-ascent-edit className="flex flex-col gap-3 pb-3">
      <p className="text-[15px] font-semibold">Edit send</p>
      {canMoveDay ? <LogWhenPicker value={when} onChange={setWhen} min={earliestDay(null, GYM_TZ)} max={today} /> : <p className="text-[13px] text-fg-muted">The day can't be changed on this send.</p>}
      <NoteForm initial={savedNote} dirty={dayMoved} saveLabel="Save" onSave={(note) => !busy && onSave({ when, note })} onCancel={onCancel} />
      {error && (
        <p role="alert" data-ascent-error className="text-[15px] font-medium">
          {error}
        </p>
      )}
    </div>
  );
}

type Mode = 'closed' | 'menu' | 'confirm' | 'edit';

/** The trigger goes in the row, the panel under it. */
export function useAscentMenu({ c, sessionDay, gameOn, onChanged, onGone }: Props): { trigger: ReactNode; panel: ReactNode } {
  const [mode, setMode] = useState<Mode>('closed');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuOpen = mode === 'menu';
  // The list closes on Escape (focus back on the ⋯) or a press outside it, as the post menu does.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMode('closed');
      trigger.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setMode('closed');
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [menuOpen]);

  const close = () => {
    setMode('closed');
    setError(null);
  };
  const run = async (work: () => Promise<AscentChange>) => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await work());
      setMode('closed');
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) onGone?.();
      setError(failureLine(e));
    } finally {
      setBusy(false);
    }
  };

  const triggerNode = (
    <div ref={root} className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        aria-label="More for this send"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        data-ascent-menu={c.ascentId}
        onClick={() => setMode(menuOpen ? 'closed' : 'menu')}
        className="vekt-press -mr-2.5 grid size-11 place-items-center rounded-full text-fg-muted hover:text-fg"
      >
        <RemixIcon className="size-6" name="dotsThree" />
      </button>
      {menuOpen && <MenuList onEdit={() => setMode('edit')} onDelete={() => setMode('confirm')} />}
    </div>
  );

  const panel =
    mode === 'confirm' ? (
      <DeleteConfirm
        gameOn={gameOn}
        scored={c.scored}
        busy={busy}
        error={error}
        onKeep={close}
        onDelete={() => void run(async () => { await deleteAscent(c.ascentId); return { kind: 'deleted' }; })}
      />
    ) : mode === 'edit' ? (
      <EditPanel
        canMoveDay={c.canMoveDay === true}
        sessionDay={sessionDay}
        savedNote={c.note ?? ''}
        busy={busy}
        error={error}
        onCancel={close}
        onSave={({ when, note }) => {
          const body = editBody({ sessionDay, today: gymToday(GYM_TZ), savedNote: c.note ?? '', canMoveDay: c.canMoveDay === true, when, note });
          if (Object.keys(body).length === 0) return close(); // nothing changed
          void run(async () => ({ kind: 'edited', sessionId: (await editAscent(c.ascentId, body)).sessionId }));
        }}
      />
    ) : null;

  return { trigger: triggerNode, panel };
}

export function AscentMenu(props: Props) {
  const { trigger, panel } = useAscentMenu(props);
  return (
    <>
      {trigger}
      {panel}
    </>
  );
}
