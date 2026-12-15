// A session pushed inside the feed sheet (map-first, 2026-12-14), from GET /api/sessions/{userId}/{gym}/{day}. The header
// is the mock-up You sheet's (lab/halftone-map/R7.tsx: round initial, name, place); the body is its climb sheet's stat
// strip, Respect, the climbs as grouped rows (each opens its climb), then the comments with a field to add one.
// Report and Block keep the app's safety sheets (safety/), which sit over this one.
import { useQueryClient } from '@tanstack/react-query';
import { COMMENT_MAX, type SessionComment, type SessionDetail } from '@vekt/shared';
import { useState, type FormEvent } from 'react';
import { boxOf, GlassMenu, type Box, type GlassMenuItem } from '../../design/GlassMenu';
import { haptic } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { SheetHeadButton, SheetRows } from '../../design/sheetKit';
import { BlockStep, Sheet } from '../../safety/PersonMenu';
import { ReportSheet } from '../../safety/ReportSheet';
import { HIDDEN_NAME } from '../../safety/useNameFor';
import { addComment, commentActions, commentError, removeComment, type CommentAction } from '../../sessions/Comments';
import { climbTryNote } from '../../sessions/sessionCopy';
import { sessionDetailKey, useSessionDetail } from '../../sessions/useSessionDetail';
import { setSessionPrivate, unfollow } from '../api';
import { GYM_TZ, gymName } from '../cards/parts';
import { sessionRespectCache } from '../Respect';
import { RespectTile } from './FeedPosts';
import { dayLabel, rowTime } from './feedItems';
import { Caption, ClimbRow, colourName, GlassAvatar, Quiet, Retry, StatStrip } from './parts';

/** "1 h 40 min", "45 min": how long the climber was in, from the check-in. */
export const minutesText = (m: number): string => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);

type Safety = { kind: 'player' | 'comment'; id: string; name: string; step: 'report' | 'block' };

/** Report or Block, in the app's safety sheet over this one. */
function SafetySheet({ safety, onClose, onDone }: { safety: Safety; onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState(safety.step);
  const title = step === 'block' ? `Block ${safety.name}?` : safety.kind === 'comment' ? 'Report comment' : `Report ${safety.name}`;
  return (
    <Sheet title={title} onClose={onClose}>
      {step === 'report' ? (
        <ReportSheet target={{ type: safety.kind, id: safety.id }} onDone={onClose} onSent={onDone} onBlock={safety.kind === 'player' ? () => setStep('block') : undefined} />
      ) : (
        <BlockStep
          userId={safety.id}
          onBlocked={() => {
            onDone();
            onClose();
          }}
          onCancel={onClose}
        />
      )}
    </Sheet>
  );
}

/** The pushed session's header: back, who, where and when, More, close. */
export function SessionHead({ id, onBack, onClose }: { id: string; onBack: () => void; onClose: () => void }) {
  const qc = useQueryClient();
  const detail = useSessionDetail(id).data ?? null;
  const [menu, setMenu] = useState<Box | null>(null);
  const [safety, setSafety] = useState<Safety | null>(null);
  const [error, setError] = useState(false);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['feed'] });
    void qc.invalidateQueries({ queryKey: sessionDetailKey(id) });
  };
  const name = detail ? (detail.own ? 'You' : detail.person.name) : '';
  // The day as the feed's captions say it ("Today", "Yesterday", "Saturday", "4 Dec").
  const sub = detail ? [gymName(detail.gym), dayLabel(detail.startAt, Date.now(), GYM_TZ), detail.minutes ? minutesText(detail.minutes) : null].filter(Boolean).join(' · ') : 'Loading the session';

  const items: GlassMenuItem[] = !detail
    ? []
    : detail.own
      ? [{ id: 'privacy', label: detail.private ? 'Show in the feed' : 'Keep private', icon: detail.private ? 'eye' : 'eyeOff' }]
      : [
          ...(detail.person.following ? [{ id: 'unfollow', label: `Unfollow ${detail.person.name}` }] : []),
          // "A climber" is nobody nameable to act on (as safety/PersonMenu decides).
          ...(detail.person.name === HIDDEN_NAME
            ? []
            : ([
                { id: 'report', label: `Report ${detail.person.name}`, icon: 'flag' },
                { id: 'block', label: `Block ${detail.person.name}`, icon: 'forbid' },
              ] satisfies GlassMenuItem[])),
        ];

  async function pick(what: string) {
    setMenu(null);
    if (!detail) return;
    if (what === 'report' || what === 'block') return setSafety({ kind: 'player', id: detail.person.userId, name: detail.person.name, step: what });
    setError(false);
    try {
      if (what === 'privacy') await setSessionPrivate(detail.gym, detail.day, !detail.private);
      else if (what === 'unfollow') await unfollow(detail.person.userId);
      haptic('commit');
      refresh();
    } catch {
      setError(true);
    }
  }

  return (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      <SheetHeadButton name="session-back" icon="arrowLeftS" label="Back to the feed" onTap={onBack} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[20px] leading-tight font-semibold">{name}</span>
        <span className="block truncate text-[14px] text-[#9A99A2]">{error ? 'Not saved. Try again.' : sub}</span>
      </span>
      {items.length > 0 && <SheetHeadButton name="session-more" icon="dotsThree" label="More for this session" onTap={(el) => setMenu(boxOf(el))} />}
      <SheetHeadButton name="session-close" icon="close" label="Close" onTap={onClose} />
      {menu && <GlassMenu from={menu} label="More for this session" groups={[items]} kind="menu" align="right" onPick={(what) => void pick(what)} onClose={() => setMenu(null)} dataAttr={{ 'data-session-menu': '' }} />}
      {safety && <SafetySheet safety={safety} onClose={() => setSafety(null)} onDone={refresh} />}
    </div>
  );
}

function Climbs({ detail, onClimb }: { detail: SessionDetail; onClimb: (climbId: string) => void }) {
  if (detail.climbs.length === 0) return null;
  const n = detail.climbs.length;
  return (
    <>
      <Caption>
        {n} {n === 1 ? 'climb' : 'climbs'}
      </Caption>
      <SheetRows>
        {detail.climbs.map((c) => {
          const colour = c.holdHex ?? c.hold;
          // A spray wall send is a problem, not a set climb: no climb sheet to open.
          if (c.spray) return <ClimbRow key={c.ascentId} grade={c.grade} colour={colour} title={c.problemName ?? 'Spray wall problem'} sub={c.wall} value={climbTryNote(c) || undefined} dataAttr={{ 'data-session-climb': c.ascentId }} />;
          const title = colourName(colour) ?? c.hold;
          return (
            <ClimbRow
              key={c.ascentId}
              grade={c.grade}
              colour={colour}
              title={title}
              sub={c.wall}
              value={climbTryNote(c) || undefined}
              label={`Open the ${c.grade} ${title.toLowerCase()} on ${c.wall}`}
              onTap={() => onClimb(c.climbId)}
              dataAttr={{ 'data-session-climb': c.ascentId }}
            />
          );
        })}
      </SheetRows>
    </>
  );
}

function CommentRow({ comment, now, onMore }: { comment: SessionComment; now: number; onMore: (el: HTMLElement) => void }) {
  return (
    <div data-session-comment={comment.id} className="flex gap-3 py-3 pr-2 pl-4">
      <GlassAvatar name={comment.author.name} size={32} />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-1.5">
          <span className="truncate text-[15px] font-semibold">{comment.own ? 'You' : comment.author.name}</span>
          <span className="shrink-0 text-[13px] text-[#9A99A2]">{rowTime(comment.at, now, GYM_TZ)}</span>
        </p>
        <p className="mt-0.5 text-[15px] leading-[1.4] break-words whitespace-pre-line">{comment.body}</p>
      </div>
      <button
        type="button"
        aria-label={comment.own ? 'More for your comment' : `More for ${comment.author.name}'s comment`}
        aria-haspopup="menu"
        data-comment-menu={comment.id}
        onClick={(e) => onMore(e.currentTarget)}
        className="-mt-2 grid size-11 shrink-0 place-items-center text-[#9A99A2]"
      >
        <RemixIcon name="dotsThree" className="size-5" />
      </button>
    </div>
  );
}

function Composer({ sessionId }: { sessionId: string }) {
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
      haptic('commit');
      setText('');
    } catch (err) {
      setError(commentError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form data-comment-composer onSubmit={(e) => void submit(e)} className="mx-4 mt-3 flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <input
          aria-label="Add a comment"
          placeholder="Add a comment"
          value={text}
          maxLength={COMMENT_MAX}
          onChange={(e) => setText(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-full bg-white/[0.08] px-4 text-[16px] text-[#F2F2F3] outline-none placeholder:text-[#8E8D95] focus-visible:ring-2 focus-visible:ring-white/30"
        />
        <button type="submit" disabled={!body || busy} className="vekt-glass grid h-11 shrink-0 place-items-center rounded-full px-4 text-[15px] font-semibold disabled:opacity-40">
          Post
        </button>
      </div>
      {error && (
        <p role="alert" className="px-2 text-[13px]">
          {error}
        </p>
      )}
    </form>
  );
}

function SessionComments({ detail, now }: { detail: SessionDetail; now: number }) {
  const qc = useQueryClient();
  const [menu, setMenu] = useState<{ comment: SessionComment; from: Box } | null>(null);
  const [safety, setSafety] = useState<Safety | null>(null);
  const [error, setError] = useState('');
  const n = detail.comments.length;

  async function pick(comment: SessionComment, what: CommentAction) {
    setMenu(null);
    if (what === 'Delete') {
      setError('');
      try {
        await removeComment(qc, detail.id, comment.id);
      } catch {
        setError('Not deleted. Try again.');
      }
      return;
    }
    if (what === 'Report comment') setSafety({ kind: 'comment', id: comment.id, name: comment.author.name, step: 'report' });
    else setSafety({ kind: 'player', id: comment.author.userId, name: comment.author.name, step: what === 'Block' ? 'block' : 'report' });
  }

  return (
    <section data-session-comments aria-label="Comments">
      <Caption>{n === 0 ? 'Comments' : `${n} ${n === 1 ? 'comment' : 'comments'}`}</Caption>
      {n > 0 && (
        <SheetRows>
          {detail.comments.map((c) => (
            <CommentRow key={c.id} comment={c} now={now} onMore={(el) => setMenu({ comment: c, from: boxOf(el) })} />
          ))}
        </SheetRows>
      )}
      {error && (
        <p role="alert" className="px-5 pt-2 text-[13px]">
          {error}
        </p>
      )}
      {detail.private ? <Quiet>Private sessions take no comments.</Quiet> : <Composer sessionId={detail.id} />}
      {menu && (
        <GlassMenu
          from={menu.from}
          label="More for this comment"
          groups={[commentActions(menu.comment, detail.own).map((a) => ({ id: a, label: a }))]}
          kind="menu"
          align="right"
          onPick={(a) => void pick(menu.comment, a as CommentAction)}
          onClose={() => setMenu(null)}
        />
      )}
      {safety && <SafetySheet safety={safety} onClose={() => setSafety(null)} onDone={() => void qc.invalidateQueries({ queryKey: sessionDetailKey(detail.id) })} />}
    </section>
  );
}

/** The pushed session's body: stats, Respect, the climbs (each opens its climb), the comments. */
export function SessionBody({ id, onClimb }: { id: string; onClimb: (climbId: string) => void }) {
  const q = useSessionDetail(id);
  const [now] = useState(() => Date.now());
  if (q.isPending) return <Quiet busy>Loading the session</Quiet>;
  if (q.isError) return <Retry text="The session didn't load." onRetry={() => void q.refetch()} />;
  const d = q.data;
  if (!d) return <Quiet dataAttr={{ 'data-session-gone': '' }}>This session isn't there any more. It may have been made private or removed.</Quiet>;
  const name = d.own ? 'you' : d.person.name;
  return (
    <div data-glass-session={d.id}>
      <StatStrip
        items={[
          ['Sends', d.sends],
          ['Flashes', d.flashes],
          ['Hardest', d.hardest ?? '–'],
        ]}
      />
      <div className="mt-4 flex px-5">
        <RespectTile sessionId={d.id} tally={d.reactions} own={d.own} name={name} cache={sessionRespectCache(d.id)} />
      </div>
      <Climbs detail={d} onClimb={onClimb} />
      <SessionComments detail={d} now={now} />
    </div>
  );
}
