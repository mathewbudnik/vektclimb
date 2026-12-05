// The after-logging sheet's facts as label-and-value rows (owner, 2026-12-03; mock art/mockups/payoff-sheet.html,
// "Indigo only"): the head names the piece and what happened to it, a line lists the sends, then one hairline
// row per fact. Indigo is the only accent.
import { animate, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import type { MiniPhase } from '../helix/MiniHelix';
import type { TakeStatus } from './takeLine';

type Ease = [number, number, number, number];
const EASE_OUT: Ease = [0.16, 1, 0.3, 1];
// Close to the helix's even fill, easing only at the end, so the count and the helix land together.
const EASE_WITH_HELIX: Ease = [0.25, 0.5, 0.45, 1];

export function CountUp({ to, prefix = '', run, delay = 0.35, duration = 0.8, ease = EASE_OUT }: { to: number; prefix?: string; run: boolean; delay?: number; duration?: number; ease?: Ease }) {
  const [n, setN] = useState(run ? 0 : to);
  useEffect(() => {
    if (!run) return setN(to);
    const c = animate(0, to, { duration, delay, ease, onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [to, run, delay, duration, ease]);
  return (
    <>
      {prefix}
      {n}
    </>
  );
}

const LABEL = 'text-[11px] font-semibold tracking-[0.08em] text-fg-muted uppercase';
export const GAIN = 'text-right text-[20px] leading-none font-extrabold text-fg tabular-nums';
export const ASIDE = 'text-right text-[14px] text-fg-muted tabular-nums';

/** One fact: small label, bold value, an aside on the right (styled ASIDE or GAIN by the caller), a hairline above. */
export function Row({ label, value, aside, ...data }: { label: string; value?: ReactNode; aside?: ReactNode } & Record<`data-${string}`, string | undefined>) {
  return (
    <div {...data} className="grid grid-cols-[104px_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-hair py-3">
      <span data-tick-label className={`${LABEL} whitespace-nowrap`}>
        {label}
      </span>
      <span className="min-w-0 truncate text-[17px] font-extrabold tabular-nums">{value}</span>
      {aside ?? <span />}
    </div>
  );
}

export type HeadState = TakeStatus & { kind: 'take' | 'note' | 'failed' | 'counted' };

/** The status word leads (what the send did), the piece's name under it, then the detail. */
export function Head({ titleId, piece, head }: { titleId: string; piece: string; head: HeadState | null }) {
  return (
    <div data-tick-take={head?.kind === 'take' ? '' : undefined} className="flex flex-col gap-0.5">
      {head && (
        <span data-tick-status-word className="text-[13px] font-extrabold tracking-[0.12em] text-yours uppercase">
          {head.status}
        </span>
      )}
      <h2 id={titleId} className="min-w-0 truncate text-[22px] leading-[1.15] font-extrabold tracking-[-0.01em] text-fg">
        {piece}
      </h2>
      {head && (
        <p
          data-tick-detail
          data-tick-note={head.kind === 'note' ? '' : undefined}
          data-tick-status={head.kind === 'failed' ? 'failed' : undefined}
          className="text-[14px] leading-[1.4] text-fg-muted"
        >
          {head.detail}
        </p>
      )}
    </div>
  );
}

const SHOWN_SENDS = 6;

/** The grades in the order logged, each after its hold colour's dot (KAYA), a small F after a flash, the count on the right. */
export function SendsLine({ sends, count }: { sends: { grade: string; flash: boolean; hex?: string }[]; count: number }) {
  const more = sends.length - SHOWN_SENDS;
  return (
    <div className="flex items-baseline gap-3">
      <p className="flex min-w-0 flex-wrap gap-x-3.5 gap-y-1 text-[15px] font-semibold tabular-nums">
        {sends.slice(0, SHOWN_SENDS).map((s, i) => (
          <span key={i} className="inline-flex items-baseline gap-1.5">
            {s.hex && <span data-send-hold aria-hidden="true" className="size-2.5 shrink-0 self-center rounded-full ring-1 ring-hair-strong" style={{ background: s.hex }} />}
            {s.grade || 'Ungraded'}
            {s.flash && <span className="ml-0.5 align-super text-[10px] font-extrabold text-yours">F</span>}
          </span>
        ))}
        {more > 0 && <span className="text-fg-muted">+{more}</span>}
      </p>
      <span data-tick-tile="Climbs" className={`${LABEL} ml-auto shrink-0 tabular-nums`}>
        {count} {count === 1 ? 'send' : 'sends'}
      </span>
    </div>
  );
}

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

// 45° chamfered corners, the identity pass's cut (division cards).
const CHAMFER = 'polygon(10px 0, calc(100% - 10px) 0, 100% 10px, 100% calc(100% - 10px), calc(100% - 10px) 100%, 10px 100%, 0 calc(100% - 10px), 0 10px)';
// The spin's glow colour: the level-up tag wears it.
const SPARK = '#E5D849';

function Stat({ label, children, enter, ...data }: { label: string; children: ReactNode; enter: number | null } & Record<`data-${string}`, string | undefined>) {
  return (
    <div
      {...data}
      className="flex min-w-0 flex-col items-center gap-1 px-2 py-3"
      style={enter === null ? undefined : { animation: `vekt-card-in 220ms ease-out ${enter}ms both` }}
    >
      <span className={`${LABEL} whitespace-nowrap`}>{label}</span>
      <span className="text-[24px] leading-none font-extrabold text-fg tabular-nums">{children}</span>
    </div>
  );
}

type LevelAt = { level: number; next: number };

/**
 * The send's payoff, built around the mini helix (owner, 2026-12-04; Duolingo Lesson Complete, Gemini v2 send
 * mock): the helix centre stage on the page's halftone screen with an indigo halo, then three numbers: the XP
 * this log paid, the level, and the XP to the next one. The numbers move with the helix: XP counts up while it
 * fills (from the moment it starts to move), and on a level-up the level ticks over with a pop (and the yellow "Level up" tag lands) as it spins.
 * `helix` gets the phase callback so the numbers follow whatever the helix actually does.
 */
export function LevelHero({
  helix,
  before,
  after,
  levelUp,
  xp,
  run,
  reduced,
}: {
  helix: (onPhase: (phase: MiniPhase) => void) => ReactNode;
  before: LevelAt;
  after: LevelAt;
  levelUp: boolean;
  xp: number;
  run: boolean;
  reduced: boolean;
}) {
  const moving = run && !reduced;
  const [phase, setPhase] = useState<MiniPhase>(moving ? 'wait' : 'done');
  const landed = !levelUp || phase === 'spin' || phase === 'done';
  // XP counts from the moment the helix starts to move, across its fill (and spin).
  const counting = !moving || phase !== 'wait';
  const shown = landed ? after : before;
  const pop = moving && levelUp && landed;
  return (
    <section data-tick-hero="" className="flex flex-col pt-1 pb-2">
      <div className="relative grid place-items-center overflow-hidden bg-bg py-5" style={{ clipPath: CHAMFER }}>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(circle, var(--screen-page) 1.8px, transparent 2.2px)',
            backgroundSize: '11px 11px',
            maskImage: 'radial-gradient(closest-side, black 20%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(closest-side, black 20%, transparent 100%)',
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            background: 'radial-gradient(closest-side, color-mix(in oklch, var(--indigo) 24%, transparent), transparent 80%)',
            opacity: phase === 'spin' ? 1 : 0.75,
          }}
        />
        {levelUp && landed && (
          <motion.span
            data-tick-levelup=""
            initial={pop ? { opacity: 0, y: -6, scale: 0.9 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 520, damping: 26 }}
            className="absolute top-3 left-3 px-2.5 py-1 text-[11px] font-extrabold tracking-[0.12em] text-[#171326] uppercase"
            style={{ background: SPARK, clipPath: 'polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px)' }}
          >
            Level up
          </motion.span>
        )}
        <span className="relative">{helix(setPhase)}</span>
      </div>
      <div className="grid grid-cols-3 divide-x divide-hair">
        <Stat data-tick-tile="XP" label="XP" enter={moving ? 60 : null}>
          <span className="text-yours">{xp > 0 ? counting ? <CountUp to={xp} prefix="+" run={moving} delay={0} duration={levelUp ? 1.4 : 0.8} ease={EASE_WITH_HELIX} /> : '+0' : '0'}</span>
        </Stat>
        <Stat data-tick-level="" label="Level" enter={moving ? 120 : null}>
          <motion.span
            key={shown.level}
            className="inline-block"
            initial={pop ? { scale: 1.7, textShadow: `0 0 18px ${SPARK}` } : false}
            animate={pop ? { scale: 1, textShadow: '0 0 0px rgba(229, 216, 73, 0)' } : undefined}
            transition={{ type: 'spring', stiffness: 380, damping: 18 }}
          >
            {shown.level}
          </motion.span>
        </Stat>
        <Stat data-tick-next="" label={`To ${shown.level + 1}`} enter={moving ? 180 : null}>
          {shown.next}
        </Stat>
      </div>
    </section>
  );
}
