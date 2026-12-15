// The week-end result, shown once per week: facts only. The crest, where you finished, the week's XP, and what
// paid it landing row by row. Promotion, staying and dropping read the same. Motion is opacity and a short rise;
// reduced motion shows the end state.
import { type LeagueBoard } from '@vekt/shared';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import { haptic } from '../design/haptics';
import { Icon, type IconName } from '../design/icons';
import { mapFirstOn } from '../map/mapFirst';
import { DivisionCrest } from './DivisionCrest';
import { weekBountyLine, weekHeldLine } from '../map/bountyCopy';
import { ordinal, podiumLines } from './model';

type Result = NonNullable<LeagueBoard['lastResult']>;

export function weekResultTitle(r: Result, floors: string[]): string {
  const to = floors[r.toFloor] ?? '';
  if (r.result === 'up') return `You're up to ${to}`;
  if (r.result === 'down') return `You dropped to ${to}`;
  return `You stayed in ${to}`;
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
    if (!reduced && up) haptic('commit');
  }, [reduced, up]);
  const toColor = result.result === 'down' ? 'var(--ink-vermilion-text)' : undefined;
  // A short phone gets a smaller crest so the pay and Continue stay on screen.
  const [crest] = useState(() => (typeof window !== 'undefined' && window.innerHeight < 640 ? 72 : 96));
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
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-bg px-4 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)]"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-[420px] flex-1 flex-col items-center justify-center gap-4 overflow-y-auto py-2">
        <div aria-hidden="true">
          <DivisionCrest floor={result.toFloor} size={crest} animated={false} />
        </div>

        <h2 id={titleId} className={`text-center text-[22px] leading-[1.2] ${mapFirstOn() ? 'font-[800]' : 'font-semibold'} text-fg`}>
          {weekResultTitle(result, floors)}
        </h2>

        {moved && (
          <motion.p data-week-move className="flex items-center gap-2 text-[14px] text-fg-muted" {...land(0.1)}>
            <span>{floors[result.fromFloor]}</span>
            <Icon name="arrowLeft" className="size-4 rotate-180" />
            <span className={up ? 'text-yours' : undefined} style={up ? undefined : { color: toColor }}>
              {floors[result.toFloor]}
            </span>
          </motion.p>
        )}

        <div data-week-slabs className="grid w-full grid-cols-2 gap-3 text-center">
          <motion.p className="flex flex-col items-center gap-0.5" {...land(0.2)}>
            <span className="text-[13px] text-fg-muted">Rank</span>{' '}
            <span className="text-[22px] leading-tight font-semibold tabular-nums text-fg">{ordinal(result.rank)}</span>
          </motion.p>
          <motion.p className="flex flex-col items-center gap-0.5" {...land(0.28)}>
            <span className="text-[13px] text-fg-muted">This week</span>{' '}
            <span className="text-[22px] leading-tight font-semibold tabular-nums text-fg">{result.veks} XP</span>
          </motion.p>
        </div>

        {rows.length > 0 && (
          <ul data-week-paid className="w-full border-t border-hair">
            {rows.map((row, i) => {
              const { label, pay } = splitPay(row.line);
              return (
                <motion.li key={row.key} className="flex min-h-11 items-center gap-3 border-b border-hair py-2" {...land(0.5 + i * 0.08)}>
                  <Icon name={row.icon} className="size-6 shrink-0" />
                  <p {...row.attr} className="flex min-w-0 flex-1 items-baseline justify-between gap-3 text-[15px] tabular-nums text-fg">
                    <span className="min-w-0 truncate">{label}</span>{' '}
                    {pay && (
                      <span className="shrink-0 font-semibold text-fg">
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
        className="vekt-cta mx-auto w-full max-w-[420px] shrink-0"
      >
        Continue
      </button>
    </motion.div>
  );
}
