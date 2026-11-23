import type { GymWall } from '@vekt/shared';
import { useReducedMotion } from 'motion/react';
import { iso } from './geometry';

/** Each wall's floor footprint, drawn under the walls. Neutral ink only: ownership never colours the floor. */
export function FloorZones({ walls, emphasis }: { walls: GymWall[]; emphasis: Map<string, 'hover' | 'muted'> }) {
  const reduced = useReducedMotion() ?? false;
  return (
    <g aria-hidden="true">
      {walls.map((w) => {
        if (!w.zone) return null;
        const e = emphasis.get(w.id);
        const points = w.zone
          .map(([x, y]) => iso(x, y))
          .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
          .join(' ');
        return (
          <polygon
            key={w.id}
            data-zone-of={w.id}
            data-emphasis={e}
            points={points}
            fill={e === 'hover' ? 'url(#map-ink-3)' : 'url(#map-ink-1)'}
            fillOpacity={0.55}
            stroke="var(--fg)"
            strokeOpacity={0.2}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            style={{ opacity: e === 'muted' ? 0.45 : 1, transition: reduced ? 'none' : 'opacity 150ms' }}
          />
        );
      })}
    </g>
  );
}
