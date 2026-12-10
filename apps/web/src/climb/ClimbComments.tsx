// Comments on a climb (K8): "N comments", a compose box, then the rows newest first with Load more. Any signed-in
// climber can post, no send needed. Online only: nothing renders signed out or offline (the page passes no `p`).
// Each "...": your own comment Delete; someone else's Report comment, Block and Report climber. Game-free.
import { COMMENT_MAX, type ClimbComment, type ClimbPage } from '@vekt/shared';
import { useId, useState, type FormEvent } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { Avatar, age, quiet } from '../feed/cards/parts';
import { BlockStep, Sheet } from '../safety/PersonMenu';
import { ReportSheet, SHEET_ROW } from '../safety/ReportSheet';
import { useMe } from '../session';
import { commentErrorFor, counterText, headingText, menuActions, type CommentAction } from './comments';
import { useClimbComments } from './useClimbComments';

type Thread = ReturnType<typeof useClimbComments>;
type Step = 'menu' | 'reportComment' | 'reportClimber' | 'block';

function CommentSheet({ comment, thread, onClose }: { comment: ClimbComment; thread: Thread; onClose: () => void }) {
  const [step, setStep] = useState<Step>('menu');
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A report or block hides the comment: refresh once the sheet closes, so the row doesn't vanish mid-flow.
  const close = () => {
    if (changed) thread.refresh();
    onClose();
  };

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await thread.remove(comment.id);
      onClose();
    } catch {
      setError('Couldn’t delete. Try again.');
      setBusy(false);
    }
  }

  const pick: Record<CommentAction, () => void> = {
    Delete: () => void remove(),
    'Report comment': () => setStep('reportComment'),
    Block: () => setStep('block'),
    'Report climber': () => setStep('reportClimber'),
  };
  const who = comment.author.name;
  const title = step === 'block' ? `Block ${who}?` : step === 'reportComment' ? 'Report comment' : step === 'reportClimber' ? `Report ${who}` : comment.own ? 'Your comment' : who;

  return (
    <Sheet title={title} onClose={close}>
      {step === 'menu' && (
        <div className="flex flex-col border-b border-hair">
          {menuActions(comment).map((a) => (
            <button key={a} type="button" disabled={busy} data-comment-action={a} onClick={pick[a]} className={`${SHEET_ROW} disabled:opacity-40`}>
              {a}
            </button>
          ))}
          {error && (
            <p role="alert" className="py-2 text-[15px] font-medium">
              {error}
            </p>
          )}
        </div>
      )}
      {step === 'reportComment' && <ReportSheet target={{ type: 'climb_comment', id: comment.id }} onDone={close} onSent={() => setChanged(true)} />}
      {step === 'reportClimber' && (
        <ReportSheet target={{ type: 'player', id: comment.author.userId }} onDone={close} onSent={() => setChanged(true)} onBlock={() => setStep('block')} />
      )}
      {step === 'block' && (
        <BlockStep
          userId={comment.author.userId}
          onBlocked={() => {
            thread.refresh();
            onClose();
          }}
          onCancel={close}
        />
      )}
    </Sheet>
  );
}

function Row({ comment, now, onMore }: { comment: ClimbComment; now: number; onMore: () => void }) {
  return (
    <li data-climb-comment={comment.id} className="grid grid-cols-[36px_minmax(0,1fr)_auto] gap-2.5 border-t border-hair py-3 pl-4 pr-2">
      <Avatar name={comment.author.name} you={comment.own} size={36} />
      <div className="flex min-w-0 flex-col">
        <p className="flex items-baseline gap-1.5">
          <span className="truncate text-[15px] font-semibold">{comment.own ? 'You' : comment.author.name}</span>
          <span className={`${quiet} shrink-0`}>{age(comment.at, now)}</span>
        </p>
        <p className="mt-0.5 text-[15px] leading-[1.4] break-words whitespace-pre-line">{comment.body}</p>
      </div>
      <button
        type="button"
        aria-label={comment.own ? 'More for your comment' : `More for ${comment.author.name}'s comment`}
        aria-haspopup="dialog"
        data-comment-menu={comment.id}
        onClick={onMore}
        className="vekt-press -mt-2.5 grid size-11 place-items-center text-fg-muted hover:text-fg"
      >
        <RemixIcon className="size-5" name="dotsThree" />
      </button>
    </li>
  );
}

function Composer({ thread }: { thread: Thread }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const body = text.trim();
  const counter = counterText(text.length);
  const id = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body || busy) return;
    setBusy(true);
    setError('');
    try {
      if (await thread.post(body)) setText('');
    } catch (err) {
      setError(commentErrorFor(err)); // the text stays in the box
    } finally {
      setBusy(false);
    }
  }

  return (
    <form data-climb-comment-composer onSubmit={(e) => void submit(e)} className="flex flex-col gap-1.5 px-4 pb-3">
      <label htmlFor={id} className={quiet}>
        Add a comment
      </label>
      <textarea
        id={id}
        rows={2}
        value={text}
        maxLength={COMMENT_MAX}
        onChange={(e) => setText(e.target.value)}
        className="w-full resize-none rounded-xl border border-hair bg-tile px-3.5 py-2.5 text-[16px] leading-[1.4] text-fg"
      />
      {error && (
        <p role="alert" className="text-[13px] text-fg">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        {counter && <span className={`${quiet} tabular-nums`}>{counter}</span>}
        <button type="submit" disabled={!body || busy} className="vekt-press min-h-11 px-2 text-[15px] font-semibold text-yours disabled:opacity-40">
          Post
        </button>
      </div>
    </form>
  );
}

function Thread({ p }: { p: ClimbPage }) {
  const thread = useClimbComments(p.id);
  const [open, setOpen] = useState<ClimbComment | null>(null);
  const now = Date.now();
  return (
    <section data-climb-comments aria-label="Comments" className="flex flex-col">
      <h2 className="px-4 pt-4 pb-1.5 text-[15px] font-semibold tabular-nums">{headingText(thread.total)}</h2>
      {p.live ? (
        <Composer thread={thread} />
      ) : (
        <p data-climb-comments-closed className={`${quiet} px-4 pb-3`}>
          This climb is no longer on the wall. Comments are closed.
        </p>
      )}
      {thread.status === 'error' ? (
        <div className="flex flex-col items-start gap-1 border-t border-hair px-4 py-3">
          <p role="alert" className="text-[15px]">
            Couldn't load comments.
          </p>
          <button type="button" onClick={thread.retry} className="vekt-press min-h-11 text-[15px] font-medium underline underline-offset-4">
            Try again
          </button>
        </div>
      ) : thread.status === 'pending' ? (
        <p className={`${quiet} border-t border-hair px-4 py-3`} aria-busy="true">
          Loading
        </p>
      ) : thread.rows.length === 0 ? (
        <p className={`${quiet} border-t border-hair px-4 py-3`}>No comments yet. Be the first.</p>
      ) : (
        <ul className="flex flex-col">
          {thread.rows.map((c) => (
            <Row key={c.id} comment={c} now={now} onMore={() => setOpen(c)} />
          ))}
        </ul>
      )}
      {thread.hasNext && (
        <button
          type="button"
          disabled={thread.fetchingNext}
          onClick={thread.loadMore}
          className="vekt-press min-h-11 w-full border-t border-hair text-[15px] font-medium disabled:opacity-60"
        >
          {thread.fetchingNext ? 'Loading' : 'Load more'}
        </button>
      )}
      {open && <CommentSheet comment={open} thread={thread} onClose={() => setOpen(null)} />}
    </section>
  );
}

/** Only for a signed-in climber; the page passes `p` only when it is online. */
export function ClimbComments({ p }: { p: ClimbPage }) {
  const me = useMe();
  return me.data ? <Thread p={p} /> : null;
}
