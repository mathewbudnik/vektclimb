// A session's comments (spec 2026-12-06-sessions-feed, calls 4, 6 and 7): "N comments", one row each (avatar, name,
// time, text, ⋯), then a sticky "Add a comment" field with Post. No field on a private session.
// Each ⋯: your own comment Delete; someone else's Report comment, Block and Report climber (and Delete on your session).
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { COMMENT_MAX, type SessionComment, type SessionDetail } from '@vekt/shared';
import { useState, type FormEvent, type RefObject } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { Avatar, PersonAvatarLink, PersonName, age, quiet } from '../feed/cards/parts';
import { BlockStep, Sheet } from '../safety/PersonMenu';
import { ReportSheet, SHEET_ROW } from '../safety/ReportSheet';
import { sessionCommentError, withCommentId } from '../climb/comments';
import { ApiError } from '../session';
import { sessionApiPath, sessionDetailKey } from './useSessionDetail';

// ---------- calls and cache ----------

export async function postComment(sessionId: string, body: string): Promise<SessionComment> {
  const path = sessionApiPath(sessionId);
  if (!path) throw new ApiError(404, 'not_found');
  return withCommentId(`session:${sessionId}`, body, async (id) => {
    const res = await fetch(`${path}/comments`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, body }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new ApiError(res.status, json.error ?? 'failed');
    const { SessionCommentSchema } = await import('@vekt/shared');
    return SessionCommentSchema.parse(json);
  });
}

export async function deleteComment(commentId: string): Promise<void> {
  const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok && res.status !== 404) throw new ApiError(res.status, 'failed'); // 404: already gone
}

export const commentError = sessionCommentError;

const patchComments = (qc: QueryClient, sessionId: string, fn: (c: SessionComment[]) => SessionComment[]) =>
  qc.setQueryData<SessionDetail | null>(sessionDetailKey(sessionId), (d) => d && { ...d, comments: fn(d.comments) });

/** Post, add it under the others, and refresh the feed's comment counts. */
export async function addComment(qc: QueryClient, sessionId: string, body: string): Promise<void> {
  const comment = await postComment(sessionId, body);
  patchComments(qc, sessionId, (cs) => [...cs.filter((c) => c.id !== comment.id), comment]);
  void qc.invalidateQueries({ queryKey: ['feed'] });
}

/** Delete, drop it from the page at once, and refresh the feed's comment counts. */
export async function removeComment(qc: QueryClient, sessionId: string, commentId: string): Promise<void> {
  await deleteComment(commentId);
  patchComments(qc, sessionId, (cs) => cs.filter((c) => c.id !== commentId));
  void qc.invalidateQueries({ queryKey: ['feed'] });
}

export type CommentAction = 'Delete' | 'Report comment' | 'Block' | 'Report climber';

/** What a comment's ⋯ offers. The session's owner may delete any comment on it (call 6). */
export function commentActions(comment: Pick<SessionComment, 'own'>, sessionOwn: boolean): CommentAction[] {
  if (comment.own) return ['Delete'];
  return [...(sessionOwn ? (['Delete'] as const) : []), 'Report comment', 'Block', 'Report climber'];
}

// ---------- the ⋯ sheet ----------

type Step = 'menu' | 'confirmDelete' | 'reportComment' | 'reportClimber' | 'block';

function CommentSheet({ comment, sessionId, sessionOwn, onClose }: { comment: SessionComment; sessionId: string; sessionOwn: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>('menu');
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = comment.own ? 'Your comment' : comment.author.name;
  // A report or block hides the comment: refresh the page once the sheet closes, so the row doesn't vanish mid-flow.
  const close = () => {
    if (changed) void qc.invalidateQueries({ queryKey: sessionDetailKey(sessionId) });
    onClose();
  };

  async function remove() {
    setBusy(true);
    setError('');
    try {
      await removeComment(qc, sessionId, comment.id);
      onClose();
    } catch {
      setError('Couldn’t delete. Try again.');
      setBusy(false);
    }
  }

  const pick: Record<CommentAction, () => void> = {
    Delete: () => setStep('confirmDelete'), // asks first, as a climb's comment does (climb/ClimbComments.tsx)
    'Report comment': () => setStep('reportComment'),
    Block: () => setStep('block'),
    'Report climber': () => setStep('reportClimber'),
  };
  const title = step === 'confirmDelete' ? 'Delete comment' : step === 'block' ? `Block ${comment.author.name}?` : step === 'reportComment' ? 'Report comment' : step === 'reportClimber' ? `Report ${comment.author.name}` : name;

  return (
    <Sheet title={title} onClose={close}>
      {step === 'menu' && (
        <div className="flex flex-col border-b border-hair">
          {commentActions(comment, sessionOwn).map((a) => (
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
      {step === 'reportComment' && <ReportSheet target={{ type: 'comment', id: comment.id }} onDone={close} onSent={() => setChanged(true)} />}
      {step === 'reportClimber' && (
        <ReportSheet target={{ type: 'player', id: comment.author.userId }} onDone={close} onSent={() => setChanged(true)} onBlock={() => setStep('block')} />
      )}
      {step === 'block' && (
        <BlockStep
          userId={comment.author.userId}
          onBlocked={() => {
            void qc.invalidateQueries({ queryKey: sessionDetailKey(sessionId) });
            void qc.invalidateQueries({ queryKey: ['feed'] }); // their posts leave the feed too
            onClose();
          }}
          onCancel={close}
        />
      )}
    </Sheet>
  );
}

// ---------- the list and the field ----------

function CommentRow({ comment, now, onMore, go }: { comment: SessionComment; now: number; onMore: () => void; go?: (href: string) => void }) {
  return (
    <li data-session-comment={comment.id} className="grid grid-cols-[36px_minmax(0,1fr)_auto] gap-2.5 border-t border-hair py-3 pl-4 pr-2">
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

function Composer({ sessionId, input, autoFocus }: { sessionId: string; input: RefObject<HTMLInputElement | null>; autoFocus: boolean }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const body = text.trim();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body || busy) return;
    setBusy(true);
    setError('');
    try {
      await addComment(qc, sessionId, body);
      setText('');
    } catch (err) {
      setError(commentError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      data-comment-composer
      onSubmit={(e) => void submit(e)}
      className="sticky bottom-0 z-[1] mt-auto flex flex-col border-t border-hair bg-bg px-4 pt-2.5 pb-3"
    >
      {error && (
        <p role="alert" className="pb-1.5 text-[13px] text-fg">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2">
        <input
          ref={input}
          // ?comment=1: the feed's Comment button opens the page ready to type.
          autoFocus={autoFocus}
          aria-label="Add a comment"
          placeholder="Add a comment"
          value={text}
          maxLength={COMMENT_MAX}
          onChange={(e) => setText(e.target.value)}
          className="h-10 min-w-0 flex-1 rounded-full border border-hair bg-tile px-3.5 text-[16px] text-fg placeholder:text-fg-muted"
        />
        <button type="submit" disabled={!body || busy} className="vekt-press min-h-11 px-2 text-[15px] font-semibold text-yours disabled:opacity-40">
          Post
        </button>
      </div>
    </form>
  );
}

/** "N comments" and the rows; then the field, unless the session is private. */
export function Comments({ detail, now, input, autoFocus, go }: { detail: SessionDetail; now: number; input: RefObject<HTMLInputElement | null>; autoFocus: boolean; go?: (href: string) => void }) {
  const [open, setOpen] = useState<SessionComment | null>(null);
  const n = detail.comments.length;
  return (
    <>
      {n > 0 && (
        <section data-session-comments aria-label="Comments" className="flex flex-col">
          <h2 className="px-4 pt-4 pb-1.5 text-[15px] font-semibold tabular-nums">
            {n} {n === 1 ? 'comment' : 'comments'}
          </h2>
          <ul className="flex flex-col">
            {detail.comments.map((c) => (
              <CommentRow key={c.id} comment={c} now={now} onMore={() => setOpen(c)} go={go} />
            ))}
          </ul>
        </section>
      )}
      {!detail.private && <Composer sessionId={detail.id} input={input} autoFocus={autoFocus} />}
      {open && <CommentSheet comment={open} sessionId={detail.id} sessionOwn={detail.own} onClose={() => setOpen(null)} />}
    </>
  );
}
