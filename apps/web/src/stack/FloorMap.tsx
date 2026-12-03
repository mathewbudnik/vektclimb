import { divisionMeta, type GymPayload, type LayerStateDTO } from '@vekt/shared';
import { useReducedMotion } from 'motion/react';
import { memo, useMemo } from 'react';
import { FloorLines } from '../map/FloorLines';
import { FloorZones, type ZoneInk } from '../map/FloorZones';
import { project } from '../map/geometry';
import { MapPatterns } from '../map/GymMap';
import { type Pt, type TierName } from '../map/model';
import { COLOR, PrintPatterns, facesRight, inkFor, type Inks, type Viewer } from '../map/print';
import type { Face } from '@vekt/geometry';
import { placeWall } from '../map/viewWalls';
import { pt, VIEW, type Plate } from './plate';

const AT = project(VIEW);
const NO_EMPHASIS = new Map<string, 'hover' | 'muted'>();
const tierForFloor = (floor: number): TierName => (floor <= 2 ? 'BASE' : floor <= 4 ? 'CORE' : floor <= 6 ? 'PRIME' : 'APEX');

type Props = { gym: GymPayload; plate: Plate; k: number; floor: number; layers: Map<string, LayerStateDTO>; viewer: Viewer };

/**
 * The gym drawn on the focused floor's plate: floor lines, zones and walls in the floor's tier ink,
 * plus the division's flourishes. Same local units as a slab's ink group; the walls rise above it.
 */
export const FloorMap = memo(function FloorMap({ gym, plate, k, floor, layers, viewer }: Props) {
  // Wall geometry is per gym; a floor change only re-inks.
  const placed = useMemo(() => gym.walls.map((w) => placeWall(w, VIEW)).sort((a, b) => a.wall.prism.depth - b.wall.prism.depth), [gym]);
  const walls = useMemo(() => placed.map((p) => p.wall), [placed]);
  const tier = tierForFloor(floor);
  const zoneInk = useMemo(() => {
    const ink = new Map<string, ZoneInk>();
    for (const { wall } of placed) {
      const { top } = inkFor(wall.setStatus === 'turf' ? layers.get(`${wall.id}:${tier}`) : undefined, viewer);
      if (top) ink.set(wall.id, top);
    }
    return ink;
  }, [placed, layers, tier, viewer]);
  const meta = divisionMeta(floor);
  // Walls are cut from the slab's own material, the same in Light and Dark: pale on light divisions, lit rock on dark ones.
  const paper = meta.dark ? `color-mix(in srgb, ${meta.rimLight} 22%, ${meta.topFill})` : '#FFFFFF';
  const line = meta.dark ? meta.rimLight : meta.rimDark;
  return (
    <g data-map={floor} transform={`scale(${k})`}>
      <PrintPatterns k={k} />
      <MapPatterns k={k} />
      <defs>
        <clipPath id="plane-plate">
          {/* In the walls' own (projected) units: it clips inside the plate's translate. */}
          <polygon points={plate.corners.map(([x, y]) => pt([x + plate.ox, y + plate.oy])).join(' ')} />
        </clipPath>
      </defs>
      <Flourish floor={floor} plate={plate} k={k} />
      <g transform={`translate(${-plate.ox} ${-plate.oy})`}>
        <g opacity={meta.dark ? 0.58 : 1}>
          <g clipPath="url(#plane-plate)">
            <FloorLines lines={plate.lines} at={AT} />
          </g>
          <FloorZones walls={walls} emphasis={NO_EMPHASIS} zoneInk={zoneInk} at={AT} />
        </g>
        {placed.map(({ wall, faces }) => (
          <SlabWall key={wall.id} id={wall.id} faces={faces} ink={inkFor(wall.setStatus === 'turf' ? layers.get(`${wall.id}:${tier}`) : undefined, viewer).faces} paper={paper} line={line} />
        ))}
      </g>
    </g>
  );
});

const facePts = (f: Face) => f.pts.map(pt).join(' ');

/**
 * A wall at ladder size: paper faces and a hairline edge, and the holder's ink as one flat tone. The map's
 * halftone screens keep their dot size on screen, so on a wall a quarter of the map's size they would
 * fill it solid; flat tones read at any size and need no masks.
 */
const SlabWall = memo(function SlabWall({ id, faces, ink, paper, line }: { id: string; faces: Face[]; ink: Inks['faces']; paper: string; line: string }) {
  const tone = (f: Face) => {
    if (ink === 'k') return null;
    const main = ink === 'both' ? (facesRight(f) ? 'v' : 'c') : ink;
    return { fill: COLOR[main], opacity: f.cap ? 0.9 : facesRight(f) ? 0.75 : 0.6 };
  };
  return (
    <g data-wall={id} data-ink={ink}>
      {faces.map((f) => {
        if (f.hidden) return null;
        const t = tone(f);
        const p = facePts(f);
        return (
          <g key={f.key}>
            <polygon points={p} fill={paper} />
            {/* Unheld walls shade by the light: caps bright, faces turned right a step darker. */}
            {t ? <polygon points={p} fill={t.fill} fillOpacity={t.opacity} /> : !f.cap && <polygon points={p} fill={line} fillOpacity={facesRight(f) ? 0.3 : 0.14} />}
            <polygon points={p} fill="none" stroke={line} strokeWidth={1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
    </g>
  );
});

/**
 * The division's flourishes on its plate: Spectre+ rising sparks and energy bolts
 * (zero CSS blur/drop-shadow).
 */
const Flourish = memo(function Flourish({ floor, plate, k }: { floor: number; plate: Plate; k: number }) {
  const reduced = useReducedMotion() ?? false;
  const meta = divisionMeta(floor);
  const plateLocal = plate.corners.map(pt).join(' ');
  const innerPoly = (() => {
    const cx = plate.corners.reduce((s, p) => s + p[0], 0) / 4;
    const cy = plate.corners.reduce((s, p) => s + p[1], 0) / 4;
    return plate.corners.map(([x, y]) => pt([cx + (x - cx) * 0.88, cy + (y - cy) * 0.88])).join(' ');
  })();
  const corners = plate.corners;
  const topCorner = corners.reduce((a, b) => (b[1] < a[1] ? b : a));
  const rightCorner = corners.reduce((a, b) => (b[0] > a[0] ? b : a));
  const bottomCorner = corners.reduce((a, b) => (b[1] > a[1] ? b : a));
  const leftCorner = corners.reduce((a, b) => (b[0] < a[0] ? b : a));
  const finLen = 12 / k;
  const anim = !reduced;
  const edgeMidBottomRight: Pt = [(bottomCorner[0] + rightCorner[0]) / 2, (bottomCorner[1] + rightCorner[1]) / 2];
  const edgeMidBottomLeft: Pt = [(leftCorner[0] + bottomCorner[0]) / 2, (leftCorner[1] + bottomCorner[1]) / 2];
  const edgeMidTopRight: Pt = [(topCorner[0] + rightCorner[0]) / 2, (topCorner[1] + rightCorner[1]) / 2];

  return (
    <>
      {/* Spectre (5): dark obsidian-magenta inner trace + floating Riso Magenta ion sparks */}
      {floor === 5 && (
        <g pointerEvents="none">
          <polygon points={innerPoly} fill="none" stroke="#E82C8A" strokeWidth={1.6} vectorEffect="non-scaling-stroke" className={anim ? 'div-bolt-a' : undefined} />
          <g transform={`translate(${edgeMidTopRight[0]} ${edgeMidTopRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={3.2} fill="#FF94CA" className={anim ? 'div-mote-a' : undefined} />
          </g>
          <g transform={`translate(${edgeMidBottomLeft[0]} ${edgeMidBottomLeft[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={2.8} fill="#E82C8A" className={anim ? 'div-mote-b' : undefined} />
          </g>
        </g>
      )}

      {/* Jade (6): carved gold inner inlay + twinkling gold corner stars + rising emerald sparks */}
      {floor === 6 && (
        <g pointerEvents="none">
          <polygon points={innerPoly} fill="none" stroke="#DFB247" strokeWidth={1.8} vectorEffect="non-scaling-stroke" opacity={0.85} />
          <g transform={`translate(${topCorner[0]} ${topCorner[1]}) scale(${1 / k})`}>
            <path className={anim ? 'div-twinkle' : undefined} d="M0 -6 L1.8 -1.8 L6 0 L1.8 1.8 L0 6 L-1.8 1.8 L-6 0 L-1.8 -1.8 Z" fill="#FFE68C" />
          </g>
          <g transform={`translate(${bottomCorner[0]} ${bottomCorner[1]}) scale(${1 / k})`}>
            <path className={anim ? 'div-twinkle' : undefined} d="M0 -5 L1.5 -1.5 L5 0 L1.5 1.5 L0 5 L-1.5 1.5 L-5 0 L-1.5 -1.5 Z" fill="#70FFBA" />
          </g>
          <g transform={`translate(${edgeMidTopRight[0]} ${edgeMidTopRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={3.2} fill="#70FFBA" className={anim ? 'div-mote-a' : undefined} />
          </g>
          <g transform={`translate(${edgeMidBottomRight[0]} ${edgeMidBottomRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={3} fill="#FFE68C" className={anim ? 'div-mote-b' : undefined} />
          </g>
        </g>
      )}

      {/* Terranova (7): obsidian crimson corona outline + rising solar ember sparks */}
      {floor === 7 && (
        <g pointerEvents="none">
          <polygon points={innerPoly} fill="none" stroke="#FF6B3D" strokeWidth={2} vectorEffect="non-scaling-stroke" className={anim ? 'div-bolt-b' : undefined} />
          <g transform={`translate(${topCorner[0]} ${topCorner[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={3.4} fill="#FFB866" className={anim ? 'div-mote-a' : undefined} />
          </g>
          <g transform={`translate(${edgeMidBottomRight[0]} ${edgeMidBottomRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={3.2} fill="#FF4E2A" className={anim ? 'div-mote-b' : undefined} />
          </g>
          <g transform={`translate(${edgeMidTopRight[0]} ${edgeMidTopRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={2.8} fill="#FFE0A3" className={anim ? 'div-mote-a' : undefined} />
          </g>
        </g>
      )}

      {/* Alphane (8): prominent prismatic (cyan / magenta / gold) jagged arcs + plasma sparks */}
      {floor === 8 && (
        <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points={plateLocal} stroke={meta.gradient![1]} strokeWidth={2.8} vectorEffect="non-scaling-stroke" />
          <polygon points={innerPoly} stroke={meta.gradient![0]} strokeWidth={1.3} opacity={0.85} vectorEffect="non-scaling-stroke" className={anim ? 'div-bolt-b' : undefined} />
          <path
            className={anim ? 'div-bolt-a' : undefined}
            d={`M ${leftCorner[0] + (bottomCorner[0] - leftCorner[0]) * 0.14} ${leftCorner[1] + (bottomCorner[1] - leftCorner[1]) * 0.14} l ${8 / k} ${-6 / k} l ${6 / k} ${9 / k} l ${10 / k} ${-6 / k} l ${6 / k} ${7 / k}`}
            stroke={meta.gradient![0]}
            strokeWidth={2.4}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className={anim ? 'div-bolt-b' : undefined}
            d={`M ${bottomCorner[0] + (rightCorner[0] - bottomCorner[0]) * 0.35} ${bottomCorner[1] + (rightCorner[1] - bottomCorner[1]) * 0.35} l ${9 / k} ${-7 / k} l ${5 / k} ${8 / k} l ${9 / k} ${-6 / k}`}
            stroke={meta.gradient![2]}
            strokeWidth={2.4}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className={anim ? 'div-bolt-a' : undefined}
            d={`M ${topCorner[0] + (rightCorner[0] - topCorner[0]) * 0.25} ${topCorner[1] + (rightCorner[1] - topCorner[1]) * 0.25} l ${7 / k} ${5 / k} l ${-4 / k} ${7 / k} l ${9 / k} ${4 / k}`}
            stroke={meta.gradient![0]}
            strokeWidth={2.1}
            vectorEffect="non-scaling-stroke"
          />
          <g transform={`translate(${edgeMidTopRight[0]} ${edgeMidTopRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={3.5} fill={meta.gradient![2]} className={anim ? 'div-mote-a' : undefined} />
          </g>
          <g transform={`translate(${edgeMidBottomLeft[0]} ${edgeMidBottomLeft[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={3.2} fill={meta.gradient![0]} className={anim ? 'div-mote-b' : undefined} />
          </g>
        </g>
      )}
    </>
  );
});
