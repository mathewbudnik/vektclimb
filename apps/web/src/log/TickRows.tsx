// The after-logging sheet's facts as label-and-value rows (owner, 2026-12-03; mock art/mockups/payoff-sheet.html,
// "Indigo only"): the head names the piece and what happened to it, a line lists the sends, then one hairline
// row per fact. Indigo is the only accent.
import { animate } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import type { TakeStatus } from './takeLine';

export type Ease = [number, number, number, number];
const EASE_OUT: Ease = [0.16, 1, 0.3, 1];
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

/** The piece's name, small and on top: what you climbed on. */
export function Title({ titleId, piece }: { titleId: string; piece: string }) {
  return (
    <h2 id={titleId} className="min-w-0 truncate text-[13px] font-extrabold tracking-[0.12em] text-yours uppercase">
      {piece}
    </h2>
  );
}

/** What the send did to the wall, in one line: the status word, then the detail ("Taken from Lena"). */
export function Head({ head }: { head: HeadState | null }) {
  if (!head) return null;
  return (
    <p data-tick-take={head.kind === 'take' ? '' : undefined} className="text-[15px] leading-[1.4] text-fg-muted">
      <span data-tick-status-word className="font-extrabold text-yours">
        {head.status}
      </span>
      <span aria-hidden="true"> · </span>
      <span
        data-tick-detail
        data-tick-note={head.kind === 'note' ? '' : undefined}
        data-tick-status={head.kind === 'failed' ? 'failed' : undefined}
      >
        {head.detail}
      </span>
    </p>
  );
}

const SHOWN_SENDS = 6;

// The flash tag's cut and colour: the spin's yellow, dark ink.
const TAG = 'px-1.5 py-0.5 text-[11px] font-black tracking-[0.12em] text-[#171326] uppercase';
const TAG_CUT = { background: '#E5D849', clipPath: 'polygon(4px 0, 100% 0, 100% calc(100% - 4px), calc(100% - 4px) 100%, 0 100%, 0 4px)' };

/** What you climbed, big: each send's hold dot and grade (KAYA), the hold's name when there is one send, a Flash tag; the count on the right. */
export function SendsLine({ sends, count }: { sends: { grade: string; flash: boolean; hex?: string; hold?: string }[]; count: number }) {
  const more = sends.length - SHOWN_SENDS;
  const one = sends.length === 1;
  return (
    <div className="flex items-center gap-3">
      <p className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-[24px] leading-tight font-black tabular-nums">
        {sends.slice(0, SHOWN_SENDS).map((s, i) => (
          <span key={i} className="inline-flex items-center gap-2">
            {s.hex && <span data-send-hold aria-hidden="true" className="size-3 shrink-0 rounded-full ring-[1.5px] ring-hair-strong" style={{ background: s.hex }} />}
            <span>
              {s.grade || 'Ungraded'}
              {one && s.hold ? ` ${s.hold}` : ''}
            </span>
            {s.flash && (
              <span data-send-flash className={TAG} style={TAG_CUT}>
                Flash
              </span>
            )}
          </span>
        ))}
        {more > 0 && <span className="text-fg-muted">+{more}</span>}
      </p>
      {count > 1 && (
        <span data-tick-tile="Climbs" className={`${LABEL} ml-auto shrink-0 tabular-nums`}>
          {count} sends
        </span>
      )}
    </div>
  );
}

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
