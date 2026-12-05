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

/** The piece name, the status word on the right, the detail under them. */
export function Head({ titleId, piece, head }: { titleId: string; piece: string; head: HeadState | null }) {
  return (
    <div data-tick-take={head?.kind === 'take' ? '' : undefined} className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={titleId} className="min-w-0 truncate text-[30px] leading-[1.1] font-extrabold tracking-[-0.01em] text-fg">
          {piece}
        </h2>
        {head && (
          <span data-tick-status-word className="shrink-0 text-[15px] font-extrabold tracking-[0.08em] text-yours uppercase">
            {head.status}
          </span>
        )}
      </div>
      {head && (
        <p
          data-tick-detail
          data-tick-note={head.kind === 'note' ? '' : undefined}
          data-tick-status={head.kind === 'failed' ? 'failed' : undefined}
          className="text-[15px] leading-[1.4] text-fg-muted"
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

/**
 * The send's payoff, built around the mini helix (owner, 2026-12-04): the helix large on a soft indigo halo, the
 * level beside it, then how far the next level is (or "Level up") and the XP this log paid. Replaces the XP and
 * Level rows when the level is known.
 */
export function LevelHero({ helix, level, aside, xp, reduced }: { helix: ReactNode; level: number; aside: string; xp: number; reduced: boolean }) {
  return (
    <div data-tick-hero="" className="flex items-center gap-3 border-t border-hair py-2">
      {/* The halo stays inside the padded cell: the sheet scrolls, so anything outside it would be cut square. */}
      <div className="relative grid shrink-0 place-items-center p-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(closest-side, color-mix(in oklch, var(--indigo) 22%, transparent), transparent)' }}
        />
        <span className="relative">{helix}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div data-tick-level="" className="flex flex-col gap-1">
          <span data-tick-label className={LABEL}>
            Level
          </span>
          <span className="text-[56px] leading-[0.95] font-extrabold tracking-[-0.02em] text-fg tabular-nums">{level}</span>
          <span className="text-[15px] font-semibold text-fg-muted tabular-nums">{aside}</span>
        </div>
        <span data-tick-tile="XP" className="text-[22px] leading-none font-extrabold text-yours tabular-nums">
          {xp > 0 ? <CountUp to={xp} prefix="+" run={!reduced} /> : '0'} XP
        </span>
      </div>
    </div>
  );
}
