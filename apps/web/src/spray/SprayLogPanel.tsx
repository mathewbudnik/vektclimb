// What a climber does on a problem. The send bar: the grade (with its sheet: the crowd's say, your vote, the history), the sends, and the
// tick, which opens Sent it, Flash or Attempt for today or an earlier day and then asks how hard it felt. And Like. The tick is the
// climb page's game-off one (a haptic and a Sent line), not the game's helix. Game-free.
import { gradeLabelOf, type SprayLogResult, type SprayProblem, type SpraySocial } from '@vekt/shared';
import { useEffect, useRef, useState } from 'react';
import { GlassButton } from '../design/GlassButton';
import { pressFeedback } from '../design/haptics';
import { pill } from '../design/pill';
import { RemixIcon } from '../design/remixIcons';
import { GYM_TZ } from '../feed/cards/parts';
import { LogWhenPicker } from '../log/LogWhenPicker';
import { SpraySheet } from './SpraySheet';
import { CrowdGrade } from './CrowdGrade';
import { earliestDay, gymToday, type LogWhen } from '../log/checkIn';
import { FOCUS_RING } from './chipStyle';
import type { PendingLog } from './logQueue';
import { changeVote, hiddenNoLog, like, liked, logButtons, logError, logGroup, queued, sendsLine, sentLine, sentOn, skip, voteAsk, voteButton, voteSaved, removeVote } from './socialCopy';
import { VOTE_GRADES, canFlash, logBody, radioStep, tickOf, voteControls } from './socialState';
import { useLike, useLogActions, useVote } from './useSocial';
import { GLASS_PILL, GLASS_TAP, useSprayGlass } from './glass';
import { GlassWhen } from './glassRows';

const ACTION = `vekt-press inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-hair-strong px-4 text-[15px] font-semibold disabled:opacity-40 ${FOCUS_RING}`;
/** Map-first: the log sheet's buttons in glass (GlassButton gives the kit's press). */
const GLASS_ACTION = `${GLASS_PILL} gap-1.5`;
const VOTE_CHIP = `vekt-press inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-hair-strong px-3 text-[15px] font-semibold ${FOCUS_RING} aria-checked:border-fg aria-checked:bg-fg aria-checked:text-bg aria-checked:focus-visible:outline-bg aria-checked:focus-visible:ring-2 aria-checked:focus-visible:ring-fg`;
/** Map-first: a grade chip in glass. The picked one is the kit's light check colour (inline: glass.css sets its own text colour). */
const VOTE_GLASS = `vekt-glass inline-flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full px-3 text-[15px] font-semibold tabular-nums ${FOCUS_RING}`;
const PICKED = { background: '#F2F2F3', color: '#121214' };

/** The check and the word, fading in over 120 ms for anyone who has not asked for less motion. */
export function TickLine({ result }: { result: SprayLogResult }) {
  return (
    <p data-sent-line role="status" className="flex items-center gap-1.5 text-[15px] font-semibold text-yours motion-safe:transition-opacity motion-safe:duration-120 motion-safe:starting:opacity-0">
      <RemixIcon name="check" className="size-5" />
      <span>{sentLine(result)}</span>
    </p>
  );
}

/** How hard did it feel: V0 to V17 as one radio group (one tab stop, the arrows move), and Skip. */
export function VoteStep({ value, onVote, onSkip }: { value: number | null; onVote: (grade: number) => void; onSkip: () => void }) {
  const chips = useRef<(HTMLButtonElement | null)[]>([]);
  const stop = value ?? 0;
  const glass = useSprayGlass();
  const skipButton = (
    <button type="button" onClick={onSkip} className={glass ? GLASS_TAP : `vekt-press inline-flex min-h-11 shrink-0 items-center px-2 text-[15px] font-medium underline underline-offset-4 ${FOCUS_RING}`}>
      {skip}
    </button>
  );
  return (
    <div data-vote-step className="flex flex-col gap-2">
      {glass ? (
        // Map-first: Skip beside the question, so the grades scroll edge to edge of the sheet (its 20 px padding undone) with
        // room for the glass shadows; a narrower scroller clipped them into a dark band.
        <div className="flex items-center justify-between gap-3">
          <p id="spray-vote-ask" className="text-[15px] font-semibold">{voteAsk}</p>
          {skipButton}
        </div>
      ) : (
        <p id="spray-vote-ask" className="text-[15px] font-semibold">{voteAsk}</p>
      )}
      <div className="flex items-center gap-2">
        <div
          role="radiogroup"
          aria-label={voteAsk}
          className={glass ? '-mx-5 -my-3 flex min-w-0 flex-1 gap-2 overflow-x-auto px-5 py-4 [scrollbar-width:none]' : 'flex min-w-0 flex-1 gap-2 overflow-x-auto'}
          onKeyDown={(e) => {
            const at = chips.current.findIndex((c) => c === document.activeElement);
            const to = radioStep(at < 0 ? stop : at, e.key, VOTE_GRADES.length);
            if (to === null) return;
            e.preventDefault();
            e.stopPropagation();
            chips.current[to]?.focus();
          }}
        >
          {VOTE_GRADES.map((g, i) => (
            <button
              key={g}
              ref={(el) => void (chips.current[i] = el)}
              type="button"
              role="radio"
              aria-checked={value === g}
              tabIndex={g === stop ? 0 : -1}
              onClick={() => onVote(g)}
              className={glass ? VOTE_GLASS : VOTE_CHIP}
              style={glass && value === g ? PICKED : undefined}
            >
              V{g}
            </button>
          ))}
        </div>
        {!glass && skipButton}
      </div>
    </div>
  );
}

export type Done = 'send' | 'flash' | null;
type BarProps = {
  problem: SprayProblem;
  social: SpraySocial | undefined;
  /** Logs still waiting on this phone for this problem. */
  pending: PendingLog[];
  /** A tap put a log on the phone's queue: read the queue again. */
  onQueued?: () => void;
};

/** What shows as sent: the server's state, a tap the server hasn't answered into it yet, or a log waiting on this phone. */
export function sentState(social: SpraySocial | undefined, pending: PendingLog[], done: Done) {
  const waiting = pending.some((p) => p.body.result !== 'attempt');
  const sent = waiting || social?.you.sent === true || done !== null;
  const result: SprayLogResult = done ?? (social?.you.flashed ? 'flash' : 'send');
  return { waiting, sent, result };
}

/** The Sent it / Flash / Attempt sheet's content. After a send it stays to show the tick and ask the grade; an attempt closes it. */
export function LogSheetBody({ problem, social, pending, done, onDone, onClose, onQueued }: BarProps & { done: Done; onDone: (d: Done) => void; onClose: () => void }) {
  const actions = useLogActions(problem.id);
  const votes = useVote(problem.id);
  const [when, setWhen] = useState<LogWhen>('today');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(false);
  const [voteMsg, setVoteMsg] = useState('');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true; // StrictMode runs the cleanup once and then the effect again
    return () => void (alive.current = false);
  }, []);

  const you = social?.you;
  const today = gymToday(GYM_TZ);
  const { waiting, sent, result: sentResult } = sentState(social, pending, done);
  const sentLog = you?.logs.find((l) => l.result !== 'attempt');
  const glass = useSprayGlass();

  async function tap(result: SprayLogResult) {
    if (busy) return;
    setBusy(true);
    setError('');
    const day = when;
    try {
      const out = await actions.log(logBody({ clientId: crypto.randomUUID(), result, when: day, now: Date.now() }));
      if (out.status === 'queued') onQueued?.();
      if (!alive.current) return;
      setWhen('today');
      // The server may store a flash as a send (an earlier log exists): show what it kept.
      const stored: SprayLogResult = out.status === 'saved' && 'log' in out.answer ? out.answer.log.result : result;
      const tick = tickOf({ result: stored, own: problem.own, voted: you?.vote != null });
      if (tick) {
        onDone(stored === 'flash' ? 'flash' : 'send');
        setAsking(tick.askVote && out.status === 'saved');
        setVoteMsg('');
      } else onClose();
    } catch (e) {
      if (alive.current) setError(logError(e));
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  async function vote(grade: number) {
    setError('');
    try {
      await votes.vote(grade);
      setAsking(false);
      setVoteMsg(voteSaved);
    } catch (e) {
      setError(logError(e));
    }
  }

  return (
    // Map-first it is a page of the problem sheet: it pads itself, and its Day row spans the sheet as the kit's rows do.
    <div data-spray-log className={`flex flex-col gap-3 pb-2 ${glass ? 'px-5' : ''}`}>
      {sent && (
        <div className="flex flex-col gap-0.5">
          <TickLine result={sentResult} />
          {sentLog && done === null && <p className="text-[13px] text-fg-muted">{sentOn(sentLog.day)}</p>}
          {waiting && <p role="status" className="text-[13px] text-fg-muted">{queued}</p>}
        </div>
      )}
      {glass ? (
        <div className="-mx-5 -mt-3 mb-2">
          <GlassWhen value={when} onChange={setWhen} min={earliestDay(problem.publishedAt, GYM_TZ)} max={today} />
        </div>
      ) : (
        <LogWhenPicker value={when} onChange={setWhen} min={earliestDay(problem.publishedAt, GYM_TZ)} max={today} />
      )}
      {glass ? (
        // Map-first: glass with the kit's press; Sent it is the one filled action, as the tick that opened this sheet.
        <div role="group" aria-label={logGroup} className="flex flex-wrap items-center gap-2">
          <GlassButton shape="capsule" lens={false} data-log-sent="" disabled={busy} onPointerDownCapture={() => pressFeedback('tick')} onClick={() => void tap('send')} className={`${GLASS_ACTION} ${sent ? 'text-fg-muted' : 'vekt-glass-fill px-5'}`}>
            {sent && <RemixIcon name="check" className="size-4" />}
            {logButtons.sentIt}
          </GlassButton>
          {canFlash(social, pending) && done === null && (
            <GlassButton shape="capsule" lens={false} data-log-flash="" disabled={busy} onPointerDownCapture={() => pressFeedback('tick')} onClick={() => void tap('flash')} className={GLASS_ACTION}>
              <RemixIcon name="flash" className="size-4" />
              {logButtons.flash}
            </GlassButton>
          )}
          <GlassButton shape="capsule" lens={false} data-log-attempt="" disabled={busy} onPointerDownCapture={() => pressFeedback('tick')} onClick={() => void tap('attempt')} className={GLASS_ACTION}>
            {logButtons.attempt}
          </GlassButton>
        </div>
      ) : (
      <div role="group" aria-label={logGroup} className="flex flex-wrap items-center gap-2">
        <button type="button" data-log-sent disabled={busy} onPointerDown={() => pressFeedback('tick')} onClick={() => void tap('send')} className={sent ? `${ACTION} text-fg-muted` : `vekt-cta min-h-11 px-5 text-[15px] ${FOCUS_RING}`}>
          {sent && <RemixIcon name="check" className="size-4" />}
          {logButtons.sentIt}
        </button>
        {canFlash(social, pending) && done === null && (
          <button type="button" data-log-flash disabled={busy} onPointerDown={() => pressFeedback('tick')} onClick={() => void tap('flash')} className={ACTION}>
            <RemixIcon name="flash" className="size-4" />
            {logButtons.flash}
          </button>
        )}
        <button type="button" data-log-attempt disabled={busy} onPointerDown={() => pressFeedback('tick')} onClick={() => void tap('attempt')} className={ACTION}>
          {logButtons.attempt}
        </button>
      </div>
      )}
      {asking && <VoteStep value={you?.vote ?? null} onVote={(g) => void vote(g)} onSkip={() => setAsking(false)} />}
      {voteMsg && <p role="status" className="text-[15px]">{voteMsg}</p>}
      {error && <p role="alert" className="text-[15px] leading-[1.4]">{error}</p>}
    </div>
  );
}

/** The grade's sheet: as set, what climbers say, your vote and the history. */
export function GradeSheetBody({ problem, social }: { problem: SprayProblem; social: SpraySocial }) {
  const votes = useVote(problem.id);
  const [asking, setAsking] = useState(false);
  const [voteMsg, setVoteMsg] = useState('');
  const [error, setError] = useState('');

  async function vote(grade: number | null) {
    setError('');
    try {
      await votes.vote(grade);
      setAsking(false);
      setVoteMsg(grade === null ? '' : voteSaved);
    } catch (e) {
      setError(logError(e));
    }
  }

  const vc = voteControls(social.you);
  const glass = useSprayGlass();
  return (
    <div className="flex flex-col gap-3 pb-2">
      <div className="-mx-4 -mt-4">
        <CrowdGrade grade={problem.grade} crowd={social.crowd} history={social.history} voted={social.you.vote} />
      </div>
      {vc && !asking && glass && (
        // Map-first: the kit's capsules with its press.
        <div className="flex flex-wrap gap-2">
          <GlassButton shape="capsule" lens={false} data-vote-open="" onClick={() => setAsking(true)} className={GLASS_PILL}>{vc.label === 'Vote' ? voteButton : changeVote}</GlassButton>
          {vc.canRemove && <GlassButton shape="capsule" lens={false} data-vote-remove="" onClick={() => void vote(null)} className={GLASS_PILL}>{removeVote}</GlassButton>}
        </div>
      )}
      {vc && !asking && !glass && (
        <div className="flex flex-wrap gap-2">
          <button type="button" data-vote-open onClick={() => setAsking(true)} className={ACTION}>{vc.label === 'Vote' ? voteButton : changeVote}</button>
          {vc.canRemove && <button type="button" data-vote-remove onClick={() => void vote(null)} className={ACTION}>{removeVote}</button>}
        </div>
      )}
      {asking && <VoteStep value={social.you.vote} onVote={(g) => void vote(g)} onSkip={() => setAsking(false)} />}
      {voteMsg && <p role="status" className="text-[15px]">{voteMsg}</p>}
      {error && <p role="alert" className="text-[15px] leading-[1.4]">{error}</p>}
    </div>
  );
}

/** The grade, the sends and the tick. A draft has the grade; a hidden problem the grade and why nothing can be logged. */
export function SendBar({ problem, social, pending, onQueued }: BarProps) {
  const [sheet, setSheet] = useState<'log' | 'grade' | null>(null);
  const [done, setDone] = useState<Done>(null);
  const gradeButton = useRef<HTMLButtonElement>(null);
  const tickButton = useRef<HTMLButtonElement>(null);
  // A sheet goes with the focus in it, so it is handed back to the button that opened it.
  const close = () => {
    (sheet === 'log' ? tickButton : gradeButton).current?.focus();
    setSheet(null);
  };
  // Once the server's own state arrives it carries the Sent line; the tap's stand-in goes.
  useEffect(() => {
    if (social) setDone(null);
  }, [social]);
  const grade = gradeLabelOf(problem.grade, 'boulder');
  const open = problem.status === 'published' && !problem.hidden;
  const { sent, result } = sentState(social, pending, done);
  const glass = useSprayGlass();
  // Map-first: Bricolage 800 on the big number, as the kit's type-number.
  const big = glass ? 'text-[28px] leading-none font-[800]' : 'text-[28px] leading-none font-semibold';
  return (
    <>
      <div data-send-bar className="flex items-center gap-3 px-4 pt-2">
        {open ? (
          <button ref={gradeButton} type="button" data-grade aria-haspopup="dialog" aria-label={`Grade ${grade}, votes and history`} onClick={() => setSheet('grade')} className={`vekt-press inline-flex min-h-11 shrink-0 items-center gap-1 ${big} ${FOCUS_RING}`}>
            {grade}
            <RemixIcon name="caretDown" className="size-5 text-fg-muted" />
          </button>
        ) : (
          <p data-grade className={big}>{grade}</p>
        )}
        {open && social && <p data-counts className="min-w-0 flex-1 text-[15px] text-fg-muted tabular-nums">{sendsLine(social.sends, social.likes)}</p>}
        {open && glass && (
          // Map-first: the sheet's one filled action, glass (design/sheet.css .vekt-glass-fill) with the kit's press, as the mock-up's Log a send.
          <GlassButton
            ref={tickButton}
            lens={false}
            data-tick=""
            data-tick-done={sent || undefined}
            aria-haspopup="dialog"
            aria-label={sent ? `${sentLine(result)}. Log again` : 'Log this climb'}
            onClick={() => setSheet('log')}
            className={`ml-auto size-12 min-h-12 shrink-0 ${sent ? 'text-fg' : 'vekt-glass-fill'}`}
          >
            <RemixIcon name="check" className="size-6" />
          </GlassButton>
        )}
        {open && !glass && (
          <button
            ref={tickButton}
            type="button"
            data-tick
            data-tick-done={sent || undefined}
            aria-haspopup="dialog"
            aria-label={sent ? `${sentLine(result)}. Log again` : 'Log this climb'}
            onClick={() => setSheet('log')}
            className={`vekt-press ml-auto inline-flex size-12 min-h-12 shrink-0 items-center justify-center rounded-full ${sent ? 'border-2 border-yours text-yours' : 'bg-indigo text-on-accent'} ${FOCUS_RING}`}
          >
            <RemixIcon name="check" className="size-6" />
          </button>
        )}
      </div>
      {problem.hidden && problem.status === 'published' && <p data-hidden-no-log role="status" className="px-4 pt-2 text-[15px] leading-[1.4]">{hiddenNoLog}</p>}
      {sheet === 'log' && (
        <SpraySheet title={logGroup} onClose={close}>
          <LogSheetBody problem={problem} social={social} pending={pending} done={done} onDone={setDone} onClose={close} onQueued={onQueued} />
        </SpraySheet>
      )}
      {sheet === 'grade' && (
        <SpraySheet title="Grade" onClose={close}>
          {social ? <GradeSheetBody problem={problem} social={social} /> : <p className="pb-4 text-[15px] text-fg-muted" aria-busy="true">Loading</p>}
        </SpraySheet>
      )}
    </>
  );
}

export function LikeButton({ problemId, social, onError }: { problemId: string; social: SpraySocial | undefined; onError: (message: string) => void }) {
  const likes = useLike(problemId);
  const on = social?.you.liked ?? false;
  async function toggle() {
    onError('');
    try {
      await likes.set(!on);
    } catch (e) {
      onError(logError(e));
    }
  }
  const glass = useSprayGlass();
  if (glass)
    return (
      <GlassButton shape="capsule" lens={false} data-like="" aria-pressed={on} disabled={likes.busy} onClick={() => void toggle()} className={`${GLASS_PILL} w-full gap-1.5 px-2 whitespace-nowrap`}>
        <RemixIcon name="thumbUp" filled={on} className="size-5" />
        {on ? liked : like}
      </GlassButton>
    );
  return (
    <button type="button" data-like aria-pressed={on} disabled={likes.busy} onClick={() => void toggle()} className={`${pill} w-full justify-center gap-1.5 whitespace-nowrap px-2 disabled:opacity-40 ${FOCUS_RING} aria-pressed:text-yours`}>
      <RemixIcon name="thumbUp" filled={on} className="size-5" />
      {on ? liked : like}
    </button>
  );
}
