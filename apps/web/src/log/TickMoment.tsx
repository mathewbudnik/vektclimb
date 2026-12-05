// The tick moment (plan 2026-12-02, step 3; rows 2026-12-03): a sheet in the piece sheet's place, so the wall
// stays in view above it while it changes. Top to bottom it answers what the log did, as label-and-value rows
// (log/TickRows): the piece and its status, the sends, then the level hero (the helix, level and XP), division, grade, first ascent and
// bounties. One Continue button. Indigo is the only accent.
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { levelOf, levelProgress, type ScoutResponse, type StyleId } from '@vekt/shared';
import { SCOUT_CAP } from '@vekt/shared/scout';
import { useQueryClient } from '@tanstack/react-query';
import { haptic } from '../design/haptics';
import { PROFILE_KEY } from '../profile/useProfile';
import { useMe } from '../session';
import { useLeague } from '../stack/useLeague';
import { likelyStyles, scoutTarget, styleName, stylesByPillar, type Scoutable } from './scout';
import type { BountyBeat } from '../map/bountyCopy';
import { SHEET_FRAC } from '../map/WallSheet';
import type { TakeStatus } from './takeLine';
import { MiniHelix } from '../helix/MiniHelix';
import { ASIDE, CountUp, GAIN, Head, Row, SendsLine, Title, ordinal, type HeadState } from './TickRows';
import { GAUGE_HELIX_DELAY_MS, SendGauge } from './SendGauge';
import { TICK_WAIT_MS, noteStatus, showsBountyClimb, showsTakeLine, tickView } from './tickView';
import type { LogOutcome } from './useLogQueue';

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
  tierLabel: string;
  sends: number;
  /** Client ids of the sends logged as flashes: the sends line marks them with an F. */
  flashIds?: string[];
  /** When LOG was pressed: the wait for the server's answer counts from here. */
  startedAt: number;
  /** The server's answer, once it has one. Points and XP show only from it, never from the local prediction. */
  outcome?: LogOutcome;
  /** The logged climbs, so a counting send can offer the scout step. */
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

const CHOICE = 'vekt-press inline-flex min-h-11 items-center justify-center rounded-xl border-2 px-3 text-[15px] font-semibold';
const GRADE_CHOICES = [
  { offset: -1, text: 'Softer' },
  { offset: 0, text: 'As set' },
  { offset: 1, text: 'Harder' },
] as const;

/** One climb, one vote: how the grade felt and up to 2 styles. Both optional; nothing of the setter's grade or other votes shows. */
function ScoutStep({ target, onDone }: { target: Scoutable; onDone: () => void }) {
  const qc = useQueryClient();
  const [offset, setOffset] = useState<-1 | 0 | 1 | null>(null);
  const [styles, setStyles] = useState<StyleId[]>([]);
  const [more, setMore] = useState(false);
  const [paid, setPaid] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const toggle = (id: StyleId) => setStyles((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 2 ? [...s, id] : s));

  async function submit() {
    setBusy(true);
    try {
      const res = await fetch(`/api/climbs/${encodeURIComponent(target.climbId)}/scout`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ gradeOffset: offset, styles }),
      });
      if (!res.ok) return onDone(); // 403 / 409: the window moved on; close quietly
      const body = (await res.json()) as ScoutResponse;
      qc.invalidateQueries({ queryKey: PROFILE_KEY });
      qc.invalidateQueries({ queryKey: ['gym'] }); // the wall sheet's "Scout: n of 5"
      setPaid(body.xp);
    } catch {
      onDone();
    }
  }

  if (paid !== null) {
    return (
      <p data-scout-result role="status" className="text-center text-[16px] font-semibold text-yours">
        {paid > 15 ? `+${paid} XP: scout, accurate` : `+${paid} XP scout`}
      </p>
    );
  }
  const shown = likelyStyles();
  const pick = (id: StyleId, name: string) => (
    <button key={id} type="button" aria-pressed={styles.includes(id)} onClick={() => toggle(id)} className={`${CHOICE} ${styles.includes(id) ? 'border-indigo bg-indigo text-white' : 'border-hair'}`}>
      {name}
    </button>
  );
  return (
    <section data-scout-step aria-label="Scout this climb" className="flex w-full flex-col gap-3 rounded-2xl border-2 border-hair p-3">
      <p className="text-[16px] font-semibold">
        Be one of the first {SCOUT_CAP} to scout {target.grade} {target.holdName}.
      </p>
      <div role="group" aria-label="Grade against the setter" className="flex gap-2">
        {GRADE_CHOICES.map((g) => (
          <button
            key={g.offset}
            type="button"
            aria-pressed={offset === g.offset}
            onClick={() => setOffset(offset === g.offset ? null : g.offset)}
            className={`${CHOICE} flex-1 ${offset === g.offset ? 'border-indigo bg-indigo text-white' : 'border-hair'}`}
          >
            {g.text}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Styles, pick up to 2" className="flex flex-col gap-2">
        {more ? (
          stylesByPillar().map((p) => (
            <div key={p.pillar} className="flex flex-col gap-1">
              <p className="text-[13px] font-bold text-fg-muted capitalize">{p.pillar}</p>
              <div className="flex flex-wrap gap-2">{p.styles.map((s) => pick(s.id, s.name))}</div>
            </div>
          ))
        ) : (
          <div className="flex flex-wrap gap-2">{shown.map((id) => pick(id, styleName(id)))}</div>
        )}
        <button type="button" aria-expanded={more} onClick={() => setMore((m) => !m)} className="vekt-press inline-flex min-h-11 items-center self-start px-2 text-[15px] font-medium underline underline-offset-4">
          {more ? 'Fewer' : 'More'}
        </button>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy || (offset === null && styles.length === 0)}
          onClick={() => void submit()}
          className="vekt-press min-h-11 flex-1 rounded-xl bg-indigo px-3 text-[15px] font-bold text-white disabled:opacity-50"
        >
          Send scout
        </button>
        <button type="button" onClick={onDone} className="vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4">
          Skip
        </button>
      </div>
    </section>
  );
}

const FAILED = 'This didn’t save. Check the wall sheet and tap them again.';

export function TickMoment({ run, onContinue }: { run: TickRun; onContinue: () => void }) {
  const reduced = useReducedMotion() ?? false;
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    if (!reduced) haptic('commit');
  }, [reduced]);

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
  const sends = (run.scoutables ?? []).filter((c) => !kept || kept.has(c.clientId)).map((c) => ({ grade: c.grade, flash: run.flashIds?.includes(c.clientId) ?? false, hex: c.holdColor, hold: c.holdName }));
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
  const [scoutClosed, setScoutClosed] = useState(false);
  const target = !scoutClosed && accepted && run.scoutables ? scoutTarget(accepted, run.scoutables) : null;
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: reduced ? 0.12 : 0.2 } };

  // The layer keeps the map behind from taking taps. The sheet fills the screen under the header (the gauge needs
  // the height); from lg it is the 440 px side panel, the map still in view beside it.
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
      className={`absolute inset-x-0 bottom-0 flex flex-col border-t border-hair-strong bg-tile px-4 pt-4 pb-[max(env(safe-area-inset-bottom),1rem)] lg:left-auto lg:w-[440px] lg:border-t-0 lg:top-14 lg:border-l lg:px-6 lg:pt-6 ${gaugeSheet ? 'h-(--sheet-h) lg:h-auto' : 'max-h-[calc(100dvh-3.5rem)] min-h-[60dvh] lg:max-h-none'}`}
      style={{ '--sheet-h': `${SHEET_FRAC * 100}dvh` } as CSSProperties}
    >
      <div className="flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto pb-4">
        <div className="flex flex-col gap-1.5">
          <Title titleId={titleId} piece={run.wallName} />
          {view.kind !== 'failed' && <SendsLine sends={sends} count={count} />}
        </div>

        {view.kind === 'saving' && (
          <p data-tick-status="saving" role="status" className="h-[74px] pt-6 text-[16px] text-fg-muted">
            Saving…
          </p>
        )}

        {lvl && xp !== null && (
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
          {newHardest !== null && <Row data-tick-grade="" label="Grade" value={`V${newHardest}`} aside={<span className={ASIDE}>New hardest</span>} />}
          {synced?.firstAscent && <Row data-tick-fa="" label="First ascent" value="Open until now" />}
          {run.bountyClimb && showsBountyClimb(view) && <Row data-tick-bounty="climb" label="Bounty" value="Pending" />}
          {synced?.bounties?.map((beat, i) => <BountyBeatLine key={i} beat={beat} reduced={reduced} />)}
        </motion.div>

        {view.kind === 'queued' && (
          <p data-tick-status="queued" className="text-[16px] text-fg-muted">
            Saved, counts once synced.
          </p>
        )}
        {synced?.note && (
          <p data-tick-note className="text-[15px] text-fg-muted">
            {synced.note}
          </p>
        )}

        {target && <ScoutStep key={target.climbId} target={target} onDone={() => setScoutClosed(true)} />}
      </div>

      <button
        ref={button}
        type="button"
        onClick={onContinue}
        className="vekt-press h-14 w-full shrink-0 rounded-2xl bg-indigo text-[17px] font-bold text-white shadow-[0_4px_0_0_#4B00AD] active:translate-y-1 active:shadow-none"
      >
        Continue
      </button>
    </motion.div>
    </motion.div>
  );
}
