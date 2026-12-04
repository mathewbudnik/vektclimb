// The division card: cut from the division's material in the crest's silhouette, and the ladder drawn
// as a route up the screen, the climber on their step and the next one in reach.
import { DIVISION_META, type DivisionMeta } from '@vekt/shared';
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { crestClip, materialOf } from './divisionMaterial';

type CardProps = HTMLAttributes<HTMLDivElement> & {
  meta: DivisionMeta;
  /** Corner cut and V depth, in px. */
  cut?: number;
  v?: number;
  /** Padding inside the face. */
  pad?: string;
  children: ReactNode;
};

/** A card cut from `meta`'s material: a rim at the accent, the face inside it, a sheen that sweeps on press. */
export function MaterialCard({ meta, cut = 14, v = 10, pad = '14px 14px 22px', className = '', style, children, ...rest }: CardProps) {
  const m = materialOf(meta);
  return (
    <div {...rest} data-material={meta.id} data-crest-on={meta.dark ? 'dark' : 'light'} className={`group relative p-[2px] ${className}`} style={{ ...style, clipPath: crestClip(cut, v), background: m.rim, color: m.ink }}>
      <div className="relative h-full overflow-hidden" style={{ clipPath: crestClip(cut - 1, v), background: m.face, padding: pad }}>
        {m.sheen && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-full w-[300%] -translate-x-1/3 transition-transform duration-[250ms] ease-out group-hover:translate-x-0 group-active:translate-x-0 motion-reduce:transition-none"
            style={{ background: m.sheen }}
          />
        )}
        <div className="relative">{children}</div>
      </div>
    </div>
  );
}

const W = 320;
const H = 108;
/** Step centres, Bronze at the bottom left to the top division at the top right, zig-zagging like a route. */
const HOLDS = DIVISION_META.map((_, i) => [18 + i * 35.5, 86 - i * 7 + (i % 2 ? -9 : 9)] as const);

/** A step on the route: a lozenge stretched wide like a floor cell of the isometric map, its ends cut at 45°. */
const step = (x: number, y: number, r: number) => {
  const w = r * 1.9;
  const h = r * 0.8;
  const c = h * 0.9;
  return [
    [x - w, y],
    [x - w + c, y - h],
    [x + w - c * 0.4, y - h],
    [x + w, y],
    [x + w - c, y + h],
    [x - w + c * 0.4, y + h],
  ]
    .map(([a, b]) => `${a!.toFixed(1)},${b!.toFixed(1)}`)
    .join(' ');
};

/**
 * The ladder as a route up the screen: every division a step in its own colour, the ones reached filled,
 * the climber's step with a "You" tag, the next one in reach along a dashed line.
 * Drawn in `currentColor` (the material's ink) so it reads on every material.
 */
export function DivisionRoute({ floor, maxFloor, reach, onInk }: { floor: number; maxFloor: number; reach: string; onInk: string }) {
  const next = floor + 1 < HOLDS.length ? floor + 1 : null;
  const [cx, cy] = HOLDS[floor]!;
  const tape = HOLDS.map(([x, y]) => `${x},${y}`).join(' ');
  return (
    <svg data-division-ladder viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible" role="img" aria-label={`Division route: ${DIVISION_META[floor]!.name}. ${reach}`}>
      <polyline points={tape} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeWidth={1.5} />
      {next !== null && (
        <line data-reach x1={cx} y1={cy} x2={HOLDS[next]![0]} y2={HOLDS[next]![1]} stroke="currentColor" strokeWidth={2.5} strokeDasharray="3 3" />
      )}
      {DIVISION_META.map((d, i) => {
        const [x, y] = HOLDS[i]!;
        const reached = i <= maxFloor;
        const isNext = i === next;
        const here = i === floor;
        return (
          <g key={d.id} data-step={d.id} data-reached={reached || undefined}>
            <title>{d.name}</title>
            <polygon
              points={step(x, y, here ? 8 : isNext ? 6.5 : 5.5)}
              fill={reached || isNext ? d.accent : 'none'}
              stroke="currentColor"
              strokeOpacity={reached || isNext ? 1 : 0.45}
              strokeWidth={here ? 2.5 : 1.5}
              strokeDasharray={isNext ? '3 2' : undefined}
            />
            {isNext && (
              <text x={x} y={y - 14} textAnchor="middle" fontSize={11} fontWeight={700} fill="currentColor">
                {d.name}
              </text>
            )}
          </g>
        );
      })}
      <g data-climber className="motion-safe:animate-[vekt-tag-in_200ms_ease-out]" style={{ transformOrigin: `${cx}px ${cy}px` } as CSSProperties}>
        <polygon points={`${cx - 16},${cy - 34} ${cx + 12},${cy - 34} ${cx + 16},${cy - 30} ${cx + 16},${cy - 19} ${cx - 12},${cy - 19} ${cx - 16},${cy - 23}`} fill="currentColor" />
        <polygon points={`${cx - 4},${cy - 19} ${cx + 4},${cy - 19} ${cx},${cy - 14}`} fill="currentColor" />
        <text x={cx} y={cy - 23} textAnchor="middle" fontSize={10} fontWeight={800} letterSpacing={0.6} fill={onInk}>
          YOU
        </text>
      </g>
    </svg>
  );
}
