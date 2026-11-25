import type { GymClimb, GymPayload, GymWall, LayerStateDTO } from '@vekt/shared';
import { DEFAULT_CONFIG } from '@vekt/engine';
import { motion, useDragControls, useReducedMotion } from 'motion/react';
import { Link } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState } from 'react';
import { nextChipState, type ChipState } from '../design/Chip';
import { pressFeedback } from '../design/haptics';
import { Icon } from '../design/icons';
import { predictPoints } from '../log/Payoff';
import type { TickRun } from '../log/TickMoment';
import { useLogQueue, type LogOutcome } from '../log/useLogQueue';
import { NameIt } from '../profile/NameIt';
import { useProfile } from '../profile/useProfile';
import { useMe } from '../session';
import { layerMood, type Box, type TierName } from './model';
import { useRecaps } from './useRecaps';

export const PANEL_W = 440;
export const SHEET_FRAC = 0.62;
const WIDE = '(min-width: 1024px)';
const isWide = () => typeof window !== 'undefined' && window.matchMedia(WIDE).matches;

/** Where the sheet sits over a map of `size`: right panel on desktop, bottom sheet on phones. */
export function sheetRect([w, h]: [number, number]): Box {
  return isWide() ? [w - PANEL_W, 0, w, h] : [0, h * (1 - SHEET_FRAC), w, h];
}

/** The part of the map the sheet leaves visible (minus the tier selector strip). */
export function freeRect([w, h]: [number, number]): Box {
  return isWide() ? [0, 64, w - PANEL_W, h - 40] : [0, 64, w, h * (1 - SHEET_FRAC)];
}

export function useWide() {
  const [wide, setWide] = useState(isWide);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

type Props = {
  wall: GymWall;
  climbs: GymClimb[];
  tier: TierName;
  inTier: (c: GymClimb) => boolean;
  layer: LayerStateDTO | undefined;
  bands: GymPayload['gym']['config']['tierBands'];
  onClose: () => void;
  /** LOG pressed: show the tick moment for this log (the map payoff plays after Continue). */
  onLogged: (run: Omit<TickRun, 'id'>) => void;
};

const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const tierLabel = (t: TierName) => t.charAt(0) + t.slice(1).toLowerCase();

/** One-line state of this tier's territory on the wall. */
function controlText(wall: GymWall, layer: LayerStateDTO | undefined): string {
  if (wall.setStatus === 'stripped') return 'Stripped for a new set';
  if (wall.setStatus === 'fresh') return `Fresh set: ${wall.freshProgress} of ${wall.freshTarget ?? '?'} sends to open it`;
  if (!layer) return 'No one holds it yet';
  const mood = layerMood(layer).toLowerCase();
  return `${Math.round(layer.heldPct * 100)}% held · ${mood}${layer.unitKind === 'region' ? ' · pooled with its area' : ''}`;
}

/**
 * The wall sheet: name, set date, this tier's control as dither density, the holder,
 * the climbs left to right as chips, and the action dock. Chips cycle idle → sent → flash;
 * LOG queues the marked sends, plays the payoff and syncs. Signed-out players get a way in.
 */
export function WallSheet({ wall, climbs, tier, inTier, layer, bands, onClose, onLogged }: Props) {
  const wide = useWide();
  const reduced = useReducedMotion() ?? false;
  const drag = useDragControls();
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const off = wide ? { x: '100%' } : { y: '100%' };
  const motionProps = reduced
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.15, ease: 'linear' as const },
      }
    : {
        initial: off,
        animate: { x: 0, y: 0 },
        exit: { ...off, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] as const } },
        transition: { type: 'spring' as const, visualDuration: 0.28, bounce: 0.12 },
      };

  return (
    <motion.section
      role="dialog"
      // Phones: the sheet owns the screen and the map behind it is inert. Desktop: a side
      // panel next to a live map, so not modal.
      aria-modal={!wide}
      aria-labelledby={titleId}
      {...motionProps}
      drag={!wide && !reduced ? 'y' : false}
      dragListener={false}
      dragControls={drag}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.7 }}
      onDragEnd={(_, info) => (info.offset.y > 90 || info.velocity.y > 600) && onClose()}
      className={[
        'absolute inset-x-0 bottom-0 z-10 flex flex-col border-t border-fg bg-bg',
        'h-[62%] lg:inset-y-0 lg:right-0 lg:left-auto lg:h-auto lg:w-[440px] lg:border-t-0 lg:border-l',
      ].join(' ')}
    >
      {/* Keyed by wall: switching walls starts with fresh chip marks and refocuses the name. */}
      <SheetContent
        key={wall.id}
        wall={wall}
        climbs={climbs}
        tier={tier}
        inTier={inTier}
        layer={layer}
        bands={bands}
        onClose={onClose}
        onLogged={onLogged}
        titleId={titleId}
        onDragStart={(e) => !wide && drag.start(e)}
      />
    </motion.section>
  );
}

/** Signed out or profile not done: the way in, in place of the log button. */
function SignInNote({ signedIn }: { signedIn: boolean }) {
  return (
    <Link
      to="/onboarding"
      className="vekt-press flex h-14 w-full items-center justify-center rounded-2xl border-2 border-indigo text-[17px] font-bold text-indigo"
    >
      {signedIn ? 'Finish your profile to log' : 'Sign in to log'}
    </Link>
  );
}

/** The last LOG from this sheet: points (predicted, then the server's), and how it stands. */
type LogResult = { sends: number; points: number; state: 'syncing' | 'queued' | 'saved' | 'failed'; outcome?: LogOutcome };

const STATE_TEXT: Record<LogResult['state'], string> = {
  syncing: 'Saving…',
  queued: 'Saved on this phone, syncs when you’re online',
  saved: 'Saved',
  failed: 'Not saved',
};

/** Why some of this LOG earned no territory, in the system's voice. */
function notices(r: LogResult): { code: string; text: string }[] {
  if (r.state === 'failed') {
    return [
      {
        code: 'Not saved',
        text: 'This browser can’t keep sends offline and the server didn’t answer. Tap them again and retry.',
      },
    ];
  }
  if (r.outcome?.status !== 'synced') return [];
  const { accepted, rejected } = r.outcome;
  const out: { code: string; text: string }[] = [];
  if (accepted.some((a) => a.reason === 'unverified')) {
    out.push({ code: 'No territory: location', text: 'Saved to your history, but no territory: your phone didn’t confirm you’re at the gym.' });
  }
  if (accepted.some((a) => a.reason === 'outside_hours')) {
    out.push({ code: 'No territory: outside hours', text: 'Saved to your history, but no territory: it only counts while the gym is open.' });
  }
  if (accepted.some((a) => a.reason === 'held')) {
    out.push({ code: 'Counts in 24 hours', text: 'Saved. A send this far above your tier waits a day before it takes territory.' });
  }
  if (rejected.some((x) => x.reason === 'set_ended_before_tap')) {
    out.push({ code: 'New set', text: 'This wall was reset before these sends were tapped, so they weren’t saved.' });
  }
  return out;
}

function SheetContent({
  wall,
  climbs,
  tier,
  inTier,
  layer,
  bands,
  onClose,
  onLogged,
  titleId,
  onDragStart,
}: Props & { titleId: string; onDragStart: (e: React.PointerEvent) => void }) {
  const [marks, setMarks] = useState<Record<string, ChipState>>({});
  const [result, setResult] = useState<LogResult | null>(null);
  const me = useMe();
  const { log } = useLogQueue();
  const canLog = me.data?.profileComplete === true;
  const recap = useRecaps(canLog).data?.recaps.find((r) => r.wallId === wall.id);
  const features = climbs.filter((c) => c.isFeature);
  const profile = useProfile(canLog);
  const faRights = new Set(profile.data?.faRights.map((r) => r.climbId));

  async function onLog() {
    const picks = climbs
      .filter((c) => (marks[c.id] ?? 'idle') !== 'idle')
      .map((climb) => ({ climb, isFlash: marks[climb.id] === 'flash' }));
    if (picks.length === 0 || !me.data) return;
    const tappedAt = Date.now();
    // Payoff first, from the local engine pass: nothing waits on GPS or the network.
    const points = predictPoints(picks, me.data.tier.tier, bands);
    const p = profile.data;
    onLogged({
      wallId: wall.id,
      wallName: wall.name,
      tierLabel: tierLabel(tier),
      sends: picks.length,
      flashes: picks.filter((x) => x.isFlash).length,
      points,
      xp: picks.length * DEFAULT_CONFIG.xpPerSend,
      level: p ? { level: p.level, xp: p.xp, xpToNext: p.xpToNext } : undefined,
    });
    setMarks({});
    setResult({ sends: picks.length, points, state: 'syncing' });

    // Saved to the queue at once; the position is asked for after and patched in.
    const outcome: LogOutcome = await log(
      picks.map(({ climb, isFlash }) => ({ clientId: crypto.randomUUID(), climbId: climb.id, isFlash, isRepeat: false, tappedAt })),
    ).catch(() => ({ status: 'failed' }) as const);
    setResult(
      outcome.status === 'synced'
        ? // The server's number replaces the prediction, quietly.
          { sends: picks.length, points: outcome.accepted.reduce((s, a) => s + a.points, 0), state: 'saved', outcome }
        : { sends: picks.length, points, state: outcome.status, outcome },
    );
  }
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const picked = Object.values(marks).filter((s) => s !== 'idle').length;
  const tierCount = climbs.filter(inTier).length;

  return (
    <>
      <header className="shrink-0 touch-none px-4 pt-2 pb-3 lg:touch-auto lg:px-6 lg:pt-5" onPointerDown={onDragStart}>
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-hair-strong lg:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 ref={heading} id={titleId} tabIndex={-1} className="truncate text-[24px] leading-tight font-extrabold outline-none">
              {wall.name}
            </h2>
            <p className="mt-0.5 text-[14px] text-fg-muted">
              {wall.setStartedAt ? `Set ${fmtDate(wall.setStartedAt)}` : 'No set'} · {climbs.length} climbs · {tierCount} in{' '}
              {tierLabel(tier)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close wall"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onClose}
            className="vekt-press -mt-1 -mr-1 grid size-10 shrink-0 place-items-center rounded-full bg-hair text-fg"
          >
            <Icon name="close" className="size-5" fillOpacity={0} />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 lg:px-6">
        <section aria-label="Leaderboard" className="border-t border-hair pt-3">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[15px] font-bold">{tierLabel(tier)} leaderboard</h3>
            <p data-control className="text-right text-[13px] text-fg-muted">
              {controlText(wall, layer)}
            </p>
          </div>
          {layer && layer.standings.length > 0 ? (
            <ol aria-label="Standings" data-standings className="mt-2 flex flex-col">
              {layer.standings.slice(0, 5).map((s, i) => {
                const mine = s.userId === me.data?.id;
                return (
                  <li key={s.userId} className={`flex items-center gap-3 rounded-lg px-1 py-2 ${mine ? 'bg-indigo/8' : ''}`}>
                    <span className="w-5 text-center text-[14px] font-bold tabular-nums text-fg-muted">{i + 1}</span>
                    <span className={`min-w-0 flex-1 truncate text-[15px] ${mine ? 'font-bold text-indigo' : ''}`}>
                      {s.displayName || 'Climber'}
                      {i === 0 && <span className="ml-2 text-[12px] font-bold text-indigo">Holds it</span>}
                    </span>
                    <span className="text-[15px] font-bold tabular-nums">{Math.round(s.live)}</span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="mt-1 text-[14px] text-fg-muted">Log a climb here to get on the board.</p>
          )}
        </section>

        <section aria-label="Climbs" className="mt-4 border-t border-hair pt-3">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[15px] font-bold">Climbs</h3>
            <p className="text-[13px] text-fg-muted">Tap once to send, twice to flash</p>
          </div>
          <ol aria-label="Climbs, left to right on the wall" className="mt-1 flex flex-col">
            {climbs.map((c) => (
              <li key={c.id} data-chip-grade>
                <ClimbRow
                  climb={c}
                  dim={!inTier(c)}
                  state={marks[c.id] ?? 'idle'}
                  onToggle={(next) => setMarks((m) => ({ ...m, [c.id]: next }))}
                />
              </li>
            ))}
          </ol>
          {climbs.length === 0 && <p className="mt-2 text-[14px] text-fg-muted">No climbs on this wall right now.</p>}
        </section>

        {features.length > 0 && (
          <section aria-label="Features" data-features className="mt-4 border-t border-hair pt-3">
            <h3 className="text-[15px] font-bold">First ascents</h3>
            <ul className="mt-1 flex flex-col gap-2">
              {features.map((c) => (
                <li key={c.id} data-feature className="flex flex-col gap-2">
                  <div className="flex justify-between gap-3 text-[15px]">
                    <span className="font-bold">{c.grade}</span>
                    <span className={c.faName ? '' : 'text-fg-muted'}>
                      {c.faName ? c.faName : faRights.has(c.id) ? 'Yours to name' : 'Open'}
                    </span>
                  </div>
                  {!c.faName && faRights.has(c.id) && <NameIt climbId={c.id} label={`${wall.name} ${c.grade}`} />}
                </li>
              ))}
            </ul>
          </section>
        )}
        {recap && (
          <a
            href={`/api/recap/${encodeURIComponent(recap.setId)}`}
            download={`vekt-recap-${recap.setId}.svg`}
            data-recap-link
            className="vekt-press mt-4 flex min-h-11 items-center justify-between rounded-xl border border-hair-strong px-4 text-[15px] font-bold"
          >
            Last set’s recap <span className="font-normal text-fg-muted">{fmtDate(recap.endedAt)}</span>
          </a>
        )}
      </div>

      {result && notices(result).length > 0 && (
        <div role="status" data-log-notice className="shrink-0 border-t border-hair px-4 py-3 lg:px-6">
          {notices(result).map((n) => (
            <p key={n.code} className="max-w-[48ch] text-[13px] leading-[1.4] [&+&]:mt-1.5">
              <span className="font-bold">{n.code}.</span> {n.text}
            </p>
          ))}
        </div>
      )}
      <footer className="flex shrink-0 flex-col gap-2 border-t border-hair px-4 py-3 lg:px-6 lg:py-4">
        {result && (
          <p data-log-result aria-live="polite" className="text-center text-[13px] text-fg-muted">
            <span className="font-bold text-fg tabular-nums">+{result.points} points</span> · {STATE_TEXT[result.state]}
          </p>
        )}
        {me.isPending ? null : !canLog ? (
          <SignInNote signedIn={Boolean(me.data)} />
        ) : (
          <button
            type="button"
            data-log
            disabled={picked === 0}
            onPointerDown={() => picked > 0 && pressFeedback('commit')}
            onClick={() => picked > 0 && void onLog()}
            className={[
              'vekt-press h-14 w-full rounded-2xl text-[17px] font-bold',
              picked > 0
                ? 'bg-indigo text-white shadow-[0_4px_0_0_#4B00AD] active:translate-y-1 active:shadow-none'
                : 'cursor-not-allowed bg-hair text-fg-muted',
            ].join(' ')}
          >
            {picked === 0 ? 'Select what you sent' : `Log ${picked} climb${picked > 1 ? 's' : ''}`}
          </button>
        )}
      </footer>
    </>
  );
}

const SPOKEN: Record<ChipState, string> = { idle: 'not sent', sent: 'sent', flash: 'flash' };

/** One climb as a row: hold colour, grade, and a tick that cycles not sent → sent → flash. */
function ClimbRow({ climb, dim, state, onToggle }: { climb: GymClimb; dim: boolean; state: ChipState; onToggle: (next: ChipState) => void }) {
  const ungraded = climb.gradeNumeric === null;
  return (
    <button
      type="button"
      data-state={state}
      aria-label={`${climb.grade}${ungraded ? ', ungraded' : ''}, ${SPOKEN[state]}`}
      onPointerDown={() => pressFeedback('tick')}
      onClick={() => onToggle(nextChipState(state))}
      className={`vekt-press flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left ${dim ? 'opacity-50' : ''}`}
    >
      <span aria-hidden="true" className="size-7 shrink-0 rounded-md border border-hair-strong" style={{ background: climb.holdColor }} />
      <span className="flex-1 text-[17px] font-bold">{climb.grade}</span>
      {state === 'idle' ? (
        <span aria-hidden="true" className="size-7 rounded-full border-2 border-hair-strong" />
      ) : (
        <span aria-hidden="true" className="flex items-center gap-1.5 text-[14px] font-bold text-indigo">
          {state === 'flash' ? 'Flash' : 'Sent'}
          <span className="grid size-7 place-items-center rounded-full bg-indigo text-white">
            <Icon name={state === 'flash' ? 'flash' : 'check'} className="size-4" fillOpacity={0} />
          </span>
        </span>
      )}
    </button>
  );
}
