// The one session screen (map-first; owner 2026-12-15): /session/$id, a session pushed inside the feed sheet, the You
// sheet's sessions and a session opened from any profile, from GET /api/sessions/{userId}/{gym}/{day}. The header is
// the pushed-page row the other glass sheets use (Back when pushed, the day in the sheet title's type, where and when,
// More, Close). The body: who climbed it (a tap goes to their profile, /climber/$id), the mock-up climb sheet's stat
// strip (lab/halftone-map/R7.tsx), Respect or the private line, the climbs as grouped rows (each opens its climb; your
// own each have a ⋯ with Edit and Delete, as the old session page had), then the comments with a field to add one.
// More holds the private switch on your own session, and Unfollow, Report and Block on someone else's; Report and Block
// push inside the same sheet, with the app's own safety steps (safety/) as their body.
import { useQueryClient } from '@tanstack/react-query';
import { COMMENT_MAX, NOTE_MAX, gymInfo, parseSessionId, type SessionComment, type SessionDetail } from '@vekt/shared';
import { AnimatePresence } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { boxOf, GlassMenu, type Box, type GlassMenuItem } from '../../design/GlassMenu';
import { haptic } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { AvatarChip, GlassTile, SheetHeadButton, SheetRow, SheetRows } from '../../design/sheetKit';
import { useGameOn } from '../../gym/useGameOn';
import { addDays, earliestDay, gymToday, type LogWhen } from '../../log/checkIn';
import { whenLabel } from '../../log/LogWhenPicker';
import { HIDDEN_NAME } from '../../safety/useNameFor';
import { ApiError, useMe } from '../../session';
import { deleteAscent, editAscent, editBody, failureLine, refreshAfterAscentChange, whenOf, whereToAfter, type AscentChange } from '../../sessions/ascentApi';
import { addComment, commentActions, commentError, removeComment, type CommentAction } from '../../sessions/Comments';
import { duration } from '../../sessions/SessionPage';
import { climbTryNote, deleteNote } from '../../sessions/sessionCopy';
import { NOT_SCORED } from '../../sessions/SessionsSection';
import { sessionDetailKey, useSessionDetail } from '../../sessions/useSessionDetail';
import { problemHref } from '../../spray/problemNav';
import { openProblem } from '../../spray/socialCopy';
import { longDay, shortDay, timeOfDay } from '../../you/profileSheet';
import { SignInPrompt } from '../../you/sheetParts';
import { setSessionPrivate, unfollow } from '../api';
import { GYM_TZ, age, opensPage } from '../cards/parts';
import { privateNote } from '../cards/SessionCard';
import { PARKED } from '../../parked';
import { sessionRespectCache } from '../Respect';
import { RespectTile } from './FeedPosts';
import { ACCENT, Caption, ClimbRow, colourName, HeadMore, PushedHead, Quiet, Retry, SmallTile, StatStrip } from './parts';
import type { Safety } from './SafetyPage';

type Climb = SessionDetail['climbs'][number];

/** Where a send change leaves the session: its last climb deleted ('back'), or its only one moved to another day. */
export type SessionLeave = 'back' | { to: string };

/** "Silver Street · 6:12 PM · 1h 42m": where, when it started, and the time at the gym when a check-in measured it. */
export function sessionWhen(d: Pick<SessionDetail, 'gym' | 'startAt' | 'minutes'>): string {
  // Each part holds together (no-break spaces), so a line too long for the header wraps at a dot, never inside "1h 35m".
  const parts = [gymInfo(d.gym).name, timeOfDay(d.startAt, GYM_TZ), d.minutes != null ? duration(d.minutes) : null];
  return parts
    .filter((p) => p !== null)
    .map((p) => p.replace(/\s/g, '\u00a0'))
    .join(' · ');
}

/**
 * The session's header. The day from the id at once ("Thursday, Dec 10"; "Thu, Dec 10" beside Back, where the row is
 * shorter), where and when once the session is in; More; Close. Back only when the session was pushed.
 */
export function SessionHead({ id, onBack, backLabel, onClose, onSafety }: { id: string; onBack?: () => void; backLabel?: string; onClose: () => void; onSafety: (s: Safety) => void }) {
  const qc = useQueryClient();
  const detail = useSessionDetail(id).data ?? null;
  const [error, setError] = useState(false);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['feed'] });
    void qc.invalidateQueries({ queryKey: sessionDetailKey(id) });
  };
  const parsed = parseSessionId(id);
  const day = detail?.day ?? parsed?.day;
  const gym = detail?.gym ?? parsed?.gym;
  const title = day ? (onBack ? shortDay(day) : longDay(day)) : 'Session';
  const sub = detail ? sessionWhen(detail) : gym ? gymInfo(gym).name : 'Loading the session';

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
    if (!detail) return;
    if (what === 'report' || what === 'block') return onSafety({ kind: 'player', id: detail.person.userId, name: detail.person.name, step: what });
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
    <PushedHead
      title={title}
      sub={error ? 'Not saved. Try again.' : sub}
      backLabel={backLabel}
      onBack={onBack}
      onClose={onClose}
      more={<HeadMore label="More for this session" items={items} onPick={(what) => void pick(what)} dataAttr={{ 'data-session-menu': '' }} />}
    />
  );
}

/** Who climbed it, to their profile (/climber/$id). */
function PersonRow({ d, onPerson }: { d: SessionDetail; onPerson: (userId: string) => void }) {
  return (
    <SheetRows>
      <SheetRow
        data="person"
        title={d.person.name}
        sub={d.person.grade ? `Climbs ${d.person.grade}` : undefined}
        leading={<AvatarChip name={d.person.name} size="md" />}
        onTap={() => onPerson(d.person.userId)}
        attrs={{ 'aria-label': `Open ${d.person.name}'s profile` }}
      />
    </SheetRows>
  );
}

/**
 * One send: the grade chip, its colour (a spray problem's name), the wall and your note, how it went at the end. A set
 * climb opens its climb; a spray problem opens its problem page while the problem is still up (as the old page did).
 */
function ClimbLine({ c, onClimb, onProblem }: { c: Climb; onClimb: (climbId: string) => void; onProblem?: (href: string) => void }) {
  const colour = c.holdHex ?? c.hold;
  // A game-off send is a plain send: the game is off at that gym, so nothing was missed. A spray send is never scored.
  const missed = !c.scored && c.reason !== 'game_off' && !c.spray;
  const value = missed ? 'Not scored' : climbTryNote(c) || undefined;
  const where = missed && c.reason ? `${c.wall} · ${NOT_SCORED[c.reason]}` : c.wall;
  const sub = c.note ? (
    <>
      {where}
      <span data-session-note className="block break-words whitespace-pre-line">
        {c.note}
      </span>
    </>
  ) : (
    where
  );
  const attrs = { 'data-session-climb': c.ascentId, 'data-scored': String(!missed) };
  if (c.spray) {
    const name = c.problemName ?? 'Spray wall problem';
    const href = problemHref(c.spray.problemId, null);
    const open = c.spray.problemAvailable && onProblem ? () => onProblem(href) : undefined;
    return <ClimbRow grade={c.grade} colour={colour} title={name} sub={sub} value={value} label={openProblem(c.problemName ? `${c.grade} ${c.problemName}` : c.grade, c.wall)} onTap={open} dataAttr={attrs} />;
  }
  const title = colourName(colour) ?? c.hold;
  return <ClimbRow grade={c.grade} colour={colour} title={title} sub={sub} value={value} label={`Open the ${c.grade} ${title.toLowerCase()} on ${c.wall}`} onTap={() => onClimb(c.climbId)} dataAttr={attrs} />;
}

/** The day of a send: Today, Yesterday, or another day through a native date input under a glass pill. */
function DayPicker({ value, onChange, min, max }: { value: LogWhen; onChange: (when: LogWhen) => void; min: string; max: string }) {
  const yesterday = addDays(max, -1);
  const picked = value !== 'today' && value !== yesterday;
  const day = (on: boolean, name: string, text: string, pick: () => void) => (
    <SmallTile name={name} icon={on ? 'check' : 'calendar'} colour={on ? ACCENT : undefined} label={on ? `${text}, the day of this send` : `Move this send to ${text.toLowerCase()}`} onTap={pick}>
      {text}
    </SmallTile>
  );
  return (
    <div role="group" aria-label="The day of this send" className="flex flex-wrap items-center gap-2">
      {day(value === 'today', 'send-day-today', 'Today', () => onChange('today'))}
      {day(value === yesterday, 'send-day-yesterday', 'Yesterday', () => onChange(yesterday))}
      {/* The pill shows the day in words (a native date input has no placeholder on Android and clips its value); the
          input sits over it, transparent, so the whole pill taps. */}
      <span className="relative inline-flex shrink-0">
        <span aria-hidden="true" className="vekt-glass type-label flex h-10 items-center gap-1.5 rounded-full px-3 tabular-nums" style={picked ? { color: ACCENT } : undefined}>
          <RemixIcon name={picked ? 'check' : 'calendar'} className="size-[17px]" />
          {picked ? whenLabel(value) : 'Another day'}
        </span>
        <input
          type="date"
          data-send-day-pick
          aria-label="Pick another day"
          min={min}
          max={max}
          value={picked ? value : ''}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '' || v === max) onChange('today');
            else if (v >= min && v < max) onChange(v);
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </span>
    </div>
  );
}

/** Edit a send: its day (when it can still move) and your note. Save sends only what changed. */
function EditPanel({ c, sessionDay, busy, error, onSave, onCancel }: { c: Climb; sessionDay: string; busy: boolean; error: string | null; onSave: (body: { day?: string; note?: string }) => void; onCancel: () => void }) {
  const today = gymToday(GYM_TZ);
  const savedNote = c.note ?? '';
  const canMoveDay = c.canMoveDay === true;
  const [when, setWhen] = useState<LogWhen>(whenOf(sessionDay, today));
  const [note, setNote] = useState(savedNote);
  const body = editBody({ sessionDay, today, savedNote, canMoveDay, when, note: note.trim() });
  const ready = Object.keys(body).length > 0 && !busy;
  const save = (e?: FormEvent) => {
    e?.preventDefault();
    if (ready) onSave(body);
  };
  return (
    <form data-ascent-edit onSubmit={save} className="flex flex-col gap-3 px-4 py-3.5">
      <p className="text-[16px] font-semibold">Edit send</p>
      {canMoveDay ? <DayPicker value={when} onChange={setWhen} min={earliestDay(null, GYM_TZ)} max={today} /> : <p className="text-[13px] text-fg-muted">The day can't be changed on this send.</p>}
      <label className="flex flex-col">
        <span className="sr-only">Note</span>
        <textarea
          value={note}
          maxLength={NOTE_MAX}
          rows={3}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Beta, how it felt, what to try next"
          className="min-h-[88px] w-full resize-none rounded-[14px] bg-white/[0.08] px-4 py-3 text-[16px] text-fg outline-none placeholder:text-[#8E8D95] focus-visible:ring-2 focus-visible:ring-white/30"
        />
      </label>
      <div className="flex items-center gap-2">
        <span data-note-count className="mr-auto text-[13px] text-fg-muted tabular-nums">
          {note.length}/{NOTE_MAX}
        </span>
        <GlassTile name="send-edit-save" label="Save the send" onTap={() => save()} className={`type-label flex h-10 items-center rounded-full px-4 ${ready ? '' : 'opacity-40'}`}>
          Save
        </GlassTile>
        <SmallTile name="send-edit-cancel" icon="close" onTap={onCancel}>
          Cancel
        </SmallTile>
      </div>
      {error && (
        <p role="alert" data-ascent-error className="text-[13px]">
          {error}
        </p>
      )}
    </form>
  );
}

/** Delete a send: what it takes away, a red Delete and Cancel (the glass list's delete, lists/glass/ListView.tsx). */
function DeletePanel({ c, busy, error, onDelete, onCancel }: { c: Climb; busy: boolean; error: string | null; onDelete: () => void; onCancel: () => void }) {
  const gameOn = useGameOn();
  const game = deleteNote(gameOn, c.scored);
  return (
    <div data-ascent-confirm role="group" aria-label="Delete this send" className="flex flex-col gap-3 px-4 py-3.5">
      <div>
        <p className="text-[16px] font-semibold">Delete this send? This can't be undone.</p>
        <p className="mt-1 text-[13px] leading-[1.4] text-fg-muted">
          It comes off your sessions and pyramid.{game ? ` ${game}` : ''}
        </p>
      </div>
      {error && (
        <p role="alert" data-ascent-error className="text-[13px]">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2">
        <GlassTile name="send-delete" label="Delete the send" onTap={() => !busy && onDelete()} className={`type-label flex h-10 items-center rounded-full px-4 ${busy ? 'opacity-40' : ''}`} style={{ color: 'var(--ink-vermilion-text)' }}>
          Delete
        </GlassTile>
        <SmallTile name="send-delete-cancel" icon="close" onTap={onCancel}>
          Cancel
        </SmallTile>
      </div>
    </div>
  );
}

/** One of your own sends: the row, its ⋯ (Edit, Delete), and the edit or delete panel under it. Online only. */
function OwnClimb({ c, sessionDay, onClimb, onChanged, onGone }: { c: Climb; sessionDay: string; onClimb: (climbId: string) => void; onChanged: (change: AscentChange) => void; onGone: () => void }) {
  const [menu, setMenu] = useState<{ from: Box; el: HTMLElement } | null>(null);
  const [mode, setMode] = useState<'closed' | 'edit' | 'confirm'>('closed');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setMode('closed');
    setError(null);
  };
  const closeMenu = () => {
    menu?.el.focus({ preventScroll: true });
    setMenu(null);
  };
  async function run(work: () => Promise<AscentChange>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const change = await work();
      haptic('commit');
      setMode('closed');
      onChanged(change);
    } catch (e) {
      // The server says the send is gone: the session reloads to match.
      if (e instanceof ApiError && e.status === 404) onGone();
      setError(failureLine(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="flex items-center pr-3">
        <div className="min-w-0 flex-1">
          <ClimbLine c={c} onClimb={onClimb} />
        </div>
        <span data-ascent-menu={c.ascentId} className="shrink-0">
          <SheetHeadButton name="send-more" icon="dotsThree" label="More for this send" onTap={(el) => setMenu({ from: boxOf(el), el })} forced={menu ? 'down' : undefined} />
        </span>
      </div>
      <AnimatePresence>
        {menu && (
          // The menu is portalled, but its pointer events still bubble here through React: they stop before the sheet's drag.
          <span key="send-menu" className="contents" onPointerDown={(e) => e.stopPropagation()}>
            <GlassMenu
              from={menu.from}
              label="More for this send"
              groups={[
                [
                  { id: 'edit', label: 'Edit', icon: 'edit' },
                  { id: 'delete', label: 'Delete', icon: 'deleteBin' },
                ],
              ]}
              kind="menu"
              align="right"
              onPick={(id) => {
                closeMenu();
                setError(null);
                setMode(id === 'edit' ? 'edit' : 'confirm');
              }}
              onClose={closeMenu}
              dataAttr={{ 'data-ascent-actions': '' }}
            />
          </span>
        )}
      </AnimatePresence>
      {mode === 'confirm' && (
        <DeletePanel
          c={c}
          busy={busy}
          error={error}
          onCancel={close}
          onDelete={() =>
            void run(async () => {
              await deleteAscent(c.ascentId);
              return { kind: 'deleted' };
            })
          }
        />
      )}
      {mode === 'edit' && <EditPanel c={c} sessionDay={sessionDay} busy={busy} error={error} onCancel={close} onSave={(body) => void run(async () => ({ kind: 'edited', sessionId: (await editAscent(c.ascentId, body)).sessionId }))} />}
    </>
  );
}

function Climbs({ detail, onClimb, onProblem, onLeave }: { detail: SessionDetail; onClimb: (climbId: string) => void; onProblem?: (href: string) => void; onLeave?: (where: SessionLeave) => void }) {
  const qc = useQueryClient();
  const n = detail.climbs.length;
  // A day with only tries has no climbs to list.
  if (n === 0) return <Quiet>No climbs sent this day.</Quiet>;
  // A delete or a day move changes more than this session. The last climb deleted, or the only one moved, leaves it.
  const changed = (change: AscentChange) => {
    const where = whereToAfter(change, detail.id, n);
    void refreshAfterAscentChange(qc);
    if (where !== 'stay') onLeave?.(where);
  };
  return (
    <>
      <Caption>
        {n} {n === 1 ? 'climb' : 'climbs'}
      </Caption>
      <SheetRows>
        {detail.climbs.map((c) =>
          detail.own && !c.spray ? (
            <OwnClimb key={c.ascentId} c={c} sessionDay={detail.day} onClimb={onClimb} onChanged={changed} onGone={() => void refreshAfterAscentChange(qc)} />
          ) : (
            <ClimbLine key={c.ascentId} c={c} onClimb={onClimb} onProblem={onProblem} />
          ),
        )}
      </SheetRows>
    </>
  );
}

function CommentRow({ comment, now, onMore, open }: { comment: SessionComment; now: number; onMore: (el: HTMLElement) => void; open: boolean }) {
  return (
    <div data-session-comment={comment.id} className="flex gap-3 py-3 pr-3 pl-4">
      <AvatarChip name={comment.author.name} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-1.5">
          <span className="truncate text-[15px] font-semibold">{comment.own ? 'You' : comment.author.name}</span>
          <span className="shrink-0 text-[13px] text-fg-muted">{age(comment.at, now)}</span>
        </p>
        <p className="mt-0.5 text-[15px] leading-[1.4] break-words whitespace-pre-line">{comment.body}</p>
      </div>
      {/* The kit's round glass button, as the header's More. */}
      <span data-comment-menu={comment.id} className="shrink-0">
        <SheetHeadButton name="comment-more" icon="dotsThree" label={comment.own ? 'More for your comment' : `More for ${comment.author.name}'s comment`} onTap={onMore} forced={open ? 'down' : undefined} />
      </span>
    </div>
  );
}

function Composer({ sessionId }: { sessionId: string }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const body = text.trim();
  async function submit(e?: FormEvent) {
    e?.preventDefault();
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
          className="h-11 min-w-0 flex-1 rounded-full bg-white/[0.08] px-4 text-[16px] text-fg outline-none placeholder:text-[#8E8D95] focus-visible:ring-2 focus-visible:ring-white/30"
        />
        {/* The glass climb sheet's Post; Enter in the field posts too (the form's one field). */}
        <GlassTile name="post" label="Post comment" onTap={() => void submit()} className={`type-label h-11 shrink-0 rounded-full px-4 ${!body || busy ? 'opacity-40' : ''}`}>
          Post
        </GlassTile>
      </div>
      {error && (
        <p role="alert" className="px-2 text-[13px]">
          {error}
        </p>
      )}
    </form>
  );
}

function SessionComments({ detail, now, onSafety }: { detail: SessionDetail; now: number; onSafety: (s: Safety) => void }) {
  const qc = useQueryClient();
  const [menu, setMenu] = useState<{ comment: SessionComment; from: Box; el: HTMLElement } | null>(null);
  const [error, setError] = useState('');
  const n = detail.comments.length;
  const closeMenu = () => {
    menu?.el.focus({ preventScroll: true });
    setMenu(null);
  };

  async function pick(comment: SessionComment, what: CommentAction) {
    closeMenu();
    if (what === 'Delete') {
      setError('');
      try {
        await removeComment(qc, detail.id, comment.id);
      } catch {
        setError('Not deleted. Try again.');
      }
      return;
    }
    if (what === 'Report comment') onSafety({ kind: 'comment', id: comment.id, name: comment.author.name, step: 'report' });
    else onSafety({ kind: 'player', id: comment.author.userId, name: comment.author.name, step: what === 'Block' ? 'block' : 'report' });
  }

  return (
    <section data-session-comments aria-label="Comments">
      <Caption>{n === 0 ? 'Comments' : `${n} ${n === 1 ? 'comment' : 'comments'}`}</Caption>
      {n > 0 && (
        <SheetRows>
          {detail.comments.map((c) => (
            <CommentRow key={c.id} comment={c} now={now} open={menu?.comment.id === c.id} onMore={(el) => setMenu({ comment: c, from: boxOf(el), el })} />
          ))}
        </SheetRows>
      )}
      {error && (
        <p role="alert" className="px-5 pt-2 text-[13px]">
          {error}
        </p>
      )}
      {detail.private ? <Quiet>Private sessions take no comments.</Quiet> : <Composer sessionId={detail.id} />}
      <AnimatePresence>
        {menu && (
          <span key="comment-menu" className="contents" onPointerDown={(e) => e.stopPropagation()}>
            <GlassMenu
              from={menu.from}
              label="More for this comment"
              groups={[commentActions(menu.comment, detail.own).map((a) => ({ id: a, label: a }))]}
              kind="menu"
              align="right"
              onPick={(a) => void pick(menu.comment, a as CommentAction)}
              onClose={closeMenu}
            />
          </span>
        )}
      </AnimatePresence>
    </section>
  );
}

/**
 * The session's body. Signed out it asks to sign in; signed in without a finished profile it says to finish it. Then
 * who climbed it (`onPerson`, only on someone else's session), the stats, Respect or the private line, the climbs (each
 * opens its climb, or its spray problem through `onProblem`) and the comments. `onLeave` takes the sheet away from a session a send change emptied or moved.
 */
export function SessionBody({
  id,
  onClimb,
  onSafety,
  onPerson,
  onProblem,
  onLeave,
}: {
  id: string;
  onClimb: (climbId: string) => void;
  onSafety: (s: Safety) => void;
  onPerson?: (userId: string) => void;
  onProblem?: (href: string) => void;
  onLeave?: (where: SessionLeave) => void;
}) {
  const me = useMe();
  const q = useSessionDetail(id);
  const gameOn = useGameOn();
  const [now] = useState(() => Date.now());
  const user = me.data ?? undefined;
  if (me.isPending) return <Quiet busy>Loading the session</Quiet>;
  // A server error is not a sign-out.
  if (me.isError) return <Retry text="The session didn't load." onRetry={() => void me.refetch()} />;
  if (!user) return <SignInPrompt text="Sign in to see this session." cta="Sign in" />;
  if (user.profileComplete !== true) return <SignInPrompt text="Finish your profile to see this session." cta="Finish profile" />;
  if (q.isPending) return <Quiet busy>Loading the session</Quiet>;
  if (q.isError) return <Retry text="The session didn't load." onRetry={() => void q.refetch()} />;
  const d = q.data;
  if (!d) return <Quiet dataAttr={{ 'data-session-gone': '' }}>This session isn't there any more. It may have been made private or removed.</Quiet>;
  const name = d.own ? 'you' : d.person.name;
  return (
    <div data-glass-session={d.id} data-private={d.private || undefined}>
      {onPerson && opensPage(d.person, d.own) && <PersonRow d={d} onPerson={onPerson} />}
      <StatStrip
        items={[
          ['Sends', d.sends],
          ['Flashes', d.flashes],
          ['Hardest', d.hardest ?? '–'],
        ]}
      />
      {d.private ? (
        <p data-session-private className="px-5 pt-4 text-[15px] leading-[1.4] text-fg-muted">
          Private. {privateNote(gameOn)}
        </p>
      ) : PARKED.feed ? null : (
        <div className="mt-4 flex px-5">
          <RespectTile sessionId={d.id} tally={d.reactions} own={d.own} name={name} cache={sessionRespectCache(d.id)} />
        </div>
      )}
      <Climbs detail={d} onClimb={onClimb} onProblem={onProblem} onLeave={onLeave} />
      <SessionComments detail={d} now={now} onSafety={onSafety} />
    </div>
  );
}
