import type { GymClimb, GymWall, LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { memo, useEffect, useRef } from 'react';
import type { Face } from '@vekt/geometry';
import { densityToLevel, type Ink } from '../design/patterns';
import { layerMood, type TierName } from './model';
import { PrintFace, PrintTop, inkFor, type Viewer } from './print';

/** Map-local dither tiles (they counter-scale with zoom so cells stay 2 px on screen). */
export const mapPattern = (ink: Ink, density: number) => `url(#map-${ink}-${densityToLevel(density)})`;
export const HATCH = 'url(#map-hatch)';
/** STRIPPED walls: sparse hatching the other way, under a dashed edge. */
export const STRIPPED_HATCH = 'url(#map-hatch-stripped)';
export const FRESH_STEPS = 4;
/** FRESH SET walls: 45° hatching that tightens in steps as the shared bar fills (spec §8.1). */
export const freshHatch = (wall: GymWall) =>
  `url(#map-hatch-fresh-${Math.min(FRESH_STEPS - 1, Math.floor(((wall.freshTarget ? wall.freshProgress / wall.freshTarget : 0) || 0) * FRESH_STEPS))})`;

const pts = (f: Face) => f.pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

export type WallMode = 'base' | 'lift' | 'shadow';

type Props = {
  wall: GymWall;
  /** The wall's faces at the map's view, back to front. */
  faces: Face[];
  viewer: Viewer;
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

/** FADING walls get hatching over the printed faces (spec §8.1). */
const showFading = (wall: GymWall, layer: LayerStateDTO | undefined) => Boolean(layer) && wall.setStatus === 'turf' && layerMood(layer!) === 'FADING';

/** Pin ticks span z 10–30 around the pin (pins are projected at z 20, half wall height). */
const TICK = 10;

/**
 * One wall as an isometric block: lit and shaded side faces in dither, a paper cap,
 * hairline ink edges, and its climbs as hold-color ticks along the face.
 */
export const IsoWall = memo(function IsoWall({ wall, faces, viewer, climbs, inTier, tier, layer, mode, flipSeq = 0, emphasis }: Props) {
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
        {faces.map((f, i) => (
          <polygon key={i} points={pts(f)} />
        ))}
      </g>
    );
  }

  const live = climbs.filter(inTier).length;
  const stripped = wall.setStatus === 'stripped';
  const dash = stripped ? '3 3' : undefined;
  const inks = inkFor(wall.setStatus === 'turf' ? layer : undefined, viewer);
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
      {faces.map((f, i) =>
        f.cap ? (
          <PrintTop key={i} face={f} top={inks.top} edge={mode === 'lift' ? 1.25 : 1} />
        ) : (
          <g key={i}>
            <polygon points={pts(f)} fill="var(--bg)" />
            <PrintFace face={f} ink={inks.faces} dash={dash} edge={mode === 'lift' ? 1.25 : 1} />
            {stripped && <polygon points={pts(f)} fill={STRIPPED_HATCH} pointerEvents="none" />}
            {wall.setStatus === 'fresh' && <polygon points={pts(f)} fill={freshHatch(wall)} pointerEvents="none" />}
            {showFading(wall, layer) && <polygon data-hatch points={pts(f)} fill={HATCH} pointerEvents="none" />}
          </g>
        ),
      )}
      <g ref={wipe} data-flip-wipe={flipSeq} opacity={0} pointerEvents="none">
        {faces.filter((f) => !f.cap).map((f, i) => (
          <polygon key={i} points={pts(f)} fill="url(#ht-d-v)" />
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
