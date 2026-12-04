// The tick moment (plan 2026-12-02, step 3): a sheet in the piece sheet's place, so the wall stays in
// view above it while it changes. Top to bottom it answers what the send did: the grade, the wall,
// the XP, and how far the next person or level is. One Continue button. The badge is the green tick
// seal from the mark suite (vekt_marks/ticks_offset_twin).
import { animate, motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import { divisionMeta, type ScoutResponse, type StyleId } from '@vekt/shared';
import { SCOUT_CAP } from '@vekt/shared/scout';
import { useQueryClient } from '@tanstack/react-query';
import { haptic } from '../design/haptics';
import { PROFILE_KEY } from '../profile/useProfile';
import { useNameFor } from '../safety/useNameFor';
import { useMe } from '../session';
import { DivisionCrest } from '../stack/DivisionCrest';
import { materialOf, tagClip } from '../stack/divisionMaterial';
import { useLeague } from '../stack/useLeague';
import { likelyStyles, scoutTarget, styleName, stylesByPillar, type Scoutable } from './scout';
import { beatParts, type BountyBeat } from '../map/bountyCopy';
import { TICK_WAIT_MS, showsBountyClimb, showsTakeLine, tickView } from './tickView';
import type { LogOutcome } from './useLogQueue';

export type TickRun = {
  id: number;
  wallId: string;
  wallName: string;
  tierLabel: string;
  sends: number;
  flashes: number;
  /** When LOG was pressed: the wait for the server's answer counts from here. */
  startedAt: number;
  /** The server's answer, once it has one. Points and XP show only from it, never from the local prediction. */
  outcome?: LogOutcome;
  /** The logged climbs, so a counting send can offer the scout step. */
  scoutables?: Scoutable[];
  /** What this log did to the wall or area, predicted on the phone (log/takeLine). */
  takeLine?: string | null;
  /** A logged climb carries a bounty for you: "Bounty climb" stands, with no number, until the server answers. */
  bountyClimb?: boolean;
  /** Client ids of sends on climbs whose first ascent was still open: "First ascent!" if the server counts one. */
  firstAscents?: string[];
  /** Level and XP before this log, when the profile is loaded. */
  level?: { level: number; xp: number; xpToNext: number };
  /** The hardest graded climb in this log, as its grade reads ("V4"); null when none is graded. */
  topGrade?: string | null;
  /** Your hardest counting send before this log (a V number), or null with none yet. */
  hardestBefore?: number | null;
};

function CountUp({ to, prefix = '', run }: { to: number; prefix?: string; run: boolean }) {
  const [n, setN] = useState(run ? 0 : to);
  useEffect(() => {
    if (!run) return setN(to);
    const c = animate(0, to, { duration: 0.8, delay: 0.35, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [to, run]);
  return (
    <>
      {prefix}
      {n}
    </>
  );
}

/** One bounty the server paid: "Bounty! +50", the sealed reveal counting up, or "+10 bounty share". Reduced motion: the plain number. */
function BountyBeatLine({ beat, reduced }: { beat: BountyBeat; reduced: boolean }) {
  const { before, xp, after } = beatParts(beat);
  return (
    <motion.p
      data-tick-bounty={beat.kind}
      data-sealed={beat.sealed ? '' : undefined}
      initial={reduced ? false : { scale: 0.7, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', visualDuration: 0.35, bounce: 0.4, delay: reduced ? 0 : 0.3 }}
      className="origin-left text-[20px] leading-snug font-extrabold text-yours tabular-nums"
    >
      {before}
      <CountUp to={xp} run={!reduced && beat.sealed} />
      {after}
    </motion.p>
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

  // Grade first: it is what climbers chase. An ungraded log keeps the plain headline.
  // Once the server has answered, the count and the grade are of the sends it accepted, so a refused
  // send never lends its grade to the headline.
  const kept = run.outcome?.status === 'synced' && run.scoutables ? new Set(run.outcome.accepted.map((a) => a.clientId)) : null;
  const vOf = (grade: string) => (/^V\d+$/.test(grade) ? Number(grade.slice(1)) : -1);
  const keptTop = kept ? run.scoutables!.filter((c) => kept.has(c.clientId) && vOf(c.grade) >= 0).sort((a, b) => vOf(b.grade) - vOf(a.grade))[0] : undefined;
  const g = kept ? (keptTop?.grade ?? null) : run.topGrade;
  const count = kept ? kept.size : run.sends;
  const allFlash = run.flashes === run.sends;
  const headline =
    view.kind === 'failed' || count === 0
      ? 'Not saved'
      : count === 1
        ? g
          ? `${g} ${allFlash ? 'flashed' : 'sent'}`
          : allFlash
            ? 'Flashed it!'
            : 'Climb logged!'
        : g
          ? `${count} climbs, hardest ${g}`
          : allFlash
            ? 'All flashed!'
            : 'Climbs logged!';
  const subline = [run.wallName, count > 1 && allFlash && 'all flashed', run.flashes > 0 && !allFlash && `${run.flashes} flash${run.flashes > 1 ? 'es' : ''}`]
    .filter(Boolean)
    .join(', ');
  // "New hardest" waits for the server's own grade to move: a send that did not count never claims it.
  const me = useMe().data;
  const hardestNow = me?.grade.hardest ?? null;
  const newHardest = synced && run.hardestBefore != null && hardestNow !== null && hardestNow > run.hardestBefore ? hardestNow : null;
  // The next person on your league floor, from a board fetched after this log; else the level bar below.
  const nameFor = useNameFor();
  const league = useLeague(null, 'this');
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  useEffect(() => {
    if (run.outcome?.status === 'synced') setSyncedAt((t) => t ?? Date.now());
  }, [run.outcome]);
  const board = synced && syncedAt !== null && !league.isFetching && league.dataUpdatedAt >= syncedAt ? league.data : undefined;
  const myRow = board && me ? board.rows.find((r) => r.userId === me.id) : undefined;
  const ahead = myRow ? board!.rows.find((r) => r.rank === myRow.rank - 1) : undefined;
  const passLine = myRow && ahead ? `${ahead.veks - myRow.veks + 1} XP to pass ${nameFor(ahead.userId, ahead.displayName)}` : myRow && myRow.rank === 1 && board!.rows.length > 1 ? 'Top of the floor this week' : null;
  const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
  const material = board ? materialOf(divisionMeta(board.floor)) : null;
  const lvl = run.level;
  const xp = synced?.xp ?? 0;
  const before = lvl ? Math.min(1, lvl.xp / Math.max(1, lvl.xp + lvl.xpToNext)) : 0;
  const after = lvl ? Math.min(1, (lvl.xp + xp) / Math.max(1, lvl.xp + lvl.xpToNext)) : 0;
  const [scoutClosed, setScoutClosed] = useState(false);
  const target = !scoutClosed && run.outcome?.status === 'synced' && run.scoutables ? scoutTarget(run.outcome.accepted, run.scoutables) : null;
  const levelUp = lvl ? xp >= lvl.xpToNext : false;

  // The layer keeps the map behind from taking taps; the map shows through above the sheet. On phones the
  // sheet is at least the piece sheet's height and grows up to the header when the scout step needs the room.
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
      className="absolute inset-x-0 bottom-0 flex max-h-[calc(100dvh-3.5rem)] min-h-[60dvh] flex-col border-t border-hair-strong bg-tile px-4 pt-4 pb-[max(env(safe-area-inset-bottom),1rem)] lg:top-14 lg:left-auto lg:max-h-none lg:w-[440px] lg:border-t-0 lg:border-l lg:px-6 lg:pt-6"
    >
      <div className="flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto pb-4">
        <div className="flex items-center gap-3">
          <motion.div
            aria-hidden="true"
            initial={reduced ? false : { scale: 0.3, rotate: -12, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', visualDuration: 0.45, bounce: 0.5 }}
            className="size-14 shrink-0"
            data-tick-badge
          >
            <img src="/assets/sprites/vekt_marks/ticks_offset_twin.svg" alt="" className="size-full" draggable={false} />
          </motion.div>
          <div className="min-w-0">
            <h2 id={titleId} className="text-[28px] leading-[1.15] font-extrabold tracking-[-0.01em] text-yours">
              {headline}
            </h2>
            <p className="text-[15px] leading-[1.4] text-fg-muted">
              {subline}
              {(view.kind === 'queued' || synced) && (
                <>
                  {', '}
                  <span data-tick-tile="Climbs" className="tabular-nums">
                    {synced ? synced.climbs : run.sends} {(synced ? synced.climbs : run.sends) === 1 ? 'climb' : 'climbs'}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {newHardest !== null && (
          <motion.p data-tick-grade initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="text-[18px] leading-snug font-bold text-yours">
            New hardest: V{newHardest}
          </motion.p>
        )}

        {run.takeLine && showsTakeLine(view) && (
          <motion.p
            data-tick-take
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduced ? 0.15 : 0.25, delay: reduced ? 0 : 0.2 }}
            className="text-[18px] leading-snug font-semibold text-fg"
          >
            {run.takeLine}
          </motion.p>
        )}

        {synced?.firstAscent && (
          <p data-tick-fa className="text-[18px] leading-snug font-bold text-yours">
            First ascent!
          </p>
        )}
        {run.bountyClimb && showsBountyClimb(view) && (
          <p data-tick-bounty="climb" className="text-[16px] font-semibold text-fg">
            Bounty climb
          </p>
        )}
        {synced?.bounties?.map((beat, i) => <BountyBeatLine key={i} beat={beat} reduced={reduced} />)}

        {view.kind === 'saving' && (
          <p data-tick-status="saving" role="status" className="h-[74px] pt-6 text-[16px] text-fg-muted">
            Saving…
          </p>
        )}
        {view.kind === 'failed' && (
          <p data-tick-status="failed" className="text-[16px] text-fg-muted">
            This didn’t save. Check the wall sheet and tap them again.
          </p>
        )}
        {/* The pay: one slab cut like the division cards, the XP counting up beside the level it feeds.
            The bar's gold part is what this log added. One score name, XP (owner, 2026-11-28). */}
        {(view.kind === 'queued' || synced) && (
          <div data-tick-tiles className="flex w-full items-stretch gap-4 empty:hidden">
            {synced?.xp != null && (
              <motion.div
                initial={reduced ? false : { scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', visualDuration: 0.3, bounce: 0.35, delay: 0.2 }}
                className="shrink-0 p-[2px]"
                style={{ clipPath: tagClip(12), background: '#E0A800' }}
              >
                <p className="flex h-full items-baseline gap-1.5 bg-tile px-4 py-2" style={{ clipPath: tagClip(11), color: 'var(--gold-text)' }}>
                  <span data-tick-tile="XP" className="text-[34px] leading-none font-extrabold tabular-nums">
                    <CountUp to={synced.xp} prefix="+" run={!reduced} />
                  </span>
                  <span className="text-[15px] font-bold">XP</span>
                </p>
              </motion.div>
            )}
            {lvl && synced?.xp != null && (
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5" data-tick-level>
                <div className="flex items-baseline justify-between gap-2 text-[15px] font-bold">
                  <span>Level {levelUp ? lvl.level + 1 : lvl.level}</span>
                  <span className="truncate text-[13px] font-medium text-fg-muted tabular-nums">{levelUp ? 'Level up!' : `${Math.max(0, lvl.xpToNext - xp)} XP to next`}</span>
                </div>
                <div className="relative h-3 w-full overflow-hidden bg-hair" style={{ clipPath: tagClip(4) }}>
                  <div className="absolute inset-y-0 left-0 bg-indigo" style={{ width: `${before * 100}%` }} />
                  <motion.div
                    className="absolute inset-y-0 origin-left"
                    style={{ left: `${before * 100}%`, width: `${Math.max(0, after - before) * 100}%`, background: '#E0A800' }}
                    initial={{ scaleX: reduced ? 1 : 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.25, delay: 0.7, ease: 'easeOut' }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {view.kind === 'queued' && (
          <p data-tick-status="queued" className="text-[16px] text-fg-muted">
            Saved, counts once synced.
          </p>
        )}
        {synced?.note && (
          <p data-tick-note className="text-[16px] text-fg-muted">
            {synced.note}
          </p>
        )}

        {/* Where you stand on your league floor, on a chip cut from that division's material. */}
        {myRow && board && material && (
          <motion.div data-tick-division initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="flex items-center gap-3">
            <span className="shrink-0 p-[2px]" style={{ clipPath: tagClip(10), background: material.rim }}>
              <span className="flex items-center gap-2 py-1 pr-3 pl-2 text-[15px] font-bold" style={{ clipPath: tagClip(9), background: material.face, color: material.ink }}>
                <DivisionCrest floor={board.floor} size={26} animated={false} />
                {ordinal(myRow.rank)} in {board.floors[board.floor] ?? 'your floor'}
              </span>
            </span>
            {passLine && (
              <p data-tick-pass className="min-w-0 text-[15px] font-semibold tabular-nums">
                {passLine}
              </p>
            )}
          </motion.div>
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
