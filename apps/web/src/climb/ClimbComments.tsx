// Comments on a climb (K8): "N comments", a compose box, then the rows newest first with Load more. Any signed-in
// climber can post, no send needed. Online only: nothing renders signed out or offline (the page passes no `p`).
// Each "...": your own comment Delete; someone else's Report comment, Block and Report climber. Game-free.
import { COMMENT_MAX, type ClimbComment, type ClimbPage } from '@vekt/shared';
import { useId, useState, type FormEvent } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { Avatar, PersonAvatarLink, PersonName, age, quiet } from '../feed/cards/parts';
import { BlockStep, Sheet } from '../safety/PersonMenu';
import { ReportSheet, SHEET_ROW } from '../safety/ReportSheet';
import { useMe } from '../session';
import { commentErrorFor, counterText, editedComposer, headingText, loadErrorLine, menuActions, type CommentAction } from './comments';
import { useClimbComments } from './useClimbComments';

type Thread = ReturnType<typeof useClimbComments>;
type Step = 'menu' | 'confirmDelete' | 'reportComment' | 'reportClimber' | 'block';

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
    Delete: () => setStep('confirmDelete'),
    'Report comment': () => setStep('reportComment'),
    Block: () => setStep('block'),
    'Report climber': () => setStep('reportClimber'),
  };
  const who = comment.author.name;
  const title = step === 'confirmDelete' ? 'Delete comment' : step === 'block' ? `Block ${who}?` : step === 'reportComment' ? 'Report comment' : step === 'reportClimber' ? `Report ${who}` : comment.own ? 'Your comment' : who;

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
      {step === 'confirmDelete' && (
        <div data-comment-confirm role="group" aria-label="Delete this comment" className="flex flex-col gap-1 pb-3">
          <p className="text-[15px] font-semibold">Delete this comment?</p>
          <p className="text-[13px] text-fg-muted">This can't be undone.</p>
          {error && (
            <p role="alert" className="text-[15px] font-medium">
              {error}
            </p>
          )}
          <div className="flex items-center gap-2 pt-1">
            <button type="button" disabled={busy} onClick={() => void remove()} className="vekt-press inline-flex min-h-[44px] items-center rounded-full border border-red px-4 text-[15px] font-semibold text-red disabled:opacity-40">
              Delete
            </button>
            <button type="button" disabled={busy} onClick={() => setStep('menu')} className="vekt-press min-h-[44px] px-3 text-[15px] font-medium underline underline-offset-4">
              Keep
            </button>
          </div>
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

function Row({ comment, now, onMore, go }: { comment: ClimbComment; now: number; onMore: () => void; go?: (href: string) => void }) {
  return (
    <li data-climb-comment={comment.id} className="grid grid-cols-[36px_minmax(0,1fr)_auto] gap-2.5 border-t border-hair py-3 pl-4 pr-2">
      <PersonAvatarLink person={comment.author} you={comment.own} go={go}>
        <Avatar name={comment.author.name} you={comment.own} size={36} />
      </PersonAvatarLink>
      <div className="flex min-w-0 flex-col">
        <p className="flex items-baseline gap-1.5">
          <span className="truncate text-[15px] font-semibold"><PersonName person={comment.author} you={comment.own} go={go} /></span>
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
  const [{ text, error }, setComposer] = useState({ text: '', error: '' });
  const [busy, setBusy] = useState(false);
  const body = text.trim();
  const counter = counterText(text.length);
  const id = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body || busy) return;
    setBusy(true);
    setComposer((c) => ({ ...c, error: '' }));
    try {
      if (await thread.post(body)) setComposer({ text: '', error: '' });
    } catch (err) {
      setComposer((c) => ({ ...c, error: commentErrorFor(err) })); // the text stays in the box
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
        onChange={(e) => setComposer((c) => editedComposer(c, e.target.value))}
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

function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  const line = loadErrorLine(error);
  return (
    <div className="flex flex-col items-start gap-1 border-t border-hair px-4 py-3">
      <p role="alert" className="text-[15px]">
        {line.text}
      </p>
      {line.retry && (
        <button type="button" onClick={retry} className="vekt-press min-h-11 text-[15px] font-medium underline underline-offset-4">
          Try again
        </button>
      )}
    </div>
  );
}

function Thread({ p, go }: { p: ClimbPage; go?: (href: string) => void }) {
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
        <LoadError error={thread.error} retry={thread.retry} />
      ) : thread.status === 'pending' ? (
        <p className={`${quiet} border-t border-hair px-4 py-3`} aria-busy="true">
          Loading
        </p>
      ) : thread.rows.length === 0 ? (
        <p className={`${quiet} border-t border-hair px-4 py-3`}>No comments yet.</p>
      ) : (
        <ul className="flex flex-col">
          {thread.rows.map((c) => (
            <Row key={c.id} comment={c} now={now} onMore={() => setOpen(c)} go={go} />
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

/** Only for a signed-in climber; the page passes `p` only when it is online. With `go`, names open climber pages. */
export function ClimbComments({ p, go }: { p: ClimbPage; go?: (href: string) => void }) {
  const me = useMe();
  return me.data ? <Thread p={p} go={go} /> : null;
}
