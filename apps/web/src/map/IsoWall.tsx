import type { GymClimb, GymWall, LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { memo, useEffect, useRef } from 'react';
import { densityToLevel, type Ink } from '../design/patterns';
import { layerDensity, layerMood, type TierName } from './model';

/** Map-local dither tiles (they counter-scale with zoom so cells stay 2 px on screen). */
export const mapPattern = (ink: Ink, density: number) => `url(#map-${ink}-${densityToLevel(density)})`;
export const HATCH = 'url(#map-hatch)';
/** STRIPPED walls: sparse hatching the other way, under a dashed edge. */
export const STRIPPED_HATCH = 'url(#map-hatch-stripped)';
export const FRESH_STEPS = 4;
/** FRESH SET walls: 45° hatching that tightens in steps as the shared bar fills (spec §8.1). */
export const freshHatch = (wall: GymWall) =>
  `url(#map-hatch-fresh-${Math.min(FRESH_STEPS - 1, Math.floor(((wall.freshTarget ? wall.freshProgress / wall.freshTarget : 0) || 0) * FRESH_STEPS))})`;

export type WallMode = 'base' | 'lift' | 'shadow';

type Props = {
  wall: GymWall;
  /** This wall's climbs in spatial order; climb i sits at iso pin i. */
  climbs: GymClimb[];
  inTier: (c: GymClimb) => boolean;
  tier: TierName;
  layer: LayerStateDTO | undefined;
  mode: WallMode;
  /** Bumps each time this layer's holder flips; the wall plays a dither wipe on every change. */
  flipSeq?: number;
  /** Mouse hover: 'hover' deepens the faces, 'muted' fades the wall. */
  emphasis?: 'hover' | 'muted';
};

// Neutral (no holder yet) faces: light ink, the shaded side twice as dense. A held layer
// floods the holder's ink by HELD %; contested overprints vermilion and cobalt, fading thins
// the ink and adds hatching on top (spec §8.1).
function faceFill(wall: GymWall, layer: LayerStateDTO | undefined, shade: number, boost = 0): string {
  if (wall.setStatus === 'fresh') return freshHatch(wall);
  if (wall.setStatus === 'stripped') return STRIPPED_HATCH;
  if (layer) return mapPattern('cobalt', Math.min(1, layerDensity(layer, shade) + boost));
  return mapPattern('ink', Math.min(1, 0.125 + shade * 0.25 + boost));
}

/** Second ink laid over the face: solid vermilion under the cobalt dither when contested (both inks read at once), hatching when fading. */
function faceOverprint(wall: GymWall, layer: LayerStateDTO | undefined): { under?: string; over?: string } {
  if (!layer || wall.setStatus !== 'turf') return {};
  const mood = layerMood(layer);
  if (mood === 'CONTESTED') return { under: mapPattern('vermilion', 1) };
  if (mood === 'FADING') return { over: HATCH };
  return {};
}

/** Pin ticks span z 10–30 around the pin (pins are projected at z 20, half wall height). */
const TICK = 10;

/**
 * One wall as an isometric block: lit and shaded side faces in dither, a paper cap,
 * hairline ink edges, and its climbs as hold-color ticks along the face.
 */
export const IsoWall = memo(function IsoWall({ wall, climbs, inTier, tier, layer, mode, flipSeq = 0, emphasis }: Props) {
  const { prism } = wall;
  const wipe = useRef<SVGGElement>(null);
  const reduced = useReducedMotion() ?? false;
  // Holder flipped: a dither wipe over the faces, 500 ms in stepped cells (a 150 ms crossfade when
  // motion is reduced). Only a real flip counts: the counter rising while the tier is unchanged.
  // Switching tier swaps in another layer's counter, which must not replay the wipe.
  const seen = useRef({ tier, seq: flipSeq });
  useEffect(() => {
    const prev = seen.current;
    seen.current = { tier, seq: flipSeq };
    const g = wipe.current;
    if (!g || prev.tier !== tier || flipSeq <= prev.seq) return;
    gsap.killTweensOf(g);
    const tween = gsap.fromTo(g, { opacity: 1 }, { opacity: 0, duration: reduced ? 0.15 : 0.5, ease: reduced ? 'none' : 'steps(5)' });
    return () => {
      tween.kill();
      gsap.set(g, { opacity: 0 });
    };
  }, [flipSeq, tier, reduced]);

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
  const mood = layer && wall.setStatus === 'turf' ? layerMood(layer).toLowerCase() : undefined;

  return (
    <g
      data-wall-id={wall.id}
      data-tier-climbs={live}
      data-mood={mood}
      // Walls with nothing in this tier recede; the drawing stays whole.
      data-emphasis={base ? emphasis : undefined}
      style={{
        opacity: (live === 0 && mode === 'base' ? 0.42 : 1) * (emphasis === 'muted' ? 0.45 : 1),
        transition: reduced ? 'none' : 'opacity 150ms',
      }}
      {...(base && {
        role: 'button',
        tabIndex: 0,
        'aria-label': `${wall.name}, ${live} ${tier} climbs${wall.setStatus === 'turf' && layer ? `, ${Math.round(layer.heldPct * 100)}% ${layerMood(layer).toLowerCase()}${layer.unitKind === 'region' ? ', pooled with its region' : ''}` : ''}`,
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
          {faceOverprint(wall, layer).under && (
            <path d={f.d} fill={faceOverprint(wall, layer).under} />
          )}
          <path data-face d={f.d} fill={faceFill(wall, layer, f.shade, emphasis === 'hover' ? 0.25 : 0)} {...edge} />
          {faceOverprint(wall, layer).over && (
            <path data-hatch d={f.d} fill={faceOverprint(wall, layer).over} pointerEvents="none" />
          )}
        </g>
      ))}
      <path d={prism.cap} fill="var(--bg)" {...edge} />
      <g ref={wipe} data-flip-wipe={flipSeq} opacity={0} pointerEvents="none">
        {prism.faces.map((f, i) => (
          <path key={i} d={f.d} fill={mapPattern('vermilion', 0.75)} />
        ))}
      </g>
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
