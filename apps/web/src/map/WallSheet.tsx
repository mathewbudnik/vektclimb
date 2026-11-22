import type { GymClimb, GymPayload, GymWall, LayerStateDTO } from '@vekt/shared';
import { motion, useDragControls, useReducedMotion } from 'motion/react';
import { Link } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState } from 'react';
import { Chip, type ChipState } from '../design/Chip';
import { LogButton } from '../design/LogButton';
import { ditherFill } from '../design/patterns';
import { predictPoints } from '../log/Payoff';
import { useLogQueue, type LogOutcome } from '../log/useLogQueue';
import { NameIt } from '../profile/NameIt';
import { useProfile } from '../profile/useProfile';
import { useMe } from '../session';
import { initials, layerMood, type Box, type TierName } from './model';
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
  /** LOG pressed: play the payoff on this wall with the locally predicted points. */
  onPayoff: (wallId: string, points: number) => void;
};

const fmtDate = (ms: number) =>
  new Date(ms)
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .toUpperCase();

/** One-line state for the control bar. */
function controlText(wall: GymWall, layer: LayerStateDTO | undefined): string {
  if (wall.setStatus === 'stripped') return 'STRIPPED';
  if (wall.setStatus === 'fresh') return `FRESH SET ${wall.freshProgress}/${wall.freshTarget ?? '—'}`;
  if (!layer) return 'NO HOLDER YET';
  return `${Math.round(layer.heldPct * 100)}% ${layerMood(layer)}${layer.unitKind === 'region' ? ' // POOLED' : ''}`;
}

/** The control strip's fills, bottom to top: contested lays vermilion under the cobalt. */
function controlFills(wall: GymWall, layer: LayerStateDTO | undefined): string[] {
  if (wall.setStatus === 'fresh') return [ditherFill('ink', 0.25)];
  if (!layer) return [];
  const mood = layerMood(layer);
  const cobalt = ditherFill('cobalt', mood === 'FADING' ? layer.heldPct * 0.5 : layer.heldPct);
  return mood === 'CONTESTED' ? [ditherFill('vermilion', 1), cobalt] : [cobalt];
}

/**
 * The wall sheet: name, set date, this tier's control as dither density, the holder,
 * the climbs left to right as chips, and the action dock. Chips cycle idle → sent → flash;
 * LOG queues the marked sends, plays the payoff and syncs. Signed-out players get a way in.
 */
export function WallSheet({ wall, climbs, tier, inTier, layer, bands, onClose, onPayoff }: Props) {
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
        onPayoff={onPayoff}
        titleId={titleId}
        onDragStart={(e) => !wide && drag.start(e)}
      />
    </motion.section>
  );
}

/** Signed out or profile not done: the way in, beside a disabled LOG. */
function SignInNote({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Link
        to="/onboarding"
        className="vekt-press vekt-display inline-flex h-11 items-center border border-fg px-4 text-[15px] tracking-[0.04em]"
      >
        {signedIn ? 'FINISH PROFILE TO LOG' : 'SIGN IN TO LOG'}
      </Link>
      <p className="text-[13px] leading-[1.35] text-fg-muted">Taps here aren’t saved yet.</p>
    </div>
  );
}

/** The last LOG from this sheet: points (predicted, then the server's), and how it stands. */
type LogResult = { sends: number; points: number; state: 'syncing' | 'queued' | 'saved' | 'failed'; outcome?: LogOutcome };

const STATE_TEXT: Record<LogResult['state'], string> = {
  syncing: 'SYNCING',
  queued: 'QUEUED',
  saved: 'SAVED',
  failed: 'NOT SAVED',
};

/** Why some of this LOG earned no territory, in the system's voice. */
function notices(r: LogResult): { code: string; text: string }[] {
  if (r.state === 'failed') {
    return [
      {
        code: 'NOT SAVED // NO OFFLINE STORAGE',
        text: 'This browser can’t keep sends offline and the server didn’t answer. Tap them again and retry.',
      },
    ];
  }
  if (r.outcome?.status !== 'synced') return [];
  const { accepted, rejected } = r.outcome;
  const out: { code: string; text: string }[] = [];
  if (accepted.some((a) => a.reason === 'unverified')) {
    out.push({ code: 'UNVERIFIED // LOCATION', text: 'Saved to your history, but no territory: your phone didn’t confirm you’re at the gym.' });
  }
  if (accepted.some((a) => a.reason === 'outside_hours')) {
    out.push({ code: 'OUTSIDE HOURS', text: 'Saved to your history, but no territory: it only counts while the gym is open.' });
  }
  if (accepted.some((a) => a.reason === 'held')) {
    out.push({ code: 'HELD // COUNTS IN 24H', text: 'Saved. A send this far above your tier waits a day before it takes territory.' });
  }
  if (rejected.some((x) => x.reason === 'set_ended_before_tap')) {
    out.push({ code: 'NEW SET', text: 'This wall was reset before these sends were tapped, so they weren’t saved.' });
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
  onPayoff,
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
  const faRights = new Set(useProfile(canLog).data?.faRights.map((r) => r.climbId));

  async function onLog() {
    const picks = climbs
      .filter((c) => (marks[c.id] ?? 'idle') !== 'idle')
      .map((climb) => ({ climb, isFlash: marks[climb.id] === 'flash' }));
    if (picks.length === 0 || !me.data) return;
    const tappedAt = Date.now();
    // Payoff first, from the local engine pass: nothing waits on GPS or the network.
    const points = predictPoints(picks, me.data.tier.tier, bands);
    onPayoff(wall.id, points);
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
      <header
        className="shrink-0 touch-none px-4 pt-2 pb-3 lg:touch-auto lg:px-6 lg:pt-6"
        onPointerDown={onDragStart}
      >
        <div aria-hidden="true" className="mx-auto mb-2 h-1 w-10 bg-hair-strong lg:hidden" />
        <div className="flex items-start justify-between gap-3">
          <h2 ref={heading} id={titleId} tabIndex={-1} className="vekt-display text-[44px] uppercase outline-none lg:text-[72px]">
            {wall.name}
          </h2>
          <button
            type="button"
            aria-label="Close wall"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onClose}
            className="vekt-press -mt-1 -mr-2 grid size-11 shrink-0 place-items-center text-fg"
          >
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
              <path d="M1 1l14 14M15 1L1 15" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        </div>
        <p className="vekt-mono mt-2 text-[12px] tracking-[0.04em] text-fg-muted">
          {wall.setStartedAt ? `SET ${fmtDate(wall.setStartedAt)}` : 'NO SET'} // {String(climbs.length).padStart(2, '0')}{' '}
          CLIMBS // {String(tierCount).padStart(2, '0')} {tier}
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 lg:px-6">
        <div className="grid grid-cols-[1fr_auto] items-end gap-x-3 gap-y-1.5 border-t border-hair pt-3">
          <p className="vekt-mono text-[11px] tracking-[0.06em]">{tier} // CONTROL</p>
          <p className="vekt-mono text-right text-[11px] tracking-[0.06em]">{controlText(wall, layer)}</p>
          <svg className="h-5 w-full border border-fg" aria-hidden="true" preserveAspectRatio="none" data-control-strip>
            {controlFills(wall, layer).map((fill, i) => (
              <rect key={i} width="100%" height="100%" fill={fill} />
            ))}
          </svg>
          <span
            title={layer?.holder?.displayName ?? 'Holder'}
            data-holder
            className="vekt-mono grid h-5 min-w-10 place-items-center border border-fg px-1 text-[11px]"
          >
            {initials(layer?.holder?.displayName)}
          </span>
          {layer && layer.standings.length > 0 && (
            <ol aria-label="Standings" data-standings className="vekt-mono col-span-2 mt-1 grid gap-0.5 text-[11px] tracking-[0.04em]">
              {layer.standings.slice(0, 5).map((s, i) => (
                <li key={s.userId} className="flex justify-between gap-3">
                  <span className="truncate">
                    {String(i + 1).padStart(2, '0')} {s.displayName.toUpperCase() || '—'}
                  </span>
                  <span className="text-fg-muted">{Math.round(s.live)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <ol aria-label="Climbs, left to right on the wall" className="mt-4 flex flex-wrap gap-2">
          {climbs.map((c) => (
            <li key={c.id} data-chip-grade>
              <Chip
                grade={c.grade}
                color={c.holdColor}
                ungraded={c.gradeNumeric === null}
                state={marks[c.id] ?? 'idle'}
                onToggle={(next) => setMarks((m) => ({ ...m, [c.id]: next }))}
              />
            </li>
          ))}
        </ol>
        {climbs.length === 0 && (
          <p className="mt-4 max-w-[34ch] text-[15px] leading-[1.4]">No climbs on this wall right now.</p>
        )}
        {features.length > 0 && (
          <ul aria-label="Features" data-features className="vekt-mono mt-4 grid gap-1 border-t border-hair pt-3 text-[11px] tracking-[0.06em]">
            {features.map((c) => (
              <li key={c.id} data-feature className="flex flex-col gap-2">
                <div className="flex justify-between gap-3">
                  <span>FEATURE // {c.grade}</span>
                  <span className={c.faName ? '' : 'text-fg-muted'}>
                    {c.faName ? `FA ${c.faName.toUpperCase()}` : faRights.has(c.id) ? 'FA YOURS' : 'FA OPEN'}
                  </span>
                </div>
                {!c.faName && faRights.has(c.id) && <NameIt climbId={c.id} label={`${wall.name} ${c.grade}`} />}
              </li>
            ))}
          </ul>
        )}
        {recap && (
          <a
            href={`/api/recap/${encodeURIComponent(recap.setId)}`}
            download={`vekt-recap-${recap.setId}.svg`}
            data-recap-link
            className="vekt-press vekt-mono mt-4 inline-flex min-h-11 items-center border border-fg px-4 text-[12px] tracking-[0.06em]"
          >
            RECAP // NEW SET {fmtDate(recap.endedAt)}
          </a>
        )}
      </div>

      {result && notices(result).length > 0 && (
        <div role="status" data-log-notice className="shrink-0 border-t border-hair px-4 py-3 lg:px-6">
          {notices(result).map((n) => (
            <div key={n.code} className="flex flex-col gap-0.5 [&+&]:mt-2">
              <p className="vekt-mono text-[11px] tracking-[0.06em]">{n.code}</p>
              <p className="max-w-[44ch] text-[13px] leading-[1.35]">{n.text}</p>
            </div>
          ))}
        </div>
      )}
      <footer className="flex shrink-0 items-center gap-4 border-t border-hair px-4 py-3 lg:px-6 lg:py-4">
        <LogButton count={picked} disabled={!canLog} onPress={onLog} />
        {me.isPending ? null : !canLog ? (
          <SignInNote signedIn={Boolean(me.data)} />
        ) : result ? (
          <p data-log-result aria-live="polite" className="vekt-mono flex flex-col gap-1 text-[13px] tracking-[0.04em]">
            <span className="text-[22px] leading-none font-medium tabular-nums">+{result.points}</span>
            <span className="text-fg-muted">
              {String(result.sends).padStart(2, '0')} SENT // {STATE_TEXT[result.state]}
            </span>
          </p>
        ) : (
          <p className="vekt-mono max-w-[24ch] text-[11px] leading-[1.5] tracking-[0.06em] text-fg-muted">
            TAP WHAT YOU SENT // TWICE = FLASH
          </p>
        )}
      </footer>
    </>
  );
}
