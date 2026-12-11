// What a share says under the Respect bar: "Link copied" for a moment, or, when nothing could share or copy,
// the link itself in a read-only field that selects itself, to copy by hand. A closed share sheet says nothing.
import { useEffect, useRef, useState } from 'react';
import { shareSession, type ShareResult } from './share';

type Note = { kind: 'copied' } | { kind: 'failed'; url: string } | null;

export function useShare() {
  const [note, setNote] = useState<Note>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const share = async (title: string, url: string): Promise<ShareResult> => {
    const result = await shareSession({ title, url });
    clearTimeout(timer.current);
    if (result === 'copied') {
      setNote({ kind: 'copied' });
      timer.current = setTimeout(() => setNote(null), 2000);
    } else if (result === 'failed') setNote({ kind: 'failed', url });
    else setNote(null);
    return result;
  };
  return { note, share };
}

export function ShareNote({ note, label = 'Session link' }: { note: Note; label?: string }) {
  return (
    <div role="status" data-share-note={note?.kind} className={note ? 'flex flex-col gap-1 px-4 pb-2.5 text-[13px] text-fg-muted' : 'sr-only'}>
      {note?.kind === 'copied' && 'Link copied'}
      {note?.kind === 'failed' && (
        <>
          <span>Couldn't copy. Here's the link:</span>
          <input
            readOnly
            aria-label={label}
            value={note.url}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
            className="h-9 w-full rounded-lg border border-hair bg-tile px-2.5 text-[15px] text-fg"
          />
        </>
      )}
    </div>
  );
}
