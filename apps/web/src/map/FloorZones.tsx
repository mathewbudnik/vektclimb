import type { GymWall } from '@vekt/shared';
import { useReducedMotion } from 'motion/react';
import { mutedOpacity, type Pt } from './model';

/** A side's ink in crew view, or a climber's own colour in individual view. */
export type ZoneInk = 'c' | 'v' | 'both' | { hex: string };

const ZONE_FILL: Record<'c' | 'v' | 'both', string> = {
  c: 'var(--ink-cobalt)',
  v: 'var(--ink-vermilion)',
  both: 'var(--ink-vermilion)',
};

/** Each wall's floor footprint, drawn under the walls; reflects claimed/contested territory in VEKT indigo/red. */
export function FloorZones({
  walls,
  emphasis,
  dimmed = false,
  areaDim = false,
  zoneInk,
  at,
}: {
  walls: Pick<GymWall, 'id' | 'zone'>[];
  emphasis: Map<string, 'hover' | 'muted'>;
  dimmed?: boolean;
  areaDim?: boolean;
  zoneInk?: Map<string, ZoneInk>;
  at: (x: number, y: number) => Pt;
}) {
  const reduced = useReducedMotion() ?? false;
  return (
    <g aria-hidden="true">
      {walls.map((w) => {
        if (!w.zone) return null;
        const e = emphasis.get(w.id);
        const ink = zoneInk?.get(w.id);
        const points = w.zone
          .map(([x, y]) => at(x, y))
          .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
          .join(' ');
        const hex = typeof ink === 'object' ? ink.hex : undefined;
        const fill = hex ?? (typeof ink === 'string' ? ZONE_FILL[ink] : e === 'hover' ? 'url(#map-ink-3)' : 'url(#map-ink-1)');
        const fillOpacity = ink === 'both' ? 0.16 : ink ? 0.11 : 0.55;
        const stroke = hex ?? (ink === 'c' || ink === 'both' ? 'var(--ink-cobalt)' : ink === 'v' ? 'var(--ink-vermilion)' : 'var(--fg)');
        const strokeOpacity = ink === 'both' ? 0.85 : ink ? 0.45 : 0.2;
        return (
          <polygon
            key={w.id}
            data-zone-of={w.id}
            data-emphasis={e}
            data-zone-ink={hex ?? ink}
            points={points}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={ink === 'both' ? 1.5 : 1}
            strokeDasharray={ink === 'both' ? '4 3' : undefined}
            vectorEffect="non-scaling-stroke"
            style={{ opacity: e === 'muted' ? mutedOpacity(dimmed) : 1, transition: reduced ? 'none' : `opacity ${areaDim ? 350 : 150}ms` }}
          />
        );
      })}
    </g>
  );
}
