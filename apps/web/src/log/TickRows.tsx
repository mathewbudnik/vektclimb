// The after-logging sheet's facts as label-and-value rows (owner, 2026-12-03; mock art/mockups/payoff-sheet.html,
// "Indigo only"): the head names the piece and what happened to it, a line lists the sends, then one hairline
// row per fact. Indigo is the only accent.
import { animate } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import type { TakeStatus } from './takeLine';

export function CountUp({ to, prefix = '', run }: { to: number; prefix?: string; run: boolean }) {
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

/** The grades in the order logged, a small F after a flash, the count on the right. */
export function SendsLine({ sends, count }: { sends: { grade: string; flash: boolean }[]; count: number }) {
  const more = sends.length - SHOWN_SENDS;
  return (
    <div className="flex items-baseline gap-3">
      <p className="flex min-w-0 flex-wrap gap-x-3.5 gap-y-1 text-[15px] font-semibold tabular-nums">
        {sends.slice(0, SHOWN_SENDS).map((s, i) => (
          <span key={i}>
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

function Stat({ label, children, ...data }: { label: string; children: ReactNode } & Record<`data-${string}`, string | undefined>) {
  return (
    <div {...data} className="flex min-w-0 flex-col items-center gap-1 px-2 py-3">
      <span className={`${LABEL} whitespace-nowrap`}>{label}</span>
      <span className="text-[24px] leading-none font-extrabold text-fg tabular-nums">{children}</span>
    </div>
  );
}

/**
 * The send's payoff, built around the mini helix (owner, 2026-12-04; Duolingo Lesson Complete, Gemini v2 send
 * mock): the helix centre stage on the page's halftone screen with an indigo halo, a level-up tag in the spin's
 * yellow, then three numbers: the XP this log paid, the level, and the XP to the next one.
 */
export function LevelHero({ helix, level, levelUp, next, xp, reduced }: { helix: ReactNode; level: number; levelUp: boolean; next: number; xp: number; reduced: boolean }) {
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
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(closest-side, color-mix(in oklch, var(--indigo) 24%, transparent), transparent 80%)' }}
        />
        {levelUp && (
          <span
            data-tick-levelup=""
            className="absolute top-3 left-3 px-2.5 py-1 text-[11px] font-extrabold tracking-[0.12em] text-[#171326] uppercase"
            style={{ background: SPARK, clipPath: 'polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px)' }}
          >
            Level up
          </span>
        )}
        <span className="relative">{helix}</span>
      </div>
      <div className="grid grid-cols-3 divide-x divide-hair">
        <Stat data-tick-tile="XP" label="XP">
          <span className="text-yours">{xp > 0 ? <CountUp to={xp} prefix="+" run={!reduced} /> : '0'}</span>
        </Stat>
        <Stat data-tick-level="" label="Level">
          {level}
        </Stat>
        <Stat data-tick-next="" label={`To ${level + 1}`}>
          {next}
        </Stat>
      </div>
    </section>
  );
}
