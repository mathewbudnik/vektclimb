// The week-end result, modelled on Duolingo's league-result screen and built on the tick moment's
// shell: a badge, a headline, rank and XP, one Continue button. Shown once per week.
import { divisionFrameStyle, divisionMeta, type LeagueBoard } from '@vekt/shared';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef } from 'react';
import { haptic } from '../design/haptics';
import { DivisionCrest } from './DivisionCrest';
import { weekBountyLine } from '../map/bountyCopy';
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

export function WeekResult({ result, floors, onContinue }: { result: Result; floors: string[]; onContinue: () => void }) {
  const reduced = useReducedMotion() ?? false;
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    if (!reduced && result.result === 'up') haptic('commit');
  }, [reduced, result.result]);
  const meta = divisionMeta(result.toFloor);
  const dark = useDomTheme() === 'dark';
  const color = result.result === 'up' ? (meta.dark ? meta.accent : 'var(--ink-yours-text)') : result.result === 'down' ? 'var(--ink-vermilion-text)' : 'var(--fg)';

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
      className="fixed inset-0 z-50 flex flex-col bg-tile px-5 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)]"
    >
      <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col items-center justify-center gap-6">
        <motion.div
          aria-hidden="true"
          initial={reduced ? false : { scale: 0.3, rotate: -12, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', visualDuration: 0.45, bounce: 0.5 }}
          className="flex items-center justify-center rounded-3xl p-5"
          style={
            divisionFrameStyle(meta, meta.dark ? 2 : 1.5)
          }
        >
          <DivisionCrest floor={result.toFloor} size={132} animated canvasFx />
        </motion.div>
        <div className="flex flex-col items-center gap-2 text-center">
          <h2 id={titleId} className="text-[30px] leading-tight font-extrabold" style={{ color }}>
            {weekResultTitle(result, floors)}
          </h2>
          {result.result === 'up' && meta.tagline && (
            <p className="rounded-full px-3 py-1 text-[13px] font-semibold tabular-nums" style={{ background: `${meta.accent}1A`, color: dark ? readableOnDark(meta.accentText, meta.accent) : meta.accentText }}>
              {meta.tagline}
            </p>
          )}
          <p className="text-[17px] font-semibold tabular-nums">Rank {result.rank}</p>
          <p className="text-[17px] text-fg-muted tabular-nums">{result.veks} XP</p>
          {weekBountyLine(result.bountyXp) && (
            <p data-week-bounties className="text-[17px] text-fg-muted tabular-nums">
              {weekBountyLine(result.bountyXp)}
            </p>
          )}
          {podiumLines(result.podiums).map((line, i) => (
            // Index key: two tiers can pay out in the same area, giving two identical lines.
            <p key={i} data-podium className="text-[17px] text-fg-muted tabular-nums">
              {line}
            </p>
          ))}
        </div>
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
