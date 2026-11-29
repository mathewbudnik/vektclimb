// The tick moment, modelled on Duolingo's lesson-complete screen: a badge, a headline, three
// stat tiles that pop in and count up, the level bar filling, and one Continue button. The
// badge is the green tick seal from the mark suite (vekt_marks/ticks_offset_twin).
import { animate, motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import type { ScoutResponse, StyleId } from '@vekt/shared';
import { SCOUT_CAP } from '@vekt/shared/scout';
import { useQueryClient } from '@tanstack/react-query';
import { haptic } from '../design/haptics';
import { PROFILE_KEY } from '../profile/useProfile';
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
      className="text-center text-[20px] leading-snug font-extrabold text-yours tabular-nums"
    >
      {before}
      <CountUp to={xp} run={!reduced && beat.sealed} />
      {after}
    </motion.p>
  );
}

function Tile({ label, color, labelColor = '#FFFFFF', textColor = color, children, index, still }: { label: string; color: string; labelColor?: string; textColor?: string; children: React.ReactNode; index: number; still: boolean }) {
  return (
    <motion.div
      data-tick-tile={label}
      initial={still ? false : { scale: 0.6, opacity: 0, y: 12 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: 'spring', visualDuration: 0.35, bounce: 0.4, delay: 0.25 + index * 0.12 }}
      className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border-2"
      style={{ borderColor: color }}
    >
      <p className="px-2 py-1 text-center text-[12px] font-bold" style={{ background: color, color: labelColor }}>
        {label}
      </p>
      <p className="flex h-14 items-center justify-center text-[24px] font-extrabold tabular-nums" style={{ color: textColor }}>
        {children}
      </p>
    </motion.div>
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

  const headline = view.kind === 'failed' ? 'Not saved' : run.flashes === run.sends ? (run.sends === 1 ? 'Flashed it!' : 'All flashed!') : run.sends === 1 ? 'Climb logged!' : 'Climbs logged!';
  const lvl = run.level;
  const xp = synced?.xp ?? 0;
  const before = lvl ? Math.min(1, lvl.xp / Math.max(1, lvl.xp + lvl.xpToNext)) : 0;
  const after = lvl ? Math.min(1, (lvl.xp + xp) / Math.max(1, lvl.xp + lvl.xpToNext)) : 0;
  const [scoutClosed, setScoutClosed] = useState(false);
  const target = !scoutClosed && run.outcome?.status === 'synced' && run.scoutables ? scoutTarget(run.outcome.accepted, run.scoutables) : null;
  const levelUp = lvl ? xp >= lvl.xpToNext : false;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-tick-moment={run.id}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      transition={{ duration: reduced ? 0.12 : 0.2 }}
      className="fixed inset-0 z-50 flex flex-col bg-tile px-5 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)]"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-[420px] flex-1 flex-col items-center gap-6 [@media(max-height:700px)]:gap-4 overflow-y-auto [&>:first-child]:mt-auto [&>:last-child]:mb-auto">
        <motion.div
          aria-hidden="true"
          initial={reduced ? false : { scale: 0.3, rotate: -12, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', visualDuration: 0.45, bounce: 0.5 }}
          className="size-36 [@media(max-height:700px)]:size-24"
          data-tick-badge
        >
          <img src="/assets/sprites/vekt_marks/ticks_offset_twin.svg" alt="" className="size-full" draggable={false} />
        </motion.div>

        <div className="flex flex-col items-center gap-1 text-center">
          <h2 id={titleId} className="text-[30px] leading-tight font-extrabold text-yours">
            {headline}
          </h2>
          <p className="text-[16px] text-fg-muted">
            {run.wallName} · {run.tierLabel}
            {run.flashes > 0 && run.flashes < run.sends ? ` · ${run.flashes} flash${run.flashes > 1 ? 'es' : ''}` : ''}
          </p>
        </div>

        {run.takeLine && showsTakeLine(view) && (
          <motion.p
            data-tick-take
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduced ? 0.15 : 0.25, delay: reduced ? 0 : 0.2 }}
            className="-mt-2 text-center text-[18px] leading-snug font-semibold text-fg"
          >
            {run.takeLine}
          </motion.p>
        )}

        {synced?.firstAscent && (
          <p data-tick-fa className="-mt-2 text-center text-[18px] leading-snug font-bold text-yours">
            First ascent!
          </p>
        )}
        {run.bountyClimb && showsBountyClimb(view) && (
          <p data-tick-bounty="climb" className="-mt-2 text-center text-[16px] font-semibold text-fg">
            Bounty climb
          </p>
        )}
        {synced?.bounties?.map((beat, i) => <BountyBeatLine key={i} beat={beat} reduced={reduced} />)}

        {view.kind === 'saving' && (
          <p data-tick-status="saving" role="status" className="h-[88px] pt-8 text-[16px] text-fg-muted">
            Saving…
          </p>
        )}
        {view.kind === 'failed' && (
          <p data-tick-status="failed" className="text-center text-[16px] text-fg-muted">
            This didn’t save. Check the wall sheet and tap them again.
          </p>
        )}
        {(view.kind === 'queued' || synced) && (
          <div className="flex w-full gap-3" data-tick-tiles>
            {/* One score name, XP (owner, 2026-11-28). What the log did to the wall is the take line above. */}
            {synced?.xp != null && (
              <Tile label="XP" color="#E0A800" labelColor="#171326" textColor="var(--gold-text)" index={1} still={reduced}>
                <CountUp to={synced.xp} prefix="+" run={!reduced} />
              </Tile>
            )}
            <Tile label="Climbs" color="var(--fg)" labelColor="var(--bg)" index={2} still={reduced}>
              <CountUp to={synced ? synced.climbs : run.sends} run={!reduced} />
            </Tile>
          </div>
        )}
        {view.kind === 'queued' && (
          <p data-tick-status="queued" className="text-center text-[16px] text-fg-muted">
            Saved, counts once synced.
          </p>
        )}
        {synced?.note && (
          <p data-tick-note className="text-center text-[16px] text-fg-muted">
            {synced.note}
          </p>
        )}

        {lvl && synced?.xp != null && (
          <div className="flex w-full flex-col gap-2" data-tick-level>
            <div className="flex justify-between text-[14px] font-bold">
              <span>Level {levelUp ? lvl.level + 1 : lvl.level}</span>
              <span className="text-fg-muted">{levelUp ? 'Level up!' : `${Math.max(0, lvl.xpToNext - xp)} XP to next`}</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-hair">
              <motion.div
                className="h-full rounded-full bg-indigo"
                initial={{ width: `${(reduced ? after : before) * 100}%` }}
                animate={{ width: `${after * 100}%` }}
                transition={{ duration: 0.7, delay: 0.7, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
          </div>
        )}

        {target && <ScoutStep key={target.climbId} target={target} onDone={() => setScoutClosed(true)} />}
      </div>

      <button
        ref={button}
        type="button"
        onClick={onContinue}
        className="vekt-press mx-auto h-14 w-full max-w-[420px] rounded-2xl bg-indigo text-[17px] font-bold text-white shadow-[0_4px_0_0_#4B00AD] active:translate-y-1 active:shadow-none"
      >
        Continue
      </button>
    </motion.div>
  );
}
