// The LOG payoff (spec §4.3, §8.4): the points tally that rises over the wall for 900 ms. The wall's
// own reaction (spring, band, flood, wave) is the log timeline in map/logReaction.ts, which GymMap
// plays from the same run. Reduced motion: one 150 ms fade of the tally, nothing moves.
import { DEFAULT_CONFIG, sendPoints, standInTier, tierForGrade, type GymConfig } from '@vekt/engine';
import type { GymClimb, GymWall } from '@vekt/shared';
import gsap from 'gsap';
import { useLayoutEffect, useRef } from 'react';
import { haptic } from '../design/haptics';
import { springEase } from '../design/spring';
import type { Prediction } from '../map/logReaction';
import { RESERVE_TOP } from '../map/geometry';
import { toScreen, type TierName, type View } from '../map/model';

export const PAYOFF_MS = 900;

/** The tally's bottom edge never rises above this: it stays under the tier tabs (the map reserves RESERVE_TOP for them). */
const MIN_TOP = RESERVE_TOP + 34;

/** One LOG on a wall: the points, and what the reaction on the map needs (the band's climb and colour, and what the log does to the wall). */
export type PayoffRun = Prediction & { id: number; wallId: string; points: number; /** The take line: what this log did, shown with the tally. */ line?: string | null };

/**
 * The local engine pass: nominal points for this LOG at the player's tier, so the payoff plays
 * at once, offline included. The server may still say a send doesn't count (location, hours,
 * a repeat); the sheet then shows its number quietly.
 */
export function predictPoints(
  sends: { climb: GymClimb; isFlash: boolean }[],
  tier: TierName,
  bands: GymConfig['tierBands'],
  /** The graded climbs on the wall's set: they decide its stand-in tier for this player. */
  wallGrades: number[],
): number {
  const cfg: GymConfig = { ...DEFAULT_CONFIG, tierBands: bands };
  const standIn = standInTier(wallGrades, tier, cfg);
  return sends.reduce(
    (sum, { climb, isFlash }) =>
      climb.gradeNumeric === null ? sum : sum + sendPoints(tierForGrade(climb.gradeNumeric, cfg), tier, isFlash, cfg, standIn).points,
    0,
  );
}

type Props = {
  run: PayoffRun;
  wall: GymWall;
  /** The map view the SVG is drawn at. */
  view: View;
  /** Screen px the selected wall is lifted by (negative is up). */
  lift: number;
  reduced: boolean;
  onDone: () => void;
};

export function Payoff({ run, wall, view, lift, reduced, onDone }: Props) {
  const tally = useRef<HTMLDivElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useLayoutEffect(() => {
    const t = tally.current!;
    const n = num.current!;
    const finish = () => done.current();

    if (reduced) {
      n.textContent = `+${run.points}`;
      const tl = gsap.timeline({ onComplete: finish });
      tl.fromTo(t, { opacity: 0 }, { opacity: 1, duration: 0.15, ease: 'none' }).to({}, { duration: PAYOFF_MS / 1000 - 0.15 });
      return () => {
        tl.kill();
        gsap.killTweensOf(t);
      };
    }

    const count = { v: 0 };
    const write = () => (n.textContent = `+${Math.round(count.v)}`);
    write();

    // 80 ms in, the haptic · 120–720 tally · 720–900 fade out.
    const tl = gsap.timeline({ onComplete: finish });
    tl.call(() => haptic('commit'), [], 0.08)
      .fromTo(t, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.18, ease: springEase }, 0.12)
      .to(count, { v: run.points, duration: 0.6, ease: 'power3.out', onUpdate: write }, 0.12)
      .to(t, { opacity: 0, duration: 0.18, ease: 'power1.in' }, 0.72);
    return () => {
      tl.kill();
      gsap.killTweensOf([t, count]);
    };
  }, [run.id]);

  const [bx0, by0, bx1] = wall.iso.bbox;
  const [tx, ty] = toScreen(view, [(bx0 + bx1) / 2, by0]);

  return (
    <div data-payoff={run.id} aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div
        ref={tally}
        className="absolute -translate-x-1/2 -translate-y-full"
        style={{ left: tx, top: Math.max(MIN_TOP, ty + (reduced ? 0 : lift) - 10), opacity: 0 }}
      >
        <span
          ref={num}
          className="block text-[28px] leading-none font-semibold tabular-nums text-fg"
          style={{ WebkitTextStroke: '5px var(--bg)', paintOrder: 'stroke fill' }}
        >
          +0
        </span>
        {run.line && (
          <span
            data-payoff-line
            className="mt-1 block max-w-[240px] text-center text-[15px] leading-tight font-semibold text-fg"
            style={{ WebkitTextStroke: '4px var(--bg)', paintOrder: 'stroke fill' }}
          >
            {run.line}
          </span>
        )}
      </div>
    </div>
  );
}
