// The pages a climb sheet pushes over itself (back button in the header): your attempts, the comments and what can be
// done to one, the other climbs on the wall, beta video, add to a list and report a problem. Glass kit rows and tiles
// throughout; the report, block and list steps keep the safety and lists screens' own calls, reasons and wording.
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { COMMENT_MAX, REPORT_NOTE_MAX, type ClimbComment, type ClimbReportReason, type GymClimb, type GymSlug, type ReportReason, type ReportTarget } from '@vekt/shared';
import { BetaStrip } from '../beta/BetaStrip';
import { commentErrorFor, counterText, editedComposer, loadErrorLine, menuActions, type CommentAction } from '../climb/comments';
import { useClimbComments } from '../climb/useClimbComments';
import { CREW_KEY } from '../crew/useCrew';
import { boxOf, GlassMenu, type Box } from '../design/GlassMenu';
import { haptic } from '../design/haptics';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { GlassTile, SheetRow, SheetRows } from '../design/sheetKit';
import { Avatar, age, GYM_TZ } from '../feed/cards/parts';
import { INBOX_KEY } from '../inbox/useInbox';
import { errorLine } from '../lists/copy';
import { useListActions, useMyLists } from '../lists/useLists';
import { holdLook } from '../map/holdLook';
import { useTry } from '../projects/useClimbState';
import { BLOCKS_KEY, blockPlayer, MY_REPORTS_KEY, postReport } from '../safety/api';
import { reasonsFor, thanksLine } from '../safety/ReportSheet';
import { ApiError } from '../session';
import { LEAGUE_KEY } from '../stack/useLeague';
import { colourName, gradeText } from './climbFacts';

export type CommentStep = 'delete' | 'reportComment' | 'reportClimber' | 'block';

const QUIET = 'text-[15px] text-[#9A99A2]';
/** SheetRows' look for the comments, a <ul> (SheetRows is a <div>). */
const GROUP = 'mx-4 mt-5 overflow-hidden rounded-[14px] bg-white/[0.06] [&>*+*]:border-t [&>*+*]:border-white/[0.08]';

/** A row that only says something: no tap. */
function FactRow({ title, value, data }: { title: string; value: ReactNode; data?: string }) {
  return (
    <div data-row={data} className="flex h-[50px] items-center gap-3 px-4">
      <span className="flex-1 text-[16px]">{title}</span>
      <span className="text-[15px] text-[#9A99A2] tabular-nums">{value}</span>
    </div>
  );
}

const dayText = (at: number) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: GYM_TZ });

// ----- your attempts -----

export function AttemptsPage({ climbId, gym, canLog, isSent, flashed, tries, sentAt }: { climbId: string; gym: GymSlug; canLog: boolean; isSent: boolean; flashed: boolean; tries: number; sentAt: number | null }) {
  const addTry = useTry(gym);
  const step = (delta: 1 | -1) => {
    haptic('tick');
    addTry.mutate({ climbId, delta });
  };
  const open = canLog && !isSent;
  return (
    <div data-attempts>
      <SheetRows>
        <div data-row="tries" className="flex h-[56px] items-center gap-3 px-4">
          <span className="flex-1 text-[16px]">Tries</span>
          {open && (
            <GlassTile name="try-less" label="One try fewer" onTap={() => tries > 0 && step(-1)} className={`grid size-[36px] place-items-center rounded-full ${tries === 0 ? 'opacity-40' : ''}`}>
              <RemixIcon name="subtract" className="size-[18px] text-[#D9D8DE]" />
            </GlassTile>
          )}
          <span data-tries={tries} className="min-w-[3ch] text-center text-[17px] font-semibold tabular-nums">
            {tries}
          </span>
          {open && (
            <GlassTile name="try-more" label="Add a try" onTap={() => step(1)} className="grid size-[36px] place-items-center rounded-full">
              <RemixIcon name="add" className="size-[18px] text-[#D9D8DE]" />
            </GlassTile>
          )}
        </div>
        <FactRow title={flashed ? 'Flashed' : 'Sent'} value={isSent ? (sentAt ? dayText(sentAt) : 'Yes') : 'Not yet'} data="send" />
      </SheetRows>
      <p className={`px-5 pt-3 text-[13px] text-[#9A99A2]`}>{isSent ? 'A try only counts before the send.' : 'Add a try each time you get on it.'}</p>
    </div>
  );
}

// ----- comments -----

type Thread = ReturnType<typeof useClimbComments>;

const ACTION_STEP: Record<CommentAction, CommentStep> = { Delete: 'delete', 'Report comment': 'reportComment', Block: 'block', 'Report climber': 'reportClimber' };
const ACTION_ICON: Record<CommentAction, RemixName> = { Delete: 'deleteBin', 'Report comment': 'flag', Block: 'forbid', 'Report climber': 'errorWarning' };

function Composer({ thread }: { thread: Thread }) {
  const [{ text, error }, setComposer] = useState({ text: '', error: '' });
  const [busy, setBusy] = useState(false);
  const body = text.trim();
  const counter = counterText(text.length);
  const id = useId();

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!body || busy) return;
    setBusy(true);
    setComposer((c) => ({ ...c, error: '' }));
    try {
      if (await thread.post(body)) {
        setComposer({ text: '', error: '' });
        haptic('commit');
      }
    } catch (err) {
      setComposer((c) => ({ ...c, error: commentErrorFor(err) })); // the text stays in the box
    } finally {
      setBusy(false);
    }
  }

  return (
    <form data-climb-comment-composer onSubmit={(e) => void submit(e)} className="mx-4 mt-2 flex flex-col gap-2">
      <label htmlFor={id} className="sr-only">
        Add a comment
      </label>
      <textarea
        id={id}
        rows={2}
        value={text}
        maxLength={COMMENT_MAX}
        placeholder="Add a comment"
        onChange={(e) => setComposer((c) => editedComposer(c, e.target.value))}
        className="w-full resize-none rounded-[14px] bg-white/[0.06] px-4 py-3 text-[16px] leading-[1.4] text-fg placeholder:text-[#8E8D95] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
      />
      {error && (
        <p role="alert" className="text-[13px]">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        {counter && <span className="text-[13px] text-[#9A99A2] tabular-nums">{counter}</span>}
        <GlassTile name="post" label="Post comment" onTap={() => void submit()} className={`type-label h-9 rounded-full px-4 ${!body || busy ? 'opacity-40' : ''}`}>
          Post
        </GlassTile>
      </div>
    </form>
  );
}

function CommentRow({ comment, now, onMore }: { comment: ClimbComment; now: number; onMore: (from: Box) => void }) {
  return (
    <li data-climb-comment={comment.id} className="flex gap-3 py-3 pr-1.5 pl-4">
      <Avatar name={comment.author.name} you={comment.own} size={32} />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-1.5">
          <span className="truncate text-[15px] font-semibold">{comment.own ? 'You' : comment.author.name}</span>
          <span className="shrink-0 text-[13px] text-[#9A99A2]">{age(comment.at, now)}</span>
        </p>
        <p className="mt-0.5 text-[15px] leading-[1.4] break-words whitespace-pre-line">{comment.body}</p>
      </div>
      <button
        type="button"
        aria-label={comment.own ? 'More for your comment' : `More for ${comment.author.name}'s comment`}
        aria-haspopup="menu"
        data-comment-menu={comment.id}
        onClick={(e) => onMore(boxOf(e.currentTarget))}
        className="-mt-2 grid size-11 shrink-0 cursor-pointer place-items-center text-[#9A99A2]"
      >
        <RemixIcon className="size-5" name="dotsThree" />
      </button>
    </li>
  );
}

export function CommentsPage({ climbId, live, onStep }: { climbId: string; live: boolean; onStep: (comment: ClimbComment, step: CommentStep) => void }) {
  const thread = useClimbComments(climbId);
  const [menu, setMenu] = useState<{ comment: ClimbComment; from: Box } | null>(null);
  const now = Date.now();
  let list: ReactNode;
  if (thread.status === 'error') {
    const line = loadErrorLine(thread.error);
    list = (
      <SheetRows>
        <SheetRow title={line.text} value={line.retry ? 'Try again' : undefined} onTap={line.retry ? thread.retry : undefined} chevron={false} data="comments-retry" />
      </SheetRows>
    );
  } else if (thread.status === 'pending') {
    list = (
      <p className={`${QUIET} px-5 pt-4`} aria-busy="true">
        Loading
      </p>
    );
  } else if (thread.rows.length === 0) {
    list = <p className={`${QUIET} px-5 pt-4`}>No comments yet.</p>;
  } else {
    list = (
      <ul className={GROUP}>
        {thread.rows.map((c) => (
          <CommentRow key={c.id} comment={c} now={now} onMore={(from) => setMenu({ comment: c, from })} />
        ))}
      </ul>
    );
  }
  return (
    <div data-climb-comments>
      {live ? (
        <Composer thread={thread} />
      ) : (
        <p data-climb-comments-closed className={`${QUIET} px-5 pt-1`}>
          This climb is no longer on the wall. Comments are closed.
        </p>
      )}
      {list}
      {thread.hasNext && (
        <SheetRows>
          <SheetRow title={thread.fetchingNext ? 'Loading' : 'Load more'} onTap={thread.loadMore} chevron={false} data="comments-more" />
        </SheetRows>
      )}
      <AnimatePresence>
        {menu && (
          <GlassMenu
            from={menu.from}
            label={menu.comment.own ? 'Your comment' : `${menu.comment.author.name}'s comment`}
            groups={[menuActions(menu.comment).map((a) => ({ id: a, label: a, icon: ACTION_ICON[a] }))]}
            align="right"
            onPick={(a) => {
              const { comment } = menu;
              setMenu(null);
              onStep(comment, ACTION_STEP[a as CommentAction]);
            }}
            onClose={() => setMenu(null)}
            dataAttr={{ 'data-comment-actions': menu.comment.id }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export function CommentStepPage({ climbId, comment, step, onDone, onStep }: { climbId: string; comment: ClimbComment; step: CommentStep; onDone: () => void; onStep: (step: CommentStep) => void }) {
  const thread = useClimbComments(climbId);
  if (step === 'delete') return <DeleteStep comment={comment} thread={thread} onDone={onDone} />;
  if (step === 'reportComment') return <ReportForm target={{ type: 'climb_comment', id: comment.id }} onDone={onDone} onSent={thread.refresh} />;
  if (step === 'reportClimber') return <ReportForm target={{ type: 'player', id: comment.author.userId }} onDone={onDone} onSent={thread.refresh} onBlock={() => onStep('block')} />;
  return (
    <BlockForm
      userId={comment.author.userId}
      onBlocked={() => {
        thread.refresh();
        onDone();
      }}
      onCancel={onDone}
    />
  );
}

// ----- report and block (the safety screens' calls, reasons and wording, in the kit) -----

/** The delete step's 50 px glass button (Send, Done, Block, Cancel). */
const PAIR = 'h-[50px] rounded-full text-[16px] font-semibold';
/** Block and Delete. Inline: the kit's glass sets its own text colour over utility classes (glass.css is unlayered). */
const RED = { color: 'var(--red)' };
/** A text field on the sheet, as the comment box. */
const FIELD = 'w-full rounded-[14px] bg-white/[0.06] px-4 text-[16px] text-fg placeholder:text-[#8E8D95] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30';

/** Why: the reasons as a pick list, a note (a climb's, or "Something else"), Send; then the thanks line, with Block after a climber's report. */
function ReportForm({ target, onDone, onSent, onBlock }: { target: { type: ReportTarget; id: string }; onDone: () => void; onSent?: () => void; onBlock?: () => void }) {
  const qc = useQueryClient();
  const reasons = reasonsFor(target.type);
  const isClimb = target.type === 'climb';
  const [reason, setReason] = useState<ReportReason | ClimbReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const noted = isClimb || reason === 'other';

  async function send() {
    if (!reason || busy) return;
    setBusy(true);
    setError('');
    try {
      const text = note.trim();
      const withNote = text && noted ? { note: text } : {};
      await postReport(
        target.type === 'climb'
          ? { targetType: 'climb', targetId: target.id, reason: reason as ClimbReportReason, ...withNote }
          : { targetType: target.type as Exclude<ReportTarget, 'climb' | 'missing_climb'>, targetId: target.id, reason: reason as ReportReason, ...withNote },
      );
      haptic('commit');
      setSent(true);
      void qc.invalidateQueries({ queryKey: MY_REPORTS_KEY });
      onSent?.();
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'rate_limited' ? 'Too many reports today. Try again tomorrow.' : 'Couldn’t send. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <div data-report-sent className="px-5 pt-1">
        <p role="status" className="text-[17px] leading-[1.4]">
          {thanksLine(target.type)}
        </p>
        <div className={`mt-4 grid gap-2 ${onBlock ? 'grid-cols-2' : ''}`}>
          {onBlock && (
            <GlassTile name="report-block" label="Block" onTap={onBlock} className={PAIR} style={RED}>
              Block
            </GlassTile>
          )}
          <GlassTile name="report-done" label="Done" onTap={onDone} className={PAIR}>
            Done
          </GlassTile>
        </div>
      </div>
    );

  return (
    <div data-report-form={target.type}>
      <div role="group" aria-label="Why are you reporting this?">
        <SheetRows>
          {reasons.map((r) => (
            <SheetRow key={r.value} title={r.label} checked={reason === r.value} onTap={() => setReason(r.value)} data={`reason-${r.value}`} />
          ))}
        </SheetRows>
      </div>
      {noted && (
        <div className="mx-4 mt-3">
          <textarea aria-label="Note" value={note} maxLength={REPORT_NOTE_MAX} rows={3} onChange={(e) => setNote(e.target.value)} placeholder={isClimb ? 'Which hold? (optional)' : 'What happened? (optional)'} className={`${FIELD} resize-none py-3 leading-[1.4]`} />
          <p className="type-caption pr-1 text-right text-[#9A99A2] tabular-nums">
            {note.length}/{REPORT_NOTE_MAX}
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="px-5 pt-2 text-[15px]">
          {error}
        </p>
      )}
      <div className="mx-4 mt-4 grid">
        <GlassTile name="report-send" label="Send report" onTap={() => void send()} className={`${PAIR} ${!reason || busy ? 'opacity-40' : ''}`}>
          Send
        </GlassTile>
      </div>
    </div>
  );
}

/** Block a climber: what it does, then Block or Cancel. The same call and refreshes as the safety screens' block step. */
function BlockForm({ userId, onBlocked, onCancel }: { userId: string; onBlocked: () => void; onCancel: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function block() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await blockPlayer(userId);
      await Promise.all([CREW_KEY, INBOX_KEY, LEAGUE_KEY, BLOCKS_KEY].map((queryKey) => qc.invalidateQueries({ queryKey })));
      haptic('commit');
      onBlocked();
    } catch {
      setError('Couldn’t block. Try again.');
      setBusy(false);
    }
  }
  return (
    <div data-block-step className="px-5 pt-1">
      <p className="text-[17px] leading-[1.4]">They won't be able to see your posts or reach you. They won't be told.</p>
      {error && (
        <p role="alert" className="mt-2 text-[15px]">
          {error}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <GlassTile name="block" label="Block" onTap={() => void block()} className={`${PAIR} ${busy ? 'opacity-40' : ''}`} style={RED}>
          Block
        </GlassTile>
        <GlassTile name="block-cancel" label="Cancel" onTap={onCancel} className={PAIR}>
          Cancel
        </GlassTile>
      </div>
    </div>
  );
}

function DeleteStep({ comment, thread, onDone }: { comment: ClimbComment; thread: Thread; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await thread.remove(comment.id);
      haptic('commit');
      onDone();
    } catch {
      setError('Couldn’t delete. Try again.');
      setBusy(false);
    }
  }
  return (
    <div data-comment-confirm className="px-5 pt-1">
      <p className={QUIET}>This can’t be undone.</p>
      <p className="mt-3 rounded-[14px] bg-white/[0.06] px-4 py-3 text-[15px] leading-[1.4] break-words whitespace-pre-line">{comment.body}</p>
      {error && (
        <p role="alert" className="mt-2 text-[15px]">
          {error}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <GlassTile name="delete" label="Delete comment" onTap={() => void remove()} className={`${PAIR} ${busy ? 'opacity-40' : ''}`} style={RED}>
          Delete
        </GlassTile>
        <GlassTile name="keep" label="Keep comment" onTap={onDone} className="h-[50px] rounded-full text-[16px] font-semibold">
          Keep
        </GlassTile>
      </div>
    </div>
  );
}

// ----- other climbs on the wall -----

/** The light under the finger on a row, as SheetRow's (design/sheetKit.tsx). */
const rowLight = {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--px', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--py', `${e.clientY - r.top}px`);
    e.currentTarget.dataset.pressed = '1';
  },
  onPointerUp: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
  onPointerCancel: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
};

/** A climb as a row: its grade chip in the hold's colour, the colour's name, Sent or Flashed when it is. */
export function ClimbRow({ climb, status, onTap, data }: { climb: Pick<GymClimb, 'id' | 'grade' | 'gradeNumeric' | 'holdColor'>; status?: string; onTap: () => void; data?: string }) {
  const look = holdLook(climb.holdColor, true);
  return (
    <button type="button" data-row={data} data-climb-row={climb.id} onClick={onTap} {...rowLight} className="vekt-glass-row flex h-[50px] w-full cursor-pointer items-center gap-3 px-4 text-left active:bg-white/[0.05]">
      <span className="inline-grid h-[24px] min-w-[36px] place-items-center rounded-[8px] px-1.5 text-[13px] font-semibold tabular-nums" style={{ background: look.background, color: look.color }}>
        {gradeText(climb.grade, climb.gradeNumeric)}
      </span>
      <span className="flex-1 text-[16px]">{colourName(climb.holdColor)}</span>
      {status && <span className="text-[15px] text-[#9A99A2]">{status}</span>}
      <RemixIcon name="arrowRightS" className="size-5 text-[#6F6E76]" />
    </button>
  );
}

export function OthersPage({ climbs, sent, flashed, onOpen }: { climbs: GymClimb[]; sent: ReadonlySet<string>; flashed: ReadonlySet<string> | undefined; onOpen: (climbId: string) => void }) {
  if (climbs.length === 0) return <p className={`${QUIET} px-5 pt-2`}>No other climbs on this wall.</p>;
  return (
    <div data-other-climbs>
      <SheetRows>
        {climbs.map((c) => (
          <ClimbRow key={c.id} climb={c} status={flashed?.has(c.id) ? 'Flashed' : sent.has(c.id) ? 'Sent' : undefined} onTap={() => onOpen(c.id)} data={`climb-${c.id}`} />
        ))}
      </SheetRows>
    </div>
  );
}

// ----- beta video, lists, report -----

export function BetaPage({ climbId, name, signedIn, sentHere }: { climbId: string; name: string; signedIn: boolean; sentHere: boolean }) {
  return (
    <div className="px-5 pt-2">
      <BetaStrip climbId={climbId} name={name} signedIn={signedIn} sentHere={sentHere} />
    </div>
  );
}

/** Sign in (or finish the profile) first: a glass pill, as the send line's Undo. */
export function OnboardingPill({ label }: { label: string }) {
  const navigate = useNavigate();
  return (
    <GlassTile name="onboarding" label={label} onTap={() => void navigate({ to: '/onboarding' })} className="type-label h-9 shrink-0 rounded-full px-4">
      {label}
    </GlassTile>
  );
}

export function ListsPage({ climbId, canLog, signedIn }: { climbId: string; canLog: boolean; signedIn: boolean }) {
  if (!canLog)
    return (
      <div className="flex items-center gap-3 px-5 pt-2">
        <p className={`${QUIET} flex-1`}>{signedIn ? 'Finish your profile to make lists.' : 'Sign in to make lists.'}</p>
        <OnboardingPill label={signedIn ? 'Finish profile' : 'Sign in'} />
      </div>
    );
  return <ListPicks climbId={climbId} />;
}

/** Your lists as a pick list (a tap puts the climb in or takes it out), then a field to make a new list with it in. */
function ListPicks({ climbId }: { climbId: string }) {
  const q = useMyLists(climbId);
  const actions = useListActions();
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const nameId = useId();
  const lists = q.data?.lists;

  // As the lists screen's rows: the row flips at once and goes back, with a line, if the worker refuses.
  async function toggle(id: string, has: boolean) {
    if (id in pending) return;
    setError('');
    haptic('commit');
    setPending((p) => ({ ...p, [id]: !has }));
    try {
      await (has ? actions.removeItem(id, climbId) : actions.add(id, climbId));
    } catch (e) {
      setError(errorLine(e));
    } finally {
      setPending(({ [id]: _drop, ...rest }) => rest);
    }
  }

  async function create(e?: FormEvent) {
    e?.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    setError('');
    try {
      const made = await actions.create({ name: trimmed, public: false });
      setName('');
      await actions.add(made.id, climbId);
      haptic('commit');
    } catch (err) {
      setError(errorLine(err)); // the typed name stays when the create itself failed
    } finally {
      setCreating(false);
    }
  }

  let body: ReactNode;
  if (q.isPending)
    body = (
      <p className={`${QUIET} px-5 pt-2`} aria-busy="true">
        Loading your lists
      </p>
    );
  else if (!lists)
    body = (
      <SheetRows>
        <SheetRow title="Couldn't load your lists" value="Try again" onTap={() => void q.refetch()} chevron={false} data="lists-retry" />
      </SheetRows>
    );
  else if (lists.length === 0) body = <p className={`${QUIET} px-5 pt-2`}>No lists yet. Name one below.</p>;
  else
    body = (
      <SheetRows>
        {lists.map((l) => {
          const has = pending[l.id] ?? l.has === true;
          return <SheetRow key={l.id} title={l.name} checked={has} onTap={() => void toggle(l.id, has)} data={`list-${l.id}`} />;
        })}
      </SheetRows>
    );

  return (
    <div data-sheet-lists>
      {body}
      <form onSubmit={(e) => void create(e)} className="mx-4 mt-5 flex flex-col gap-2">
        <label htmlFor={nameId} className="type-caption px-1 text-[#8E8D95]">
          New list
        </label>
        <input id={nameId} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Name it" className={`${FIELD} h-[50px]`} />
        <div className="flex justify-end">
          <GlassTile name="list-create" label="Create and add" onTap={() => void create()} className={`type-label h-9 rounded-full px-4 ${!name.trim() || creating ? 'opacity-40' : ''}`}>
            Create and add
          </GlassTile>
        </div>
      </form>
      {error && (
        <p role="alert" className="px-5 pt-2 text-[15px]">
          {error}
        </p>
      )}
    </div>
  );
}

export function ReportPage({ climbId, onDone }: { climbId: string; onDone: () => void }) {
  return <ReportForm target={{ type: 'climb', id: climbId }} onDone={onDone} />;
}
