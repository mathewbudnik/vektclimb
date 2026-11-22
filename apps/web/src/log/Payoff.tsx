// The LOG payoff (spec §4.3, §8.4): the one big motion in the core loop. Anticipation (the
// wall pulls back 2 px) → your ink floods its faces by dither density → the points tally in
// mono. 900 ms in all. Reduced motion: one 150 ms fade of the tally, nothing moves.
import { DEFAULT_CONFIG, sendPoints, tierForGrade, type GymConfig } from '@vekt/engine';
import type { GymClimb, GymWall } from '@vekt/shared';
import gsap from 'gsap';
import { useLayoutEffect, useRef } from 'react';
import { haptic } from '../design/haptics';
import { springEase } from '../design/spring';
import { toScreen, type TierName, type View } from '../map/model';

export const PAYOFF_MS = 900;

export type PayoffRun = { id: number; wallId: string; points: number };

/**
 * The local engine pass: nominal points for this LOG at the player's tier, so the payoff plays
 * at once, offline included. The server may still say a send doesn't count (location, hours,
 * a repeat); the sheet then shows its number quietly.
 */
export function predictPoints(
  sends: { climb: GymClimb; isFlash: boolean }[],
  tier: TierName,
  bands: GymConfig['tierBands'],
): number {
  const cfg: GymConfig = { ...DEFAULT_CONFIG, tierBands: bands };
  return sends.reduce(
    (sum, { climb, isFlash }) =>
      climb.gradeNumeric === null ? sum : sum + sendPoints(tierForGrade(climb.gradeNumeric, cfg), tier, isFlash, cfg).points,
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

/** Map-local dither tile for the flood (defined by GymMap; cells stay 2 px at any zoom). */
const flood = (level: number) => `url(#map-vermilion-${Math.round(level)})`;

export function Payoff({ run, wall, view, lift, reduced, onDone }: Props) {
  const pull = useRef<SVGGElement>(null);
  const faces = useRef<SVGGElement>(null);
  const svg = useRef<SVGSVGElement>(null);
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

    const g = pull.current!;
    const paths = [...faces.current!.querySelectorAll<SVGPathElement>('[data-flood]')];
    const level = { v: 0 };
    const count = { v: 0 };
    const paint = () => paths.forEach((p) => p.setAttribute('fill', flood(level.v)));
    const write = () => (n.textContent = `+${Math.round(count.v)}`);
    paint();
    write();

    // 0–80 ms pull back · 80–440 spring home + flood · 120–720 tally · 720–900 fade out.
    const tl = gsap.timeline({ onComplete: finish });
    tl.fromTo(g, { y: lift }, { y: lift + 2, duration: 0.08, ease: 'power1.out' }, 0)
      .call(() => haptic('commit'), [], 0.08)
      .to(g, { y: lift, duration: 0.29, ease: springEase }, 0.08)
      .to(level, { v: 8, duration: 0.36, ease: 'power2.out', onUpdate: paint }, 0.08)
      .fromTo(t, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.18, ease: springEase }, 0.12)
      .to(count, { v: run.points, duration: 0.6, ease: 'power3.out', onUpdate: write }, 0.12)
      .to([svg.current, t], { opacity: 0, duration: 0.18, ease: 'power1.in' }, 0.72);
    return () => {
      tl.kill();
      gsap.killTweensOf([g, t, svg.current, level, count]);
    };
  }, [run.id]);

  const [bx0, by0, bx1] = wall.iso.bbox;
  const [tx, ty] = toScreen(view, [(bx0 + bx1) / 2, by0]);

  return (
    <div data-payoff={run.id} aria-hidden="true" className="pointer-events-none absolute inset-0">
      {!reduced && (
        <svg ref={svg} className="absolute inset-0 size-full overflow-visible">
          <g ref={pull}>
            <g ref={faces} transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {wall.prism.faces.map((f, i) => (
                <g key={i}>
                  <path d={f.d} fill="var(--bg)" />
                  <path data-flood d={f.d} fill="none" stroke="var(--fg)" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
                </g>
              ))}
              <path
                d={wall.prism.cap}
                fill="var(--bg)"
                stroke="var(--fg)"
                strokeWidth={1.25}
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
              />
            </g>
          </g>
        </svg>
      )}
      <div
        ref={tally}
        className="absolute -translate-x-1/2 -translate-y-full"
        style={{ left: tx, top: ty + (reduced ? 0 : lift) - 10, opacity: 0 }}
      >
        <span ref={num} className="vekt-mono block bg-fg px-2 py-1 text-[28px] leading-none font-medium tabular-nums text-bg">
          +0
        </span>
      </div>
    </div>
  );
}
