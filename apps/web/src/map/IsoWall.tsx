import type { GymClimb, GymWall, LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { memo, useEffect, useRef } from 'react';
import type { Face } from '@vekt/geometry';
import { densityToLevel, type Ink } from '../design/patterns';
import { layerMood, mutedOpacity, type TierName } from './model';
import { bandQuad, type Band } from './logReaction';
import { IndividualFace, PrintFace, PrintTop, bandScreenId, blendAxis, blendId, faceStyle, individualInks, inkFor, type MapView, type Viewer } from './print';
import { twinNumbers } from './twins';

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
  /** A wall is selected: a muted wall drops to 32 %, not the hover 45 %. */
  dimmed?: boolean;
  /** The dim comes from framing an area, not from a wall: it fades over 350 ms. */
  areaDim?: boolean;
  /** The climb picked in the sheet: its tick prints larger. */
  pickedClimbId?: string | null;
  /** Bands the log reaction printed on this wall, each on one face. */
  bands?: Band[];
  /** Your ink's flood screen sits over the faces (the log reaction's, until the server confirms the flip). */
  flood?: boolean;
  /** The server flipped this wall unpredicted just after a log here: a 150 ms cross-fade, not the wipe. */
  quietFlip?: boolean;
  /** Individual view: each held wall prints its holder's ink blending into the runner-up's. */
  view?: MapView;
};

/** The clip the flood sweeps up: a rect over the wall's faces, moved by transform. */
function FloodClip({ id, faces }: { id: string; faces: Face[] }) {
  const all = faces.flatMap((f) => f.pts);
  const [x0, y0] = [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1]))];
  const [x1, y1] = [Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))];
  return (
    <clipPath id={id}>
      <rect data-flood-clip x={x0 - 2} y={y0 - 2} width={x1 - x0 + 4} height={y1 - y0 + 4} />
    </clipPath>
  );
}

/** A climb's band: paper, its hold colour as a halftone screen, a 1 px edge. Kept on its face through every turn. */
function BandMark({ band, face }: { band: Band; face: Face }) {
  const p = bandQuad(face.pts, band.t0, band.t1).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <g data-band={band.id} data-band-t={`${band.t0} ${band.t1}`} pointerEvents="none">
      <polygon data-band-poly points={p} fill="#F4F3EE" />
      <polygon data-band-poly points={p} fill={`url(#${bandScreenId(band.color)})`} />
      <polygon data-band-poly points={p} fill="none" stroke="#141414" strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </g>
  );
}

/** FADING walls get hatching over the printed faces (spec §8.1). */
const showFading = (wall: GymWall, layer: LayerStateDTO | undefined) => Boolean(layer) && wall.setStatus === 'turf' && layerMood(layer!) === 'FADING';

/** Pin ticks span z 10–30 around the pin (pins are projected at z 20, half wall height). */
const TICK = 10;

/**
 * One wall as an isometric block: lit and shaded side faces in dither, a paper cap,
 * hairline ink edges, and its climbs as hold-color ticks along the face.
 */
export const IsoWall = memo(function IsoWall({ wall, faces, viewer, climbs, inTier, tier, layer, mode, flipSeq = 0, emphasis, dimmed = false, areaDim = false, pickedClimbId = null, bands, flood = false, quietFlip = false, view = 'crew' }: Props) {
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
    const soft = reduced || quietFlip;
    const tween = gsap.fromTo(g, { opacity: 1 }, { opacity: 0, duration: soft ? 0.15 : 0.5, ease: soft ? 'none' : 'steps(5)' });
    return () => {
      tween.kill();
      gsap.set(g, { opacity: 0 });
    };
  }, [flipSeq, tier, reduced]);
  const clipId = `flood-${mode}-${wall.id}`;

  if (mode === 'shadow') {
    return (
      <g data-wall-id={wall.id} fill="var(--fg)">
        {faces.map((f) => (
          <polygon key={f.key} data-wk={f.key} display={f.hidden ? 'none' : undefined} points={pts(f)} />
        ))}
      </g>
    );
  }

  const live = climbs.filter(inTier).length;
  const stripped = wall.setStatus === 'stripped';
  const dash = stripped ? '3 3' : undefined;
  const inks = inkFor(wall.setStatus === 'turf' ? layer : undefined, viewer);
  const blend = view === 'individual' ? individualInks(wall.setStatus === 'turf' ? layer : undefined, viewer) : null;
  const axis = blend ? blendAxis(faces) : null;
  const base = mode === 'base';
  // The lifted wall and the hovered wall draw their edges at 1.25 px: the dense layer has no headroom.
  const edge = mode === 'lift' || (base && emphasis === 'hover') ? 1.25 : 1;
  const mood = layer && wall.setStatus === 'turf' ? layerMood(layer).toLowerCase() : undefined;

  return (
    <g
      data-wall-id={wall.id}
      data-tier-climbs={live}
      data-mood={mood}
      data-ink-a={blend?.a}
      data-ink-b={blend?.b ?? undefined}
      data-share={blend?.share.toFixed(2)}
      // Walls with nothing in this tier recede; the drawing stays whole.
      data-emphasis={base ? emphasis : undefined}
      style={{
        // `--rise` is the load-in's: it fades the wall in without fighting the opacity React owns.
        opacity: `calc(var(--rise, 1) * ${(live === 0 && mode === 'base' ? 0.42 : 1) * (emphasis === 'muted' ? mutedOpacity(dimmed) : 1)})`,
        transition: reduced ? 'none' : `opacity ${areaDim ? 350 : 150}ms`,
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
          data-hit
          d={prism.cap}
          fill="transparent"
          stroke="transparent"
          strokeWidth={22}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      )}
      {flood && <FloodClip id={clipId} faces={faces} />}
      <g data-faces>
        {faces.map((f) =>
          f.floor ? (
            // The platform between two ribs: paper under the wall's own light screen, so it reads as part
            // of the arch (and takes the holder's ink), not as the floor below.
            <g key={f.key} data-fk={f.key} data-floor>
              <polygon points={pts(f)} fill="#F4F3EE" />
              {blend ? <polygon points={pts(f)} fill={blend.a} fillOpacity={0.35} /> : <polygon points={pts(f)} fill={faceStyle(inks.faces, false).thin} />}
              <polygon points={pts(f)} fill="none" stroke="var(--fg)" strokeWidth={edge} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </g>
          ) : f.cap ? (
            <g key={f.key} data-fk={f.key} display={f.hidden ? 'none' : undefined}>
              <PrintTop face={f} top={inks.top} edge={edge} hex={blend?.a} />
            </g>
          ) : (
            <g key={f.key} data-fk={f.key} data-ink={blend ? undefined : inks.faces} display={f.hidden ? 'none' : undefined}>
              <polygon points={pts(f)} fill="var(--bg)" />
              {blend ? <IndividualFace face={f} blend={blend} axis={axis!} id={blendId(wall.id, f.key)} edge={edge} /> : <PrintFace face={f} ink={inks.faces} dash={dash} edge={edge} />}
              {stripped && <polygon points={pts(f)} fill={STRIPPED_HATCH} pointerEvents="none" />}
              {wall.setStatus === 'fresh' && <polygon points={pts(f)} fill={freshHatch(wall)} pointerEvents="none" />}
              {showFading(wall, layer) && <polygon data-hatch points={pts(f)} fill={HATCH} pointerEvents="none" />}
              {flood && (
                <polygon data-flood points={pts(f)} fill="url(#ht-d-c)" mask="url(#mUp)" clipPath={`url(#${clipId})`} opacity={0} pointerEvents="none" style={{ mixBlendMode: 'multiply' }} />
              )}
              {bands?.filter((b) => b.faceKey === f.key).map((b) => <BandMark key={b.id} band={b} face={f} />)}
            </g>
          ),
        )}
      </g>
      <g ref={wipe} data-flip-wipe={flipSeq} opacity={0} pointerEvents="none">
        {faces.filter((f) => !f.cap).map((f) => (
          <polygon key={f.key} data-wk={f.key} display={f.hidden ? 'none' : undefined} points={pts(f)} fill="url(#ht-d-v)" />
        ))}
      </g>
      {(() => {
        // The selected wall numbers its twin pins, matching the "#n" on the wall sheet's rows.
        const twins = mode === 'lift' ? twinNumbers(climbs) : null;
        return climbs.map((c, i) => {
        const p = wall.iso.pins[i];
        const twin = twins?.get(c.id);
        if (!p) return null;
        const on = inTier(c);
        const picked = c.id === pickedClimbId;
        const r = picked ? 5.6 : 3.5;
        return on ? (
          <g key={c.id} data-pin={c.spatialIndex} data-pin-i={i} data-picked={picked || undefined} transform={`translate(${p[0]} ${p[1]})`}>
            {picked && (
              <circle cx={0} cy={0} r={r + 3.2} fill="none" stroke="var(--indigo)" strokeWidth={1.75} vectorEffect="non-scaling-stroke" />
            )}
            <circle cx={0} cy={0} r={r + 1.4} fill="#F4F3EE" />
            <circle
              cx={0}
              cy={0}
              r={r}
              fill={c.holdColor}
              stroke="#141414"
              strokeWidth={picked ? 1.65 : 1.25}
              vectorEffect="non-scaling-stroke"
            />
            {twin && (
              <text
                data-pin-twin={twin}
                x={r + 2}
                y={-r - 1}
                fontSize={8}
                fontWeight={700}
                fill="#141414"
                stroke="#F4F3EE"
                strokeWidth={2.5}
                paintOrder="stroke"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {twin}
              </text>
            )}
          </g>
        ) : (
          <g key={c.id} data-pin={c.spatialIndex} data-pin-i={i} transform={`translate(${p[0]} ${p[1]})`}>
            <line x1={0} x2={0} y1={-3.5} y2={3.5} stroke="var(--hair-strong)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          </g>
        );
        });
      })()}
    </g>
  );
});
