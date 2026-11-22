import type { GymClimb, GymWall, LayerStateDTO } from '@vekt/shared';
import { memo } from 'react';
import { densityToLevel, type Ink } from '../design/patterns';
import type { TierName } from './model';

/** Map-local dither tiles (they counter-scale with zoom so cells stay 2 px on screen). */
export const mapPattern = (ink: Ink, density: number) => `url(#map-${ink}-${densityToLevel(density)})`;
export const HATCH = 'url(#map-hatch)';

export type WallMode = 'base' | 'lift' | 'shadow';

type Props = {
  wall: GymWall;
  /** This wall's climbs in spatial order; climb i sits at iso pin i. */
  climbs: GymClimb[];
  inTier: (c: GymClimb) => boolean;
  tier: TierName;
  layer: LayerStateDTO | undefined;
  mode: WallMode;
};

// Neutral (no holder yet) faces: light ink, the shaded side twice as dense. A held layer
// floods the holder's ink by HELD %; contested overprints both inks (spec §8.1).
function faceFill(wall: GymWall, layer: LayerStateDTO | undefined, shade: number): string {
  if (wall.setStatus === 'fresh' || layer?.state === 'FRESH SET') return HATCH;
  if (wall.setStatus === 'stripped') return 'none';
  if (layer) {
    return mapPattern('cobalt', Math.max(0.125, layer.heldPct * (0.6 + 0.4 * shade)));
  }
  return mapPattern('ink', 0.125 + shade * 0.25);
}

/** Pin ticks span z 10–30 around the pin (pins are projected at z 20, half wall height). */
const TICK = 10;

/**
 * One wall as an isometric block: lit and shaded side faces in dither, a paper cap,
 * hairline ink edges, and its climbs as hold-color ticks along the face.
 */
export const IsoWall = memo(function IsoWall({ wall, climbs, inTier, tier, layer, mode }: Props) {
  const { prism } = wall;
  if (mode === 'shadow') {
    return (
      <g data-wall-id={wall.id} fill="var(--fg)">
        {prism.faces.map((f, i) => (
          <path key={i} d={f.d} />
        ))}
        <path d={prism.cap} />
      </g>
    );
  }

  const live = climbs.filter(inTier).length;
  const stripped = wall.setStatus === 'stripped';
  const edge = {
    stroke: 'var(--fg)',
    strokeWidth: mode === 'lift' ? 1.25 : 1,
    vectorEffect: 'non-scaling-stroke' as const,
    strokeLinejoin: 'round' as const,
    strokeDasharray: stripped ? '3 3' : undefined,
  };
  const base = mode === 'base';

  return (
    <g
      data-wall-id={wall.id}
      data-tier-climbs={live}
      // Walls with nothing in this tier recede; the drawing stays whole.
      opacity={live === 0 && mode === 'base' ? 0.42 : 1}
      {...(base && {
        role: 'button',
        tabIndex: 0,
        'aria-label': `${wall.name}, ${live} ${tier} climbs`,
      })}
      className={base ? 'map-wall' : undefined}
    >
      {base && (
        // Generous invisible hit area: thin walls are hard to tap.
        <path
          d={prism.cap}
          fill="transparent"
          stroke="transparent"
          strokeWidth={22}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      )}
      {prism.faces.map((f, i) => (
        <g key={i}>
          {/* Paper first so the block is opaque: walls behind it, and its shadow, stay hidden. */}
          <path d={f.d} fill="var(--bg)" />
          <path data-face d={f.d} fill={faceFill(wall, layer, f.shade)} {...edge} />
        </g>
      ))}
      <path d={prism.cap} fill="var(--bg)" {...edge} />
      {climbs.map((c, i) => {
        const p = wall.iso.pins[i];
        if (!p) return null;
        const on = inTier(c);
        return on ? (
          <g key={c.id} data-pin={c.spatialIndex}>
            <line
              x1={p[0]}
              x2={p[0]}
              y1={p[1] - TICK}
              y2={p[1] + TICK}
              stroke="var(--fg)"
              strokeWidth={4.5}
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={p[0]}
              x2={p[0]}
              y1={p[1] - TICK + 1.5}
              y2={p[1] + TICK - 1.5}
              stroke={c.holdColor}
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        ) : (
          <line
            key={c.id}
            data-pin={c.spatialIndex}
            x1={p[0]}
            x2={p[0]}
            y1={p[1] - TICK / 2}
            y2={p[1] + TICK / 2}
            stroke="var(--hair-strong)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </g>
  );
});
