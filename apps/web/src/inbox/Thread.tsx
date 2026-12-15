// A comment thread pushed inside the inbox sheet: the session's or the climb's comments, oldest first, and a field to
// answer. The calls are the session page's (sessions/Comments.tsx) and the climb page's (climb/useClimbComments.ts).
// Report, block and delete stay on the full page, one tap away through the row at the top.
import { useQueryClient } from '@tanstack/react-query';
import { COMMENT_MAX, GYMS, type SessionComment } from '@vekt/shared';
import { useState, type FormEvent, type ReactNode } from 'react';
import { haptics } from '../design/haptics';
import { AvatarChip, SheetRow, SheetRows } from '../design/sheetKit';
import { loadErrorLine, sessionCommentError } from '../climb/comments';
import { useClimbComments } from '../climb/useClimbComments';
import { addComment } from '../sessions/Comments';
import { useSessionDetail } from '../sessions/useSessionDetail';
import { FillButton, GroupLabel, PageText, fieldInput } from '../settings/rows';
import { relativeTime } from './copy';
import type { ThreadTarget } from './sheetModel';

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });

function CommentRows({ comments, now }: { comments: readonly SessionComment[]; now: number }) {
  if (comments.length === 0) return <PageText muted>No comments yet.</PageText>;
  return (
    <SheetRows>
      {comments.map((c) => (
        <div key={c.id} data-thread-comment className="flex gap-3 px-4 py-3">
          <AvatarChip name={c.author.name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline gap-2">
              <span className="min-w-0 truncate text-[15px] font-semibold">{c.own ? 'You' : c.author.name}</span>
              <time dateTime={new Date(c.at).toISOString()} className="shrink-0 text-[13px] text-[#8E8D95] tabular-nums">
                {relativeTime(c.at, now)}
              </time>
            </p>
            <p className="mt-0.5 text-[15px] leading-[1.4] break-words whitespace-pre-line text-[#E4E3E8]">{c.body}</p>
          </div>
        </div>
      ))}
    </SheetRows>
  );
}

/** The answer field: a text well and Post, the one filled action on the page. */
function ReplyBox({ post }: { post: (body: string) => Promise<unknown> }) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    setError('');
    try {
      await post(text);
      haptics.selectionChanged();
      setBody('');
    } catch (err) {
      setError(sessionCommentError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Add a comment" className="mx-4 mt-5 flex flex-col gap-2">
      <textarea
        aria-label="Add a comment"
        placeholder="Add a comment"
        rows={2}
        maxLength={COMMENT_MAX}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className={`${fieldInput} h-auto min-h-[76px] resize-none py-3 leading-[1.4]`}
      />
      {error && (
        <p role="alert" className="px-1 text-[15px] font-medium">
          {error}
        </p>
      )}
      <FillButton type="submit" disabled={busy || !body.trim()} name="post-comment" className="w-full">
        Post
      </FillButton>
    </form>
  );
}

function Frame({ open, children }: { open: ReactNode; children: ReactNode }) {
  return (
    <div data-thread>
      {open}
      {children}
    </div>
  );
}

function SessionThread({ id, go, now }: { id: string; go: (href: string) => void; now: number }) {
  const qc = useQueryClient();
  const q = useSessionDetail(id);
  if (q.isPending) return <PageText muted>Loading comments</PageText>;
  if (q.isError) return <Retry onTap={() => void q.refetch()} />;
  const d = q.data;
  if (!d) return <PageText muted>This session isn’t available.</PageText>;
  return (
    <Frame
      open={
        <SheetRows>
          <SheetRow title={d.own ? 'Your session' : `${d.person.name}’s session`} sub={`${day(d.day)}, ${GYMS.find((g) => g.slug === d.gym)?.name ?? d.gym}`} onTap={() => go(`/session/${encodeURIComponent(id)}`)} data="open-session" />
        </SheetRows>
      }
    >
      <GroupLabel>{d.comments.length === 1 ? '1 comment' : `${d.comments.length} comments`}</GroupLabel>
      <CommentRows comments={d.comments} now={now} />
      {d.private ? <PageText muted>This session is private, so it takes no comments.</PageText> : <ReplyBox post={(body) => addComment(qc, id, body)} />}
    </Frame>
  );
}

function ClimbThread({ id, go, now }: { id: string; go: (href: string) => void; now: number }) {
  const c = useClimbComments(id);
  let list: ReactNode;
  if (c.status === 'pending') list = <PageText muted>Loading comments</PageText>;
  else if (c.status === 'error') {
    const line = loadErrorLine(c.error);
    list = line.retry ? <Retry onTap={c.retry} /> : <PageText muted>{line.text}</PageText>;
  } else
    list = (
      <>
        <GroupLabel>{c.total === 1 ? '1 comment' : `${c.total} comments`}</GroupLabel>
        {/* The climb's list comes newest first; a thread reads oldest first. */}
        <CommentRows comments={[...c.rows].reverse()} now={now} />
        <ReplyBox
          post={async (body) => {
            await c.post(body);
          }}
        />
      </>
    );
  return (
    <Frame
      open={
        <SheetRows>
          <SheetRow title="Open the climb" sub="On the map, with every comment" onTap={() => go(`/climb/${encodeURIComponent(id)}`)} data="open-climb" />
        </SheetRows>
      }
    >
      {list}
    </Frame>
  );
}

function Retry({ onTap }: { onTap: () => void }) {
  return (
    <div role="alert" data-retry className="mx-4 mt-5 flex flex-col gap-3">
      <p className="px-1 text-[15px] font-semibold">Couldn’t load comments.</p>
      <FillButton plain onTap={onTap} name="retry" className="w-full">
        Try again
      </FillButton>
    </div>
  );
}

export function Thread({ target, go, now }: { target: ThreadTarget; go: (href: string) => void; now: number }) {
  return target.type === 'session' ? <SessionThread id={target.id} go={go} now={now} /> : <ClimbThread id={target.id} go={go} now={now} />;
}
