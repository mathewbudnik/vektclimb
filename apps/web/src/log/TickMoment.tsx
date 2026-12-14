// The tick moment (plan 2026-12-02, step 3; rows 2026-12-03): a sheet in the piece sheet's place, so the wall
// stays in view above it while it changes. Top to bottom it answers what the log did, as label-and-value rows
// (log/TickRows): the piece and its status, the sends, then the level hero (the helix, level and XP), division, grade, first ascent and
// bounties. One Continue button. Indigo is the only accent.
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { bestsSetBy, goalMetBy, levelOf, levelProgress } from '@vekt/shared';
import { haptic } from '../design/haptics';
import { useMe } from '../session';
import { useLeague } from '../stack/useLeague';
import { useProgress } from '../profile/progress/useProgress';
import { useWeeks } from '../sessions/useWeeks';
import type { Scoutable } from './scout';
import type { BountyBeat } from '../map/bountyCopy';
import { SHEET_FRAC } from '../map/WallSheet';
import type { TakeStatus } from './takeLine';
import { MiniHelix } from '../helix/MiniHelix';
import { tickTries } from '../projects/copy';
import { NoteStep } from './NoteStep';
import { RateStep } from './RateStep';
import { TagStep } from './TagStep';
import { ASIDE, CountUp, GAIN, Head, Row, SendsLine, Title, ordinal, type HeadState } from './TickRows';
import { GAUGE_HELIX_DELAY_MS, SendGauge } from './SendGauge';
import { TICK_WAIT_MS, noteStatus, showsBountyClimb, showsTakeLine, tickView } from './tickView';
import type { LogOutcome } from './useLogQueue';
import { captureView } from './capture';
import { CaptureMoment } from './CaptureMoment';
import { clockTime } from '../map/territoryCopy';
import type { InkId } from '@vekt/shared';

// The helix's height in the gauge, in CSS px: as tall as the screen allows, 180 to 320.
// On a phone the sheet is as tall as the wall sheet, so the wall the map framed above it stays in view (owner,
// 2026-12-04): the numbers stand beside the ruler and the helix takes what height and width are left. From lg the
// side panel is the full height.
const gaugeHelixSize = (): number => {
  if (typeof window === 'undefined') return 240;
  if (window.innerWidth >= 1024) return Math.round(Math.min(320, Math.max(180, window.innerHeight - 520)));
  const tall = window.innerHeight * SHEET_FRAC - 300;
  // The strands fill about 70 percent of the frame's width; the frame's clear sides may overhang its column.
  const wide = (window.innerWidth - 32 - 104 - 100) / ((504 / 640) * 0.7);
  return Math.round(Math.min(240, Math.max(140, Math.min(tall, wide))));
};
export type TickRun = {
  id: number;
  wallId: string;
  wallName: string;
  sends: number;
  /** Client ids of the sends logged as flashes: the sends line marks them with an F. */
  flashIds?: string[];
  /** When LOG was pressed: the wait for the server's answer counts from here. */
  startedAt: number;
  /** The server's answer, once it has one. Points and XP show only from it, never from the local prediction. */
  outcome?: LogOutcome;
  /** The logged climbs, for the tag step (and the scout step merged into it). */
  scoutables?: Scoutable[];
  /** What this log did to the wall or area, predicted on the phone (log/takeLine), as one line for the map. */
  takeLine?: string | null;
  /** The same prediction as a status word and detail, for the sheet's head. */
  take?: TakeStatus | null;
  /** A logged climb carries a bounty for you: "Bounty climb" stands, with no number, until the server answers. */
  bountyClimb?: boolean;
  /** Client ids of sends on climbs whose first ascent was still open: a First ascent row if the server counts one. */
  firstAscents?: string[];
  /** Level and XP before this log, when the profile is loaded. */
  level?: { level: number; xp: number; xpToNext: number };
  /** Your hardest counting send before this log (a V number), or null with none yet. */
  hardestBefore?: number | null;
  /** How many walls you held when LOG was pressed, for the capture moment's "Walls you hold". */
  holding?: number;
};

/** What the capture moment needs from the map: the gym, its points per send, wall names and a climber's readable ink. */
export type CaptureContext = {
  perSend: number;
  gymName: string;
  wallNames: (id: string) => string;
  inkHex: (userId: string, ink: InkId | null) => string;
};

/** One bounty the server paid, as a row: "Bounty +50" (a sealed reward counts up) or "Bounty share +10". Reduced motion: the plain number. */
function BountyBeatLine({ beat, reduced }: { beat: BountyBeat; reduced: boolean }) {
  return (
    <Row
      data-tick-bounty={beat.kind}
      data-sealed={beat.sealed ? '' : undefined}
      label={beat.kind === 'full' ? 'Bounty' : 'Bounty share'}
      aside={
        <span className={GAIN}>
          <CountUp to={beat.xp} prefix="+" run={!reduced && beat.sealed} />
        </span>
      }
    />
  );
}

const FAILED = 'This didn’t save. Check the wall sheet and tap them again.';

export function TickMoment({ run, onContinue, capture }: { run: TickRun; onContinue: () => void; capture?: CaptureContext }) {
  const reduced = useReducedMotion() ?? false;
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  // A send that took a wall from a climber: the capture moment covers the sheet until its Continue.
  const [captureDone, setCaptureDone] = useState(false);
  const took = capture && !captureDone ? captureView(run, run.outcome, capture.perSend, run.startedAt, capture.wallNames) : null;
  const tookRef = useRef(took);
  tookRef.current = took;
  useEffect(() => {
    // The capture moment takes focus when it is up; its Continue hands it back.
    if (!tookRef.current) button.current?.focus({ preventScroll: true });
    if (!reduced) haptic('commit');
  }, [reduced]);
  useEffect(() => {
    if (captureDone) button.current?.focus({ preventScroll: true });
  }, [captureDone]);

  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (run.outcome) return;
    const t = setTimeout(() => setWaited(true), Math.max(0, TICK_WAIT_MS - (Date.now() - run.startedAt)));
    return () => clearTimeout(t);
  }, [run.outcome, run.startedAt]);
  const view = tickView(run.outcome, waited, run.firstAscents);
  const synced = view.kind === 'synced' ? view : null;
  const accepted = run.outcome?.status === 'synced' ? run.outcome.accepted : null;

  // The head: the phone's prediction only while it may stand; once the server says nothing took territory, why.
  const note = synced && accepted ? noteStatus(accepted) : null;
  const head: HeadState | null =
    view.kind === 'failed'
      ? { status: 'Not saved', detail: FAILED, kind: 'failed' }
      : note
        ? { ...note, kind: 'note' }
        : run.take && showsTakeLine(view)
          ? { ...run.take, kind: 'take' }
          : synced
            ? { status: 'Saved', detail: 'Counted', kind: 'counted' }
            : null;

  // Once the server has answered, the sends are the ones it accepted, so a refused send never shows.
  const kept = accepted ? new Set(accepted.map((a) => a.clientId)) : null;
  const keptClimbs = (run.scoutables ?? []).filter((c) => !kept || kept.has(c.clientId));
  // The F mark follows the same rule as the Tries row: once the server has answered, only its first try is a flash.
  const isFlash = (id: string) => {
    const answer = accepted?.find((a) => a.clientId === id)?.sentOnTry;
    return answer !== undefined ? answer === 1 : (run.flashIds?.includes(id) ?? false);
  };
  const sends = keptClimbs.map((c) => ({ grade: c.grade, flash: isFlash(c.clientId), hex: c.holdColor, hold: c.holdName }));
  const first = sends[0];
  const what = sends.length > 1 ? `${sends.length} sends` : first && `${first.grade || 'Ungraded'}${first.flash ? ' flash' : ''}`;
  const sendLine = [what, clockTime(run.startedAt)].filter(Boolean).join(' · ');
  // The try each send went on, the server's count once it has answered.
  const tries = tickTries(
    keptClimbs.map((c) => ({ clientId: c.clientId, grade: c.grade, flash: run.flashIds?.includes(c.clientId) ?? false, tries: c.tries, project: c.project })),
    accepted ?? undefined,
  );
  const count = kept ? kept.size : run.sends;

  // "New hardest" waits for the server's own grade to move: a send that did not count never claims it.
  const me = useMe().data;
  const hardestNow = me?.grade.hardest ?? null;
  const newHardest = synced && run.hardestBefore != null && hardestNow !== null && hardestNow > run.hardestBefore ? hardestNow : null;
  // Your place on your league floor, from a board fetched after this log.
  const league = useLeague(null, 'this');
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  useEffect(() => {
    if (run.outcome?.status === 'synced') setSyncedAt((t) => t ?? Date.now());
  }, [run.outcome]);
  const board = synced && syncedAt !== null && !league.isFetching && league.dataUpdatedAt >= syncedAt ? league.data : undefined;
  const myRow = board && me ? board.rows.find((r) => r.userId === me.id) : undefined;
  const ahead = myRow ? board!.rows.find((r) => r.rank === myRow.rank - 1) : undefined;
  const passAside = myRow ? (myRow.rank === 1 ? 'Top this week' : ahead ? `${ahead.veks - myRow.veks + 1} XP to ${ordinal(myRow.rank - 1)}` : null) : null;
  // Personal bests these sends set, from progress refetched after the flush: the ascent ids keep stale data from claiming one.
  const progress = useProgress(Boolean(accepted)).data;
  const bests = progress && accepted ? bestsSetBy(progress, accepted.map((a) => a.ascentId)) : [];
  // The week's goal, when these sends are what met it: the ascent ids keep pre-log data from claiming it.
  const weeks = useWeeks(Boolean(accepted)).data;
  const goalRow = weeks && accepted && goalMetBy(weeks, accepted.map((a) => a.ascentId)) ? weeks.weeks.at(-1)! : null;
  const lvl = run.level;
  // XP shows only from the server's answer: 0 when it paid none, no row when it didn't say.
  const xp = synced?.xp ?? null;
  // A send that will show the gauge has a fixed height from the start, so the sheet does not jump when the gauge
  // arrives; one that did not save (queued, failed) stays a sheet the height of what it says.
  const gaugeSheet = Boolean(lvl) && view.kind !== 'queued' && view.kind !== 'failed';
  const gained = xp ?? 0;
  // The helix fills with XP toward the next level (lvl.xp is lifetime XP). Crossing one level or more plays one
  // fill, then lands on how far the final level already is.
  const total = lvl ? lvl.xp + gained : 0;
  const from = lvl ? levelProgress(lvl.xp) : 0;
  const finalLevel = lvl ? levelOf(total).level : 0;
  const levelUp = lvl ? finalLevel > lvl.level : false;
  const to = levelUp ? 1 : levelProgress(total);
  const [helixSize] = useState(gaugeHelixSize);
  const [wide] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024);
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: reduced ? 0.12 : 0.2 } };

  // The layer keeps the map behind from taking taps. On a phone the sheet is as tall as the wall sheet, so the wall
  // stays in view above it and longer content scrolls (owner, 2026-12-04 and 2026-12-13); from lg it is the 440 px
  // side panel, the map still in view beside it.
  return (
    <motion.div data-tick-layer exit={{ opacity: 0, transition: { duration: 0.15 } }} className="fixed inset-0 z-50">
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-tick-moment={run.id}
      initial={reduced ? { opacity: 0 } : { y: '100%' }}
      animate={reduced ? { opacity: 1 } : { y: 0 }}
      transition={{ duration: reduced ? 0.12 : 0.22, ease: 'easeOut' }}
      // Under the capture moment the sheet is kept but not painted, so the map shows through its middle.
      className={`${took ? 'invisible ' : ''}absolute inset-x-0 bottom-0 flex flex-col border-t border-hair-strong bg-tile px-4 pt-4 pb-[max(env(safe-area-inset-bottom),1rem)] lg:left-auto lg:w-[440px] lg:border-t-0 lg:top-14 lg:border-l lg:px-6 lg:pt-6 ${gaugeSheet ? 'h-(--sheet-h) lg:h-auto' : 'max-h-(--sheet-h) min-h-[60dvh] lg:max-h-none'}`}
      style={{ '--sheet-h': `${SHEET_FRAC * 100}dvh` } as CSSProperties}
    >
      <div className="flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto pb-4">
        <div className="flex flex-col gap-1.5">
          <Title titleId={titleId} piece={run.wallName} />
          {view.kind !== 'failed' && <SendsLine sends={sends} count={count} />}
        </div>
        {view.kind !== 'failed' && tries.length > 0 && (
          <div className="flex w-full flex-col">
            {tries.map((t) => (
              <Row
                key={t.clientId}
                data-tick-tries=""
                label="Tries"
                value={tries.length > 1 ? `${t.grade} · ${t.text}` : t.text}
                aside={t.project ? <span className={ASIDE}>Project</span> : undefined}
              />
            ))}
          </div>
        )}

        {view.kind === 'saving' && (
          <p data-tick-status="saving" role="status" className="h-[74px] pt-6 text-[15px] text-fg-muted">
            Saving…
          </p>
        )}

        {/* Held back under the capture moment, so the count-up and helix play once the climber can see them. The
            gauge sheet's height is fixed, so nothing moves when it mounts. */}
        {lvl && xp !== null && !took && (
          <SendGauge
            before={lvl.xp}
            xp={xp}
            levelUp={levelUp}
            run={gained > 0}
            reduced={reduced}
            helixSize={helixSize}
            compact={!wide}
            helix={(onFrame) => (
              <MiniHelix size={helixSize} play={{ from, to, levelUp }} run={gained > 0} reduced={reduced} delayMs={GAUGE_HELIX_DELAY_MS} onFrame={onFrame} />
            )}
          />
        )}
        <Head head={head} />

        <motion.div data-tick-tiles {...fade} className="flex w-full flex-col empty:hidden">
          {xp !== null && !lvl && (
            <Row
              label="XP"
              aside={
                <span data-tick-tile="XP" className={GAIN}>
                  {xp > 0 ? <CountUp to={xp} prefix="+" run={!reduced} /> : '0'}
                </span>
              }
            />
          )}
          {myRow && board && (
            <Row
              data-tick-division=""
              label={board.floors[board.floor] ?? 'Division'}
              value={ordinal(myRow.rank)}
              aside={passAside ? <span data-tick-pass className={ASIDE}>{passAside}</span> : undefined}
            />
          )}
          {goalRow && (
            <Row
              data-tick-goal=""
              label="Week goal"
              value={`${goalRow.sessions} of ${goalRow.goal} sessions`}
              aside={weeks!.streak > 0 ? <span className={ASIDE}>{weeks!.streak}-week streak</span> : undefined}
            />
          )}
          {newHardest !== null && <Row data-tick-grade="" label="Grade" value={`V${newHardest}`} aside={<span className={ASIDE}>New hardest</span>} />}
          {bests.map((line) => <Row key={line} data-tick-best="" label="Best" value={line} />)}
          {synced?.firstAscent && <Row data-tick-fa="" label="First ascent" value="Open until now" />}
          {run.bountyClimb && showsBountyClimb(view) && <Row data-tick-bounty="climb" label="Bounty" value="Pending" />}
          {synced?.bounties?.map((beat, i) => <BountyBeatLine key={i} beat={beat} reduced={reduced} />)}
        </motion.div>

        {view.kind === 'queued' && (
          <p data-tick-status="queued" className="text-[15px] text-fg-muted">
            Saved, counts once synced.
          </p>
        )}
        {synced?.note && (
          <p data-tick-note className="text-[15px] text-fg-muted">
            {synced.note}
          </p>
        )}

        {/* A send still queued offline is tagged too; a log that failed is not. */}
        {me && (accepted || run.outcome?.status === 'queued') && (
          <TagStep run={run} accepted={accepted} userId={me.id} onDone={() => button.current?.focus({ preventScroll: true })} />
        )}
        {me && <NoteStep run={run} userId={me.id} />}
        {me && <RateStep run={run} userId={me.id} />}
      </div>

      <button
        ref={button}
        type="button"
        onClick={onContinue}
        className="vekt-cta h-12 w-full shrink-0 text-[15px]"
      >
        Continue
      </button>
    </motion.div>
    {took && capture && (
      <CaptureMoment
        view={took}
        sendLine={sendLine}
        fromHex={capture.inkHex(took.fromId, took.fromInk)}
        gymName={capture.gymName}
        onContinue={() => setCaptureDone(true)}
      />
    )}
    </motion.div>
  );
}
