import type { GymClimb, GymWall, LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { memo, useEffect, useRef } from 'react';
import type { Face } from '@vekt/geometry';
import { densityToLevel, type Ink } from '../design/patterns';
import { graded, layerMood, mutedOpacity, restOpacity } from './model';
import { BEING_SET } from './zoneText';
import { IndividualFace, PrintFace, PrintTop, blendAxis, blendId, faceStyle, facesRight, individualInks, inkFor, type MapView, type Viewer } from './print';
import { twinNumbers } from './twins';
import { PAINT_EDGE, deckTone, edgePath, faceShapes, shapePoints, sideTone, type WallPaint } from './wallColours';
import { axisOf, pieceOf } from './wallCut';
import type { WallLook } from './wallLook';
import { GAP, RIM, encodeRuns, encodeWeights, pathOf, pointsOf, rimRuns, trimRun, trimmedCap, type WallTop } from './wallTops';

/** Map-local dither tiles (they counter-scale with zoom so cells stay 2 px on screen). */
export const mapPattern = (ink: Ink, density: number) => `url(#map-${ink}-${densityToLevel(density)})`;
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
  /** Your ink's flood screen sits over the faces (the log reaction's, until the server confirms the flip). */
  flood?: boolean;
  /** The server flipped this wall unpredicted just after a log here: a 150 ms cross-fade, not the wipe. */
  quietFlip?: boolean;
  /** Individual view: each held wall prints its holder's ink blending into the runner-up's. */
  view?: MapView;
  /** The Crew Map's walls: outline and paper, no territory ink. The prize there is the section floor. */
  plain?: boolean;
  /** Plain, clean walls (owner 2026-12-11): solid faces with a light and a darker side, no hatching, duotone or halftone. The game-off climber map. */
  flat?: boolean;
  /** A flat wall's paint: the real wall's colours. */
  paint?: WallPaint;
  /** The map-first zone colour on this wall's top (wallTops.ts). Needs `k`, the zoom the base layer is drawn at. */
  top?: WallTop;
  k?: number;
  /** The Territory map (wallLook.ts): the wall in its holder's colour, with no lines at its small bends and no coloured top line. */
  look?: WallLook;
};

/** A wall that changes hands, and the Territory switch, ease from one colour to the other. */
const RECOLOUR = { transition: 'fill 500ms, stroke 500ms' };

/**
 * A cap face's coloured top (wallTops.ts). A thin cap is filled whole, less half a gap at each edge it shares with a neighbouring
 * zone, and nothing more, so it never leaves the wall. A thick cap (Pearl) keeps its own top and gets a band just inside its
 * outline, RIM map units wide. Both carry `data-zone-edge`; the shapes that are not the plain cap are rewritten by turnDom on a turn.
 */
export function CapTop({ f, top, wallId, k, mode }: { f: Face; top: WallTop; wallId: string; k: number; mode: WallMode }) {
  const part = top.parts[Number.parseInt(f.key.split('.')[0]!, 10)];
  if (!part) return null;
  const mark = { 'data-zone-edge': wallId, 'data-family': top.family, 'data-part': f.key };
  if (part.kind === 'block' && !part.thin) {
    const { runs, closed } = rimRuns(part.n, part.shared);
    // Each open run is cut back half a gap at both ends; a closed one (no neighbour) goes all the way round.
    const unit = (i: number) => Array.from({ length: part.n }, (_, j) => (j === i ? 1 : 0));
    const laid = closed ? runs.map((r) => r.map(unit)) : runs.flatMap((r) => { const t = trimRun(f.pts, part.n, r, GAP / 2 / k); return t ? [t] : []; });
    if (laid.length === 0) return null;
    const id = `top-${mode}-${wallId}-${f.key}`;
    return (
      <>
        <clipPath id={id}>
          <polygon points={pts(f)} />
        </clipPath>
        <path
          {...mark}
          data-top-runs={encodeRuns(laid)}
          data-top-n={part.n}
          data-top-closed={closed ? '1' : undefined}
          d={pathOf(laid, closed, f.pts)}
          fill="none"
          stroke={top.colour}
          style={RECOLOUR}
          strokeWidth={2 * RIM}
          strokeLinejoin="miter"
          clipPath={`url(#${id})`}
        />
      </>
    );
  }
  const n = part.kind === 'block' ? part.n : f.pts.length;
  const shared = part.kind === 'block' ? part.shared : [];
  // Less half a gap from each shared edge; a cap too short for that stays whole.
  const trimmed = shared.length > 0 ? trimmedCap(f.pts, n, shared, GAP / 2 / k) : null;
  // `stroke` names the colour for the tests (DESIGN_HANDOFF: data-zone-edge); at width 0 it draws nothing outside the cap.
  const common = { ...mark, fill: top.colour, stroke: top.colour, strokeWidth: 0, style: RECOLOUR };
  return trimmed ? <polygon {...common} data-top-poly={encodeWeights(trimmed)} data-top-n={n} points={pointsOf(trimmed, f.pts)} /> : <polygon {...common} points={pts(f)} />;
}

/** How thick the bright line between two climbers' colours is, and how far it wavers (map units). */
const FRONT = 1.2;
const WAVER = 1.1;
/** The bright line on a face `span` units long, crossing it at `x`: a ragged edge, so it reads as a front and not as a corner. */
export function frontUv(x: number, span: number, thick = FRONT, waver = WAVER): number[] {
  const side = (s: number) => [0, 1, 2, 3, 4, 5, 6].map((i) => [x + ((i % 2 ? waver : -waver) + s * thick) / span, i / 6] as const);
  return [...side(-1), ...side(1).reverse()].flat();
}

/** One face of a wall on the Territory map: its holder's colour, the runner-up's stretch, the front between them, then the edges. */
function TerritoryFace({ wall, f, look, edge, dash }: { wall: GymWall; f: Face; look: WallLook; edge: number; dash?: string }) {
  const tone = (p: WallPaint) => (f.cap ? { fill: p.cap } : { fill: sideTone(p.base, f.pts), 'data-tones': p.base.join(' ') });
  const own = tone(look.paint);
  let second = null;
  if (look.rival) {
    const axis = axisOf(wall);
    const [from, to] = look.rival.band.map(axis.at) as [number, number];
    const cut = from <= axis.at(0) ? to : from;
    const piece = pieceOf(wall, f, from, to);
    const theirs = { ...tone(look.rival.paint), stroke: tone(look.rival.paint).fill, strokeWidth: 1, vectorEffect: 'non-scaling-stroke' as const };
    const half = FRONT * 0.9;
    const line = pieceOf(wall, f, cut - half, cut + half);
    const span = f.ends ? Math.hypot(f.ends[1][0] - f.ends[0][0], f.ends[1][1] - f.ends[0][1]) : 0;
    const n = f.pts.length;
    const at = line && 'uv' in line ? (line.uv[0]! + line.uv[2]!) / 2 : 0;
    second = (
      <>
        {piece && ('uv' in piece ? <polygon {...theirs} data-uv={piece.uv.join(' ')} points={shapePoints(f.pts, piece.uv)} /> : <polygon {...theirs} data-top-poly={encodeWeights(piece.w)} data-top-n={n} points={pointsOf(piece.w, f.pts)} />)}
        {line &&
          ('w' in line ? (
            <polygon data-front="" fill="#FFFFFF" data-top-poly={encodeWeights(line.w)} data-top-n={n} points={pointsOf(line.w, f.pts)} />
          ) : (
            (() => {
              const uv = f.cap ? line.uv : frontUv(at, span);
              return <polygon data-front="" fill="#FFFFFF" data-uv={uv.join(' ')} points={shapePoints(f.pts, uv)} />;
            })()
          ))}
      </>
    );
  }
  return (
    <>
      {/* Its own colour round the edge too, so no gap shows where a line was left out. */}
      <polygon {...own} stroke={own.fill} strokeWidth={1} vectorEffect="non-scaling-stroke" points={pts(f)} />
      {second}
      <path data-outline="" d={edgePath(f.pts, f.soft)} fill="none" stroke={PAINT_EDGE} strokeWidth={edge} strokeDasharray={f.cap ? undefined : dash} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </>
  );
}

/** A flat side's fill: the side facing right reads lighter than the one facing left, so the wall keeps its depth. */
export const flatFace = (right: boolean) => `color-mix(in srgb, var(--fg) ${right ? 12 : 22}%, var(--bg))`;

/** Selection: the picked climb's ring (the selected wall itself lifts, with no coloured top: DESIGN.md, 2026-11-28). Never indigo, which only ever means you or your crew. */
export const CITRON = '#E5D849';
const PAPER = '#F4F3EE';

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

/** Pin ticks span z 10–30 around the pin (pins are projected at z 20, half wall height). */
const TICK = 10;

/**
 * One wall as an isometric block: lit and shaded side faces in dither, a paper cap,
 * hairline ink edges, and its climbs as hold-color ticks along the face.
 */
export const IsoWall = memo(function IsoWall({ wall, faces, viewer, climbs, layer, mode, flipSeq = 0, emphasis, dimmed = false, areaDim = false, pickedClimbId = null, flood = false, quietFlip = false, view = 'crew', plain = false, flat = false, paint, top, k, look }: Props) {
  const { prism } = wall;
  const wipe = useRef<SVGGElement>(null);
  const reduced = useReducedMotion() ?? false;
  // Holder flipped: a dither wipe over the faces, 500 ms in stepped cells (a 150 ms crossfade when
  // motion is reduced). Only a real flip counts: the counter rising.
  const seen = useRef(flipSeq);
  useEffect(() => {
    const prev = seen.current;
    seen.current = flipSeq;
    const g = wipe.current;
    // The Territory map has already played a wall I took (capture/TerritoryLayer.tsx).
    if (!g || flipSeq <= prev || (look && layer?.holder && layer.holder.userId === viewer.userId)) return;
    gsap.killTweensOf(g);
    const soft = reduced || quietFlip;
    // The wipe is in the drawing only while it plays (see the group's `display`).
    const rest = () => {
      g.style.display = '';
    };
    g.style.display = 'inline';
    const tween = gsap.fromTo(g, { opacity: 1 }, { opacity: 0, duration: soft ? 0.15 : 0.5, ease: soft ? 'none' : 'steps(5)', onComplete: rest });
    return () => {
      tween.kill();
      gsap.set(g, { opacity: 0 });
      rest();
    };
  }, [flipSeq, reduced]);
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

  const live = climbs.filter(graded).length;
  const stripped = wall.setStatus === 'stripped';
  // The map-first map (zone tops) draws a stripped wall solid, with a grey top and its "Being reset" label (ZoneEdges.tsx).
  const dash = stripped && !top ? '3 3' : undefined;
  const held = wall.setStatus === 'turf' && !plain && !flat ? layer : undefined;
  const inks = inkFor(held, viewer);
  const blend = view === 'individual' && !plain && !flat ? individualInks(held, viewer) : null;
  const axis = blend ? blendAxis(faces) : null;
  const base = mode === 'base';
  // The lifted wall and the hovered wall draw their edges at 1.25 px: the dense layer has no headroom.
  const edge = mode === 'lift' || (base && emphasis === 'hover') ? 1.25 : 1;
  const mood = layer && wall.setStatus === 'turf' ? layerMood(layer).toLowerCase() : undefined;

  return (
    <g
      data-wall-id={wall.id}
      data-graded-climbs={live}
      data-mood={mood}
      data-ink-a={blend?.a}
      data-ink-b={blend?.b ?? undefined}
      data-share={blend?.share.toFixed(2)}
      // Walls with no graded climbs recede on the old map (restOpacity); the drawing stays whole.
      data-emphasis={base ? emphasis : undefined}
      style={{
        // `--rise` is the load-in's: it fades the wall in without fighting the opacity React owns.
        opacity: `calc(var(--rise, 1) * ${restOpacity(live, mode === 'base', top !== undefined) * (emphasis === 'muted' ? mutedOpacity(dimmed) : 1)})`,
        transition: reduced ? 'none' : `opacity ${areaDim ? 350 : 150}ms`,
        // Chrome rings a focused SVG group in white even when the focus came from a finger or from the sheet handing it
        // back (tokens.css takes the ring off keyboard focus only): on the map-first map it framed the wall after a tap.
        // Keyboard focus still shows as the thicker edge (tokens.css). The switch-off maps are left as they were.
        outline: top ? 'none' : undefined,
      }}
      {...(base && {
        role: 'button',
        tabIndex: 0,
        'aria-label': `${wall.name}, ${live} ${live === 1 ? 'climb' : 'climbs'}${wall.beingSet ? `, ${BEING_SET.toLowerCase()}` : ''}${wall.setStatus === 'turf' && layer ? `, ${Math.round(layer.heldPct * 100)}% ${layerMood(layer).toLowerCase()}` : ''}`,
      })}
      className={base ? 'map-wall' : undefined}
    >
      {base && (
        // Generous invisible hit area: thin walls are hard to tap. 40 px across, about a thumb (owner 2026-12-11).
        <path
          data-hit
          d={prism.cap}
          fill="transparent"
          stroke="transparent"
          strokeWidth={40}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      )}
      {flood && <FloodClip id={clipId} faces={faces.filter((f) => !f.hidden)} />}
      <g data-faces>
        {faces.map((f) =>
          f.floor ? (
            // The platform between two ribs: paper under the wall's own light screen, so it reads as part
            // of the arch (and takes the holder's ink), not as the floor below. On the map-first map (a wall with a
            // zone top) it is edged as the painted faces are: in the page's ink, its corners showed as white slivers
            // under the arch. The switch-off maps (the game-off map, the climb page's wall) keep the page's ink.
            <g key={f.key} data-fk={f.key} data-floor>
              <polygon points={pts(f)} fill={look ? deckTone(look.paint) : 'var(--tile)'} />
              {flat ? null : blend ? <polygon points={pts(f)} fill={blend.a} fillOpacity={0.35} /> : <polygon points={pts(f)} fill={faceStyle(inks.faces, false).thin} />}
              <polygon points={pts(f)} fill="none" stroke={look || (flat && paint && top) ? PAINT_EDGE : 'var(--fg)'} strokeWidth={edge} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </g>
          ) : look ? (
            <g key={f.key} data-fk={f.key} data-flat-face display={f.hidden ? 'none' : undefined}>
              <TerritoryFace wall={wall} f={f} look={look} edge={edge} dash={dash} />
            </g>
          ) : flat && paint ? (
            // A painted wall: the wall's colour, its white and grey shapes, then the edge on top.
            <g key={f.key} data-fk={f.key} data-flat-face display={f.hidden ? 'none' : undefined}>
              <polygon points={pts(f)} fill={f.cap ? paint.cap : paint.base[facesRight(f) ? 0 : 1]} />
              {!f.cap &&
                faceShapes(paint, f.key, f.span).map((s, i) => (
                  <polygon key={i} data-uv={s.uv.join(' ')} points={shapePoints(f.pts, s.uv)} fill={paint[s.paint]![facesRight(f) ? 0 : 1]} />
                ))}
              <polygon points={pts(f)} fill="none" stroke={PAINT_EDGE} strokeWidth={edge} strokeDasharray={f.cap ? undefined : dash} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              {f.cap && top && k !== undefined && <CapTop f={f} top={top} wallId={wall.id} k={k} mode={mode} />}
            </g>
          ) : flat ? (
            <g key={f.key} data-fk={f.key} data-flat-face display={f.hidden ? 'none' : undefined}>
              <polygon
                points={pts(f)}
                fill={f.cap ? 'var(--bg)' : flatFace(facesRight(f))}
                stroke="var(--fg)"
                strokeWidth={edge}
                strokeDasharray={f.cap ? undefined : dash}
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
              />
            </g>
          ) : f.cap ? (
            <g key={f.key} data-fk={f.key} display={f.hidden ? 'none' : undefined}>
              <PrintTop face={f} top={inks.top} edge={edge} hex={blend?.a} />
            </g>
          ) : (
            <g key={f.key} data-fk={f.key} data-ink={blend ? undefined : inks.faces} display={f.hidden ? 'none' : undefined}>
              <polygon points={pts(f)} fill="var(--tile)" />
              {blend ? <IndividualFace face={f} blend={blend} axis={axis!} id={blendId(wall.id, f.key)} edge={edge} /> : <PrintFace face={f} ink={inks.faces} dash={dash} edge={edge} />}
              {stripped && <polygon points={pts(f)} fill={STRIPPED_HATCH} pointerEvents="none" />}
              {wall.setStatus === 'fresh' && <polygon points={pts(f)} fill={freshHatch(wall)} pointerEvents="none" />}
              {flood && (
                <polygon data-flood points={pts(f)} fill="url(#ht-d-c)" mask="url(#mUp)" clipPath={`url(#${clipId})`} opacity={0} pointerEvents="none" style={{ mixBlendMode: 'multiply' }} />
              )}
            </g>
          ),
        )}
      </g>
      {/* Out of the drawing at rest: Safari paints a halftone fill even at opacity 0, and with one on every wall
          that made each frame of a turn take twice as long (33 ms against 17 on the Silver Street map). */}
      <g ref={wipe} data-flip-wipe={flipSeq} opacity={0} display="none" pointerEvents="none">
        {faces.filter((f) => !f.cap).map((f) => (
          <polygon key={f.key} data-wk={f.key} display={f.hidden ? 'none' : undefined} points={pts(f)} fill="url(#ht-d-v)" />
        ))}
      </g>
      {(() => {
        // Walls carry no climb marks (DESIGN.md, 2026-11-28): the selected wall's tile lists its climbs.
        // The one mark left is the climb picked in the sheet, so a row can still be found on the wall.
        const twins = mode === 'lift' ? twinNumbers(climbs) : null;
        return climbs.map((c, i) => {
        const p = wall.iso.pins[i];
        const twin = twins?.get(c.id);
        if (!p || c.id !== pickedClimbId) return null;
        const r = 5.6;
        return (
          <g key={c.id} data-pin={c.spatialIndex} data-pin-i={i} data-picked transform={`translate(${p[0]} ${p[1]})`}>
            <circle cx={0} cy={0} r={r + 3.2} fill="none" stroke={CITRON} strokeWidth={1.75} vectorEffect="non-scaling-stroke" />
            <circle cx={0} cy={0} r={r} fill={c.holdColor} stroke={PAPER} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
            {twin && (
              <text
                data-pin-twin={twin}
                x={r + 2}
                y={-r - 1}
                fontSize={8}
                fontWeight={600}
                fill="#171326"
                stroke={PAPER}
                strokeWidth={2.5}
                paintOrder="stroke"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {twin}
              </text>
            )}
          </g>
        );
        });
      })()}
    </g>
  );
});
