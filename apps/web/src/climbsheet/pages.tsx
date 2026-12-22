// The pages a climb sheet pushes over itself (back button in the header): your attempts, the comments and what can be
// done to one, the other climbs on the wall, beta video, add to a list and report a problem. Glass kit rows and tiles
// throughout; the report, block and list steps keep the safety and lists screens' own calls, reasons and wording (the
// report and block forms are in forms.tsx, shared with the feed's safety page; the list rows are lists/AddToList's).
import { useRouter } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { COMMENT_MAX, MISSING_CLIMB_NOTE_MAX, type ClimbComment, type GymClimb, type GymSlug } from '@vekt/shared';
import { BetaStrip } from '../beta/BetaStrip';
import { commentErrorFor, counterText, editedComposer, loadErrorLine, menuActions, type CommentAction } from '../climb/comments';
import { useClimbComments } from '../climb/useClimbComments';
import { boxOf, GlassMenu, type Box } from '../design/GlassMenu';
import { haptic } from '../design/haptics';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { AvatarChip, GlassTile, GradeChip, SheetRow, SheetRows } from '../design/sheetKit';
import { age, GYM_TZ } from '../feed/cards/parts';
import { ListRows } from '../lists/AddToList';
import { NOTE_LABEL, NOTE_PLACEHOLDER, ROW, THANKS, intro } from '../missing/copy';
import { attempt, requestFor } from '../missing/MissingClimbSheet';
import { useTry } from '../projects/useClimbState';
import { onboardingHref } from '../screens/Onboarding';
import { FillButton, fieldInput, fieldLabel } from '../settings/rows';
import { colourName, gradeText } from './climbFacts';
import { BlockForm, PAIR, RED, ReportForm } from './forms';

export type CommentStep = 'delete' | 'reportComment' | 'reportClimber' | 'block';

const QUIET = 'text-[15px] text-fg-muted';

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
        {/* Not a SheetRow: it holds its own buttons (the steppers), and SheetRow is a button. */}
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
        <SheetRow title={flashed ? 'Flashed' : 'Sent'} value={isSent ? (sentAt ? dayText(sentAt) : 'Yes') : 'Not yet'} chevron={false} data="send" />
      </SheetRows>
      <p className={`px-5 pt-3 text-[13px] text-fg-muted`}>{isSent ? 'A try only counts before the send.' : 'Add a try each time you get on it.'}</p>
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
        className={`${fieldInput} h-auto resize-none py-3 leading-[1.4]`}
      />
      {error && (
        <p role="alert" className="text-[13px]">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        {counter && <span className="text-[13px] text-fg-muted tabular-nums">{counter}</span>}
        <GlassTile name="post" label="Post comment" onTap={() => void submit()} className={`type-label h-10 rounded-full px-4 ${!body || busy ? 'opacity-40' : ''}`}>
          Post
        </GlassTile>
      </div>
    </form>
  );
}

/** Not a SheetRow: it holds its own button (the "…"), and SheetRow is a button. A list item in SheetRows. */
function CommentRow({ comment, now, onMore, onPerson }: { comment: ClimbComment; now: number; onMore: (from: Box) => void; onPerson: (userId: string) => void }) {
  return (
    <div role="listitem" data-climb-comment={comment.id} className="flex gap-3 py-3 pr-1.5 pl-4">
      <AvatarChip name={comment.author.name} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-1.5">
          <button type="button" data-comment-author onClick={() => onPerson(comment.author.userId)} className="vekt-press -my-2 cursor-pointer truncate py-2 text-[15px] font-semibold">
            {comment.own ? 'You' : comment.author.name}
          </button>
          <span className="shrink-0 text-[13px] text-fg-muted">{age(comment.at, now)}</span>
        </p>
        <p className="mt-0.5 text-[15px] leading-[1.4] break-words whitespace-pre-line select-text">{comment.body}</p>
      </div>
      <button
        type="button"
        aria-label={comment.own ? 'More for your comment' : `More for ${comment.author.name}'s comment`}
        aria-haspopup="menu"
        data-comment-menu={comment.id}
        onClick={(e) => onMore(boxOf(e.currentTarget))}
        className="-mt-2 grid size-11 shrink-0 cursor-pointer place-items-center text-fg-muted"
      >
        <RemixIcon className="size-5" name="dotsThree" />
      </button>
    </div>
  );
}

export function CommentsPage({ climbId, live, onPerson, onStep }: { climbId: string; live: boolean; onPerson: (userId: string) => void; onStep: (comment: ClimbComment, step: CommentStep) => void }) {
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
      <div role="list" aria-label="Comments">
        <SheetRows>
          {thread.rows.map((c) => (
            <CommentRow key={c.id} comment={c} now={now} onMore={(from) => setMenu({ comment: c, from })} onPerson={onPerson} />
          ))}
        </SheetRows>
      </div>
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

// ----- delete your comment -----

function DeleteStep({ comment, thread, onDone }: { comment: ClimbComment; thread: Thread; onDone: () => void }) {
  return <CommentDelete body={comment.body} remove={() => thread.remove(comment.id)} onDone={onDone} />;
}

/** Deleting your comment, asked first: the comment quoted, a red Delete and Keep. The climb sheet's and the session's. */
export function CommentDelete({ body, remove: removeIt, onDone }: { body: string; remove: () => Promise<unknown>; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await removeIt();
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
      <p className="mt-3 rounded-[14px] bg-white/[0.06] px-4 py-3 text-[15px] leading-[1.4] break-words whitespace-pre-line">{body}</p>
      {error && (
        <p role="alert" className="mt-2 text-[15px]">
          {error}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <GlassTile name="delete" label="Delete comment" onTap={() => void remove()} className={`${PAIR} ${busy ? 'opacity-40' : ''}`} style={RED}>
          Delete
        </GlassTile>
        <GlassTile name="keep" label="Keep comment" onTap={onDone} className={PAIR}>
          Keep
        </GlassTile>
      </div>
    </div>
  );
}

// ----- other climbs on the wall -----

/** A climb as a row: its grade chip in the hold's colour, the colour's name, Sent or Flashed when it is. */
export function ClimbRow({ climb, status, onTap, data }: { climb: Pick<GymClimb, 'id' | 'grade' | 'gradeNumeric' | 'holdColor'>; status?: string; onTap: () => void; data?: string }) {
  const chip = <GradeChip grade={gradeText(climb.grade, climb.gradeNumeric)} colour={climb.holdColor} size="md" />;
  return <SheetRow title={colourName(climb.holdColor)} value={status} onTap={onTap} data={data} leading={chip} attrs={{ 'data-climb-row': climb.id }} />;
}

/** `onMissing`: the last row, A climb is missing (signed in with a finished profile only). */
export function OthersPage({ climbs, sent, flashed, onOpen, onMissing }: { climbs: GymClimb[]; sent: ReadonlySet<string>; flashed: ReadonlySet<string> | undefined; onOpen: (climbId: string) => void; onMissing?: () => void }) {
  const missing = onMissing && <SheetRow title={ROW} onTap={onMissing} data="missing-climb" attrs={{ 'data-missing-climb': '' }} />;
  if (climbs.length === 0)
    return (
      <>
        <p className={`${QUIET} px-5 pt-2`}>No other climbs on this wall.</p>
        {missing && (
          <div className="mt-3">
            <SheetRows>{missing}</SheetRows>
          </div>
        )}
      </>
    );
  return (
    <div data-other-climbs>
      <SheetRows>
        {climbs.map((c) => (
          <ClimbRow key={c.id} climb={c} status={flashed?.has(c.id) ? 'Flashed' : sent.has(c.id) ? 'Sent' : undefined} onTap={() => onOpen(c.id)} data={`climb-${c.id}`} />
        ))}
        {missing}
      </SheetRows>
    </div>
  );
}

/** Tell the gym team a climb on this wall isn't in the app: one optional note, Send, then the thanks line. Online only. */
export function MissingPage({ gym, wallId, wallName, onDone }: { gym: string; wallId: string; wallName: string; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function send() {
    if (busy) return;
    setBusy(true);
    setError('');
    const result = await attempt(requestFor(gym, wallId, note));
    if (result.ok) {
      haptic('commit');
      setSent(true);
    } else setError(result.message);
    setBusy(false);
  }

  if (sent)
    return (
      <div data-missing-sent className="px-5 pt-1">
        <p role="status" className="text-[17px] leading-[1.4]">
          {THANKS}
        </p>
        <div className="mt-4 grid">
          <GlassTile name="missing-done" label="Done" onTap={onDone} className={PAIR}>
            Done
          </GlassTile>
        </div>
      </div>
    );

  return (
    <div data-missing-form className="mx-4 mt-2 flex flex-col gap-2">
      <p className="px-1 text-[15px] leading-[1.45]">{intro(wallName)}</p>
      <label className="mt-2 flex flex-col gap-1.5">
        <span className={fieldLabel}>{NOTE_LABEL}</span>
        <input className={fieldInput} value={note} maxLength={MISSING_CLIMB_NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder={NOTE_PLACEHOLDER} />
      </label>
      <p role="alert" className="min-h-5 px-1 text-[15px] font-medium">
        {error}
      </p>
      <FillButton disabled={busy} onTap={() => void send()} name="missing-send" className="w-full">
        Send
      </FillButton>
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

/** Sign in (or finish the profile) first: a glass pill, as the send line's Undo. Onboarding comes back to this climb. */
export function OnboardingPill({ label }: { label: string }) {
  const router = useRouter();
  return (
    <GlassTile name="onboarding" label={label} onTap={() => void router.navigate({ href: onboardingHref(router.state.location.pathname) })} className="type-label h-10 shrink-0 rounded-full px-4">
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
  return <ListRows climbId={climbId} />;
}

export function ReportPage({ climbId, onDone }: { climbId: string; onDone: () => void }) {
  return <ReportForm target={{ type: 'climb', id: climbId }} onDone={onDone} />;
}
