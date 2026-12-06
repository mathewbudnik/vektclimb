// The week-end result, modelled on Duolingo's league-result screen. Shown once per week.
// A promotion is the one loud moment: the crest lands on turning rays, cut shards fly once, the week's XP
// counts up in a gold slab, and what paid it lands row by row. Staying and dropping get the same facts, quietly.
// Motion is transform and opacity only; reduced motion shows the end state.
import { divisionMeta, type LeagueBoard } from '@vekt/shared';
import { animate, motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import { haptic } from '../design/haptics';
import { Icon, type IconName } from '../design/icons';
import { nativeHaptic } from '../native/feel';
import { DivisionCrest } from './DivisionCrest';
import { crestClip, materialOf, tagClip } from './divisionMaterial';
import { weekBountyLine, weekHeldLine } from '../map/bountyCopy';
import { podiumLines } from './model';
import { useDomTheme } from '../design/useDomTheme';
import { readableOnDark } from '../styles/palette';

type Result = NonNullable<LeagueBoard['lastResult']>;

export function weekResultTitle(r: Result, floors: string[]): string {
  const to = floors[r.toFloor] ?? '';
  if (r.result === 'up') return `You're up to ${to}`;
  if (r.result === 'down') return `You dropped to ${to}`;
  return `You stayed in ${to}`;
}

const GOLD = '#E0A800';
/** Twelve shards on a ring, by hand so every run looks the same: [angle in degrees, distance in px, colour slot]. */
const SHARDS: ReadonlyArray<readonly [number, number, 0 | 1 | 2]> = [
  [-90, 150, 1], [-62, 128, 0], [-30, 156, 2], [-4, 132, 1], [24, 150, 0], [58, 124, 2],
  [92, 142, 1], [122, 126, 0], [152, 154, 2], [182, 130, 1], [210, 150, 0], [240, 128, 2],
];

function CountUp({ to, run }: { to: number; run: boolean }) {
  const [n, setN] = useState(run ? 0 : to);
  useEffect(() => {
    if (!run) return setN(to);
    const c = animate(0, to, { duration: 0.9, delay: 0.35, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [to, run]);
  return <>{n}</>;
}

/** "1st at Arch +30" as a label and its pay; a line with no pay ("+2 more") is all label. */
function splitPay(line: string): { label: string; pay: string | null } {
  const m = /^(.*) (\+\d+)$/.exec(line);
  return m ? { label: m[1]!, pay: m[2]! } : { label: line, pay: null };
}

export function WeekResult({ result, floors, onContinue }: { result: Result; floors: string[]; onContinue: () => void }) {
  const reduced = useReducedMotion() ?? false;
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const up = result.result === 'up';
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    if (!reduced && up) {
      haptic('commit');
      void nativeHaptic('success');
    }
  }, [reduced, up]);
  const meta = divisionMeta(result.toFloor);
  const material = materialOf(meta);
  const dark = useDomTheme() === 'dark';
  const color = up ? (meta.dark ? meta.accent : 'var(--ink-yours-text)') : result.result === 'down' ? 'var(--ink-vermilion-text)' : 'var(--fg)';
  // A short phone gets a smaller crest so the pay and Continue stay on screen.
  const [crest] = useState(() => (typeof window !== 'undefined' && window.innerHeight < 720 ? 96 : 140));
  const moved = result.fromFloor !== result.toFloor;

  const rows: { key: string; attr: Record<string, string>; icon: IconName; line: string }[] = [
    ...(weekHeldLine(result.held) ? [{ key: 'held', attr: { 'data-week-held': '' }, icon: 'map' as IconName, line: weekHeldLine(result.held)! }] : []),
    ...(weekBountyLine(result.bountyXp) ? [{ key: 'bounty', attr: { 'data-week-bounties': '' }, icon: 'flash' as IconName, line: weekBountyLine(result.bountyXp)! }] : []),
    // Index key: two tiers can pay out in the same area, giving two identical lines.
    ...podiumLines(result.podiums).map((line, i) => ({ key: `podium-${i}`, attr: { 'data-podium': '' }, icon: 'trophy' as IconName, line })),
  ];
  const land = (delay: number) =>
    reduced ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.22, delay, ease: [0.16, 1, 0.3, 1] as const } };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-week-result={result.result}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      transition={{ duration: reduced ? 0.12 : 0.2 }}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-tile px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)]"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-[420px] flex-1 flex-col items-center justify-center gap-4 overflow-y-auto py-2">
        {moved && (
          <motion.p data-week-move className="flex items-center gap-2 text-[14px] font-semibold text-fg-muted" {...land(0.1)}>
            <span className="opacity-60">
              <DivisionCrest floor={result.fromFloor} size={24} animated={false} />
            </span>
            <span>{floors[result.fromFloor]}</span>
            <Icon name="arrowLeft" className="size-4 rotate-180" />
            <span style={{ color }}>{floors[result.toFloor]}</span>
          </motion.p>
        )}

        <div className="relative grid place-items-center" style={{ width: crest + 46, height: crest + 64 }}>
          {up && (
            <motion.div
              aria-hidden="true"
              data-week-rays
              className="pointer-events-none absolute size-[440px]"
              style={{
                background: `repeating-conic-gradient(from 0deg, ${meta.accent} 0deg 7deg, transparent 7deg 20deg)`,
                maskImage: 'radial-gradient(circle, #000 22%, transparent 66%)',
                WebkitMaskImage: 'radial-gradient(circle, #000 22%, transparent 66%)',
              }}
              initial={reduced ? { opacity: dark ? 0.3 : 0.22 } : { opacity: 0, scale: 0.6, rotate: 0 }}
              animate={reduced ? undefined : { opacity: dark ? 0.3 : 0.22, scale: 1, rotate: 360 }}
              transition={{ opacity: { duration: 0.25, delay: 0.1 }, scale: { duration: 0.25, delay: 0.1 }, rotate: { duration: 80, ease: 'linear', repeat: Infinity } }}
            />
          )}
          {up && !reduced && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
              {SHARDS.map(([deg, r, slot], i) => {
                const rad = (deg * Math.PI) / 180;
                return (
                  <motion.span
                    key={i}
                    className="absolute block"
                    style={{ width: 9 + (i % 3) * 3, height: 16 + (i % 2) * 6, clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)', background: [meta.accent, GOLD, '#FFFFFF'][slot] }}
                    initial={{ x: 0, y: 0, scale: 0.3, rotate: deg, opacity: 0 }}
                    animate={{ x: Math.cos(rad) * r, y: Math.sin(rad) * r, scale: 1, rotate: deg + 140, opacity: [0, 1, 1, 0] }}
                    transition={{ duration: 0.75, delay: 0.18 + (i % 4) * 0.02, ease: [0.16, 1, 0.3, 1], opacity: { duration: 0.75, delay: 0.18, times: [0, 0.1, 0.6, 1] } }}
                  />
                );
              })}
            </div>
          )}
          <motion.div
            aria-hidden="true"
            initial={reduced ? false : up ? { scale: 0.3, rotate: -12, opacity: 0 } : { y: result.result === 'down' ? -24 : 0, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, y: 0, opacity: 1 }}
            transition={up ? { type: 'spring', visualDuration: 0.45, bounce: 0.5 } : { duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            data-week-plate
            data-crest-on="dark"
            className="relative drop-shadow-[0_10px_18px_rgb(0_0_0/0.35)]"
          >
            {/* The plate: a frame cut from the division's own material, in the crest's outline, around a deep
                field lit in the division's colour. The same in Light and Dark, like a medal in its case. */}
            <div className="relative overflow-hidden p-[7px]" style={{ clipPath: crestClip(18, 12), background: material.face }}>
              <div
                className="relative grid place-items-center px-4 pt-6 pb-7"
                style={{ clipPath: crestClip(14, 10), background: `radial-gradient(75% 65% at 50% 42%, color-mix(in srgb, ${meta.accent} 70%, #171326) 0%, #171326 78%, #0C0916 100%)` }}
              >
                <DivisionCrest floor={result.toFloor} size={crest} animated canvasFx />
              </div>
              {material.sheen && up && !reduced && (
                <motion.div
                  className="pointer-events-none absolute inset-y-0 -left-full w-full"
                  style={{ background: material.sheen }}
                  initial={{ x: '0%' }}
                  animate={{ x: '200%' }}
                  transition={{ duration: 0.7, delay: 0.55, ease: 'easeOut' }}
                />
              )}
            </div>
          </motion.div>
        </div>

        <div className="flex flex-col items-center gap-2 text-center">
          <h2 id={titleId} className="text-[32px] leading-[1.1] font-extrabold" style={{ color }}>
            {weekResultTitle(result, floors)}
          </h2>
          {up && meta.tagline && (
            <p className="rounded-full px-3 py-1 text-[13px] font-semibold tabular-nums" style={{ background: `${meta.accent}1A`, color: dark ? readableOnDark(meta.accentText, meta.accent) : meta.accentText }}>
              {meta.tagline}
            </p>
          )}
        </div>

        {/* The week in two numbers, each in a slab cut like the division cards: where you finished, and the XP that put you there. */}
        <div data-week-slabs className="flex w-full items-stretch gap-3">
          <motion.div className="flex-1 p-[2px]" style={{ clipPath: tagClip(12), background: 'var(--hair-strong)' }} {...land(0.3)}>
            <p className="flex h-full flex-col items-center gap-0.5 bg-tile px-3 py-2.5" style={{ clipPath: tagClip(11) }}>
              <span className="text-[13px] font-semibold text-fg-muted">Rank</span>{' '}
              <span className="text-[34px] leading-none font-extrabold tabular-nums">{result.rank}</span>
            </p>
          </motion.div>
          <motion.div className="flex-1 p-[2px]" style={{ clipPath: tagClip(12), background: GOLD }} {...land(0.38)}>
            <p className="flex h-full flex-col-reverse items-center gap-0.5 bg-tile px-3 py-2.5" style={{ clipPath: tagClip(11), color: 'var(--gold-text)' }}>
              <span className="text-[34px] leading-none font-extrabold tabular-nums">
                <CountUp to={result.veks} run={!reduced} />
              </span>{' '}
              <span className="text-[13px] font-semibold">XP</span>
            </p>
          </motion.div>
        </div>

        {rows.length > 0 && (
          <ul data-week-paid className="w-full border-t border-hair">
            {rows.map((row, i) => {
              const { label, pay } = splitPay(row.line);
              return (
                <motion.li key={row.key} className="flex min-h-11 items-center gap-3 border-b border-hair py-2" {...land(0.5 + i * 0.08)}>
                  <Icon name={row.icon} className="size-6 shrink-0" />
                  <p {...row.attr} className="flex min-w-0 flex-1 items-baseline justify-between gap-3 text-[16px] font-semibold tabular-nums">
                    <span className="min-w-0 truncate">{label}</span>{' '}
                    {pay && (
                      <span className="shrink-0 text-[17px] font-extrabold" style={{ color: 'var(--gold-text)' }}>
                        {pay}
                      </span>
                    )}
                  </p>
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>
      <button
        ref={button}
        type="button"
        onClick={onContinue}
        className="vekt-press mx-auto h-14 w-full max-w-[420px] shrink-0 rounded-2xl bg-indigo text-[17px] font-bold text-white shadow-[0_4px_0_0_#4B00AD] active:translate-y-1 active:shadow-none"
      >
        Continue
      </button>
    </motion.div>
  );
}
