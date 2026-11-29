import type { Pt } from './model';

/** Plastic's traced floor outlines (pad edges, building edges, stairs): hairline ink, never an ownership colour. */
export function FloorLines({ lines, at }: { lines: Pt[][]; at: (x: number, y: number) => Pt }) {
  return (
    <g data-floor-lines aria-hidden="true" fill="none" stroke="var(--fg)" strokeOpacity={0.28} strokeWidth={0.6} vectorEffect="non-scaling-stroke">
      {lines.map((l, i) => (
        <polyline
          key={i}
          points={l.map(([x, y]) => at(x, y).map((n) => n.toFixed(1)).join(',')).join(' ')}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}
