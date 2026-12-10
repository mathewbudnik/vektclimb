// The send's payoff as a gauge (owner, 2026-12-04, direction C; prototype in the session notes): the helix on the
// left, a level ruler on the right, the XP and level under them. The beats follow game reveal practice: the XP
// appears where it was earned and flies into the helix, the helix fills while the ruler's marker climbs with it,
// a beat at the top, then the spin, the stamp and the level ticking over, and the ruler rolls to the next level.
// Everything is driven by the helix's own frames, so whatever path the helix takes (play, theme switch, decode
// timeout, reduced motion), the gauge ends on the true end state.
import { motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { levelBounds, levelOf, levelProgress } from '@vekt/shared';
import type { MiniFrame } from '../helix/MiniHelix';
import { CountUp } from './TickRows';

// The spin's glow colour: the stamp, the lit rung and the level's pop wear it.
const SPARK = '#E5D849';
const TOKEN_MS = 850;
// The helix waits for the token to land before it fills.
export const GAUGE_HELIX_DELAY_MS = TOKEN_MS + 50;
// Close to the helix's even fill, easing only at the end, so the count and the helix land together.
const EASE_WITH_HELIX: [number, number, number, number] = [0.25, 0.5, 0.45, 1];
const STEPS = 50;

const SPARKS = [
  [-70, 96],
  [-92, 120],
  [-60, 140],
  [-104, 88],
  [-80, 160],
  [-50, 110],
] as const;

const stepOf = (name: string): number | null => (/^f\d\d$/.test(name) ? Number(name.slice(1)) : null);

/** Where the ruler's marker stands for this frame: the level the ruler spans, how far up (0..1) and the XP it reads. */
export function gaugeAt(frame: MiniFrame, before: number, total: number, levelUp: boolean) {
  const startLevel = levelOf(before).level;
  if (frame.phase === 'done') return { level: levelOf(total).level, progress: levelProgress(total), xp: total };
  const { start, end } = levelBounds(startLevel);
  if (frame.phase === 'spin') return { level: startLevel, progress: 1, xp: end };
  const from = levelProgress(before);
  if (frame.phase === 'wait') return { level: startLevel, progress: from, xp: before };
  const cap = levelUp ? 1 : levelProgress(total);
  const step = stepOf(frame.name);
  const progress = Math.min(cap, Math.max(from, step === null ? from : step / STEPS));
  return { level: startLevel, progress, xp: Math.round(start + progress * (end - start)) };
}

function Ruler({ level, progress, xp, toGo, lit, height }: { level: number; progress: number; xp: number; toGo: number; lit: 'top' | 'bottom' | null; height: number }) {
  const y = height * (1 - progress);
  const rung = (on: boolean) => ({ background: on ? SPARK : 'var(--hair-strong)', boxShadow: on ? `0 0 12px ${SPARK}` : 'none' });
  return (
    <div data-tick-ruler="" className="relative w-[104px] shrink-0" style={{ height }}>
      <span className="absolute top-0 bottom-0 left-[48px] w-0.5 bg-hair-strong" />
      <span className="absolute bottom-0 left-[48px] w-0.5 bg-yours transition-[height] duration-75" style={{ height: height * progress }} />
      {[0.25, 0.5, 0.75].map((f) => (
        <span key={f} className="absolute left-[43px] h-0.5 w-3 bg-hair-strong" style={{ top: height * f }} />
      ))}
      <span className="absolute top-0 left-[36px] h-[3px] w-[26px] -translate-y-1/2 transition-colors" style={rung(lit === 'top')} />
      <span className="absolute bottom-0 left-[36px] h-[3px] w-[26px] translate-y-1/2 transition-colors" style={rung(lit === 'bottom')} />
      <span data-tick-ruler-top="" className="absolute top-0 left-[66px] -translate-y-1/2 text-caption font-extrabold tracking-[0.1em] whitespace-nowrap text-fg-muted">
        LV {level + 1}
      </span>
      {lit !== 'top' && (
        <span data-tick-next="" className="absolute top-3 left-[66px] w-9 text-caption leading-tight font-semibold text-fg-muted tabular-nums">
          {toGo} to go
        </span>
      )}
      <span className="absolute bottom-0 left-[66px] translate-y-1/2 text-caption font-extrabold tracking-[0.1em] whitespace-nowrap text-fg">
        LV {level}
      </span>
      <span className="absolute left-[34px] -translate-y-1/2 border-y-[7px] border-l-[11px] border-y-transparent border-l-yours" style={{ top: y }} />
      <span data-tick-ruler-xp="" className="absolute right-[74px] -translate-y-1/2 text-caption font-extrabold whitespace-nowrap text-yours tabular-nums" style={{ top: y }}>
        {xp}
      </span>
    </div>
  );
}

export function SendGauge({
  helix,
  helixSize,
  before,
  xp,
  levelUp,
  run,
  reduced,
  compact = false,
}: {
  helix: (onFrame: (frame: MiniFrame) => void) => ReactNode;
  helixSize: number;
  /** Lifetime XP before this log. */
  before: number;
  xp: number;
  levelUp: boolean;
  run: boolean;
  reduced: boolean;
  /** On a phone the numbers stand beside the ruler, so the sheet stays short enough to keep the wall in view. */
  compact?: boolean;
}) {
  const moving = run && !reduced;
  const [frame, setFrame] = useState<MiniFrame>({ name: '', phase: moving ? 'wait' : 'done' });
  const total = before + xp;
  const at = gaugeAt(frame, before, total, levelUp);
  const landed = !levelUp || frame.phase === 'spin' || frame.phase === 'done';
  const level = landed ? levelOf(total).level : levelOf(before).level;
  const pop = moving && levelUp && landed;
  const counting = !moving || frame.phase !== 'wait';
  const lit = frame.phase === 'spin' ? 'top' : levelUp && frame.phase === 'done' ? 'bottom' : null;
  const toGo = levelBounds(at.level).end - at.xp;

  const numbers = (
    <>
      <div data-tick-tile="XP" className="flex flex-col gap-2.5">
        <span className={`${compact ? 'text-[40px]' : 'text-[64px]'} leading-[0.82] font-black tracking-[-0.05em] text-fg tabular-nums`}>
          {xp > 0 ? counting ? <CountUp to={xp} prefix="+" run={moving} delay={0} duration={levelUp ? 1.4 : 0.8} ease={EASE_WITH_HELIX} /> : '+0' : '0'}
        </span>
        <span className="text-caption font-extrabold tracking-[0.14em] text-yours uppercase">XP this send</span>
      </div>
      <div data-tick-level="" className={`flex flex-col gap-2 ${compact ? '' : 'items-end'}`}>
        <span className="text-caption font-extrabold tracking-[0.14em] text-fg-muted uppercase">Level</span>
        <motion.span
          key={level}
          className={`inline-block ${compact ? 'text-[36px]' : 'text-[48px]'} leading-[0.82] font-black text-fg tabular-nums`}
          initial={pop ? { scale: 1.8, textShadow: `0 0 22px ${SPARK}` } : false}
          animate={pop ? { scale: 1, textShadow: '0 0 0px rgba(229, 216, 73, 0)' } : undefined}
          transition={{ type: 'spring', stiffness: 380, damping: 16 }}
        >
          {level}
        </motion.span>
      </div>
    </>
  );

  return (
    <section data-tick-hero="" className="flex flex-col gap-3">
      <div className="flex items-center">
        <div className="relative grid min-w-0 flex-1 place-items-center py-3">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-transform duration-300"
            style={{
              background: 'radial-gradient(closest-side, color-mix(in oklch, var(--indigo) 30%, transparent), transparent 80%)',
              transform: frame.phase === 'spin' ? 'scale(1.15)' : undefined,
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: 'radial-gradient(circle, var(--screen-page) 1.8px, transparent 2.2px)',
              backgroundSize: '11px 11px',
              maskImage: 'radial-gradient(closest-side, black 25%, transparent 100%)',
              WebkitMaskImage: 'radial-gradient(closest-side, black 25%, transparent 100%)',
            }}
          />
          <span
            className="relative transition-[filter] duration-300"
            style={levelUp && frame.phase === 'done' ? { filter: `drop-shadow(0 0 ${helixSize * 0.035}px ${SPARK}8C)` } : undefined}
          >
            {helix(setFrame)}
          </span>
          {moving && xp > 0 && frame.phase === 'wait' && (
            <>
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute top-[14%] right-0 text-[28px] font-black whitespace-nowrap text-yours"
                initial={{ opacity: 0, scale: 0.5, x: 0, y: 0 }}
                animate={{ opacity: [0, 1, 1, 0], scale: [0.5, 1.1, 1, 0.4], x: [0, 0, 0, -helixSize * 0.32], y: [0, 0, 0, helixSize * 0.36] }}
                transition={{ duration: TOKEN_MS / 1000, times: [0, 0.22, 0.6, 1], ease: 'easeIn' }}
              >
                +{xp} XP
              </motion.span>
              {SPARKS.map(([dx, dy], i) => (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[18%] right-[12%] size-1.5 rounded-full bg-yours"
                  initial={{ opacity: 0, x: 0, y: 0 }}
                  animate={{ opacity: [0, 1, 0], x: [0, dx * (helixSize / 300)], y: [0, dy * (helixSize / 300)] }}
                  transition={{ duration: 0.42, delay: 0.52 + i * 0.04, ease: [0.2, 0.8, 0.4, 1] }}
                />
              ))}
            </>
          )}
          {levelUp && landed && (
            <motion.span
              data-tick-levelup=""
              initial={pop ? { opacity: 0, scale: 0.6, rotate: -8 } : false}
              animate={{ opacity: 1, scale: 1, rotate: -4 }}
              transition={{ type: 'spring', stiffness: 520, damping: 22 }}
              className="absolute top-1 left-1 px-2.5 py-1.5 text-caption font-black tracking-[0.14em] text-[#171326] uppercase"
              style={{ background: SPARK, clipPath: 'polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px)' }}
            >
              Level up
            </motion.span>
          )}
        </div>
        <Ruler level={at.level} progress={at.progress} xp={at.xp} toGo={toGo} lit={lit} height={Math.round(helixSize * 0.86)} />
        {compact && (
          <div className="flex shrink-0 flex-col justify-between self-stretch py-3 pl-1" style={{ minHeight: Math.round(helixSize * 0.86) }}>
            {numbers}
          </div>
        )}
      </div>
      {!compact && <div className="flex items-end justify-between gap-4">{numbers}</div>}
    </section>
  );
}
