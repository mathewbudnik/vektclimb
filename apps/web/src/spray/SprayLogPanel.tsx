// What a climber does on a problem: Sent it, Flash or Attempt for today or an earlier day, then the tick line and a vote on the grade
// they felt, and Like. The tick is the climb page's game-off one (a haptic and a Sent line), not the game's helix. Game-free.
import type { SprayLogResult, SprayProblem, SpraySocial } from '@vekt/shared';
import { useEffect, useRef, useState } from 'react';
import { pressFeedback } from '../design/haptics';
import { RemixIcon } from '../design/remixIcons';
import { GYM_TZ } from '../feed/cards/parts';
import { LogWhenPicker } from '../log/LogWhenPicker';
import { earliestDay, gymToday, type LogWhen } from '../log/checkIn';
import { FOCUS_RING } from './chipStyle';
import type { PendingLog } from './logQueue';
import { changeVote, hiddenNoLog, like, liked, logButtons, logError, logGroup, queued, sendsLine, sentLine, sentOn, skip, voteAsk, voteButton, voteSaved, removeVote } from './socialCopy';
import { VOTE_GRADES, canFlash, logBody, radioStep, tickOf, voteControls } from './socialState';
import { useLike, useLogActions, useVote } from './useSocial';

const ACTION = `vekt-press inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-hair-strong px-4 text-[15px] font-semibold disabled:opacity-40 ${FOCUS_RING}`;
const VOTE_CHIP = `vekt-press inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-hair-strong px-3 text-[15px] font-semibold ${FOCUS_RING} aria-checked:border-fg aria-checked:bg-fg aria-checked:text-bg aria-checked:focus-visible:outline-bg aria-checked:focus-visible:ring-2 aria-checked:focus-visible:ring-fg`;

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
  return (
    <div data-vote-step className="flex flex-col gap-2">
      <p id="spray-vote-ask" className="text-[15px] font-semibold">{voteAsk}</p>
      <div className="flex items-center gap-2">
        <div
          role="radiogroup"
          aria-label={voteAsk}
          className="flex min-w-0 flex-1 gap-2 overflow-x-auto"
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
              className={VOTE_CHIP}
            >
              V{g}
            </button>
          ))}
        </div>
        <button type="button" onClick={onSkip} className={`vekt-press inline-flex min-h-11 shrink-0 items-center px-2 text-[15px] font-medium underline underline-offset-4 ${FOCUS_RING}`}>
          {skip}
        </button>
      </div>
    </div>
  );
}

type Props = {
  problem: SprayProblem;
  social: SpraySocial | undefined;
  /** Logs still waiting on this phone for this problem. */
  pending: PendingLog[];
  /** A tap put a log on the phone's queue: read the queue again. */
  onQueued?: () => void;
};

export function SprayLogPanel({ problem, social, pending, onQueued }: Props) {
  const actions = useLogActions(problem.id);
  const likes = useLike(problem.id);
  const votes = useVote(problem.id);
  const [when, setWhen] = useState<LogWhen>('today');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<'send' | 'flash' | null>(null);
  const [asking, setAsking] = useState(false);
  const [voteMsg, setVoteMsg] = useState('');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true; // StrictMode runs the cleanup once and then the effect again
    return () => void (alive.current = false);
  }, []);
  // Once the server's own state arrives it carries the Sent line; the tap's stand-in goes.
  useEffect(() => {
    if (social) setDone(null);
  }, [social]);

  if (problem.hidden) return <p data-hidden-no-log role="status" className="px-4 pt-3 text-[15px] leading-[1.4]">{hiddenNoLog}</p>;

  const you = social?.you;
  const today = gymToday(GYM_TZ);
  const waitingSend = pending.some((p) => p.body.result !== 'attempt');
  const sentLog = you?.logs.find((l) => l.result !== 'attempt');
  const showSent = waitingSend || you?.sent === true || done !== null;
  const sentResult: SprayLogResult = done ?? (you?.flashed ? 'flash' : 'send');

  async function tap(result: SprayLogResult) {
    if (busy) return;
    setBusy(true);
    setError('');
    const day = when;
    try {
      const out = await actions.log(logBody({ clientId: crypto.randomUUID(), result, when: day, now: Date.now() }));
      if (!alive.current) return;
      setWhen('today');
      if (out.status === 'queued') onQueued?.();
      // The server may store a flash as a send (an earlier log exists): show what it kept.
      const stored: SprayLogResult = out.status === 'saved' && 'log' in out.answer ? out.answer.log.result : result;
      const tick = tickOf({ result: stored, own: problem.own, voted: you?.vote != null });
      if (tick) {
        setDone(stored === 'flash' ? 'flash' : 'send');
        setAsking(tick.askVote && out.status === 'saved');
        setVoteMsg('');
      }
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

  async function removeMyVote() {
    setError('');
    try {
      await votes.vote(null);
      setVoteMsg('');
    } catch (e) {
      setError(logError(e));
    }
  }

  async function toggleLike() {
    setError('');
    try {
      await likes.set(!(you?.liked ?? false));
    } catch (e) {
      setError(logError(e));
    }
  }

  const isLiked = you?.liked ?? false;
  const vc = you ? voteControls(you) : null;
  return (
    <section data-spray-log aria-label="Log" className="flex flex-col gap-2 px-4 pt-4">
      {social && <p data-counts className="text-[15px] text-fg-muted tabular-nums">{sendsLine(social.sends, social.likes)}</p>}
      {showSent && (
        <div className="flex flex-col gap-0.5">
          <TickLine result={sentResult} />
          {sentLog && done === null && <p className="text-[13px] text-fg-muted">{sentOn(sentLog.day)}</p>}
          {waitingSend && <p role="status" className="text-[13px] text-fg-muted">{queued}</p>}
        </div>
      )}
      <LogWhenPicker value={when} onChange={setWhen} min={earliestDay(problem.publishedAt, GYM_TZ)} max={today} />
      <div role="group" aria-label={logGroup} className="flex flex-wrap items-center gap-2">
        <button type="button" data-log-sent disabled={busy} onPointerDown={() => pressFeedback('tick')} onClick={() => void tap('send')} className={showSent ? `${ACTION} text-fg-muted` : `vekt-cta min-h-11 px-5 text-[15px] ${FOCUS_RING}`}>
          {showSent && <RemixIcon name="check" className="size-4" />}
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
      <div className="flex">
        <button type="button" data-like aria-pressed={isLiked} disabled={likes.busy} onClick={() => void toggleLike()} className={`vekt-press inline-flex min-h-11 shrink-0 items-center gap-1.5 pr-3 text-[15px] font-semibold disabled:opacity-40 ${FOCUS_RING} aria-pressed:text-yours`}>
          <RemixIcon name="thumbUp" filled={isLiked} className="size-5" />
          {isLiked ? liked : like}
        </button>
      </div>
      {vc && !asking && (
        <div className="flex flex-wrap gap-2">
          <button type="button" data-vote-open onClick={() => setAsking(true)} className={ACTION}>{vc.label === 'Vote' ? voteButton : changeVote}</button>
          {vc.canRemove && <button type="button" data-vote-remove onClick={() => void removeMyVote()} className={ACTION}>{removeVote}</button>}
        </div>
      )}
      {asking && <VoteStep value={you?.vote ?? null} onVote={(g) => void vote(g)} onSkip={() => setAsking(false)} />}
      {voteMsg && <p role="status" className="text-[15px]">{voteMsg}</p>}
      {error && <p role="alert" className="text-[15px] leading-[1.4]">{error}</p>}
    </section>
  );
}
