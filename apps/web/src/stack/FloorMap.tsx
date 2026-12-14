import { type GymPayload, type LayerStateDTO } from '@vekt/shared';
import { memo, useMemo } from 'react';
import { FloorLines } from '../map/FloorLines';
import { FloorZones, type ZoneInk } from '../map/FloorZones';
import { project } from '../map/geometry';
import { MapPatterns } from '../map/GymMap';
import { type Pt } from '../map/model';
import { COLOR, PrintPatterns, facesRight, inkFor, type Inks, type Viewer } from '../map/print';
import type { Face } from '@vekt/geometry';
import { placeWall } from '../map/viewWalls';
import { pt, VIEW, type Plate } from './plate';
import { RANK_INK } from './rankInk';

const AT = project(VIEW);
const NO_EMPHASIS = new Map<string, 'hover' | 'muted'>();

type Props = { gym: GymPayload; plate: Plate; k: number; floor: number; layers: Map<string, LayerStateDTO>; viewer: Viewer };

/**
 * The gym drawn on the focused floor's plate: floor lines, zones and walls in their holders' ink,
 * plus the division's flourishes. Same local units as a slab's ink group; the walls rise above it.
 */
export const FloorMap = memo(function FloorMap({ gym, plate, k, floor, layers, viewer }: Props) {
  // Wall geometry is per gym; a floor change only re-inks.
  const placed = useMemo(() => gym.walls.map((w) => placeWall(w, VIEW)).sort((a, b) => a.wall.prism.depth - b.wall.prism.depth), [gym]);
  const walls = useMemo(() => placed.map((p) => p.wall), [placed]);
  const zoneInk = useMemo(() => {
    const ink = new Map<string, ZoneInk>();
    for (const { wall } of placed) {
      const { top } = inkFor(wall.setStatus === 'turf' ? layers.get(wall.id) : undefined, viewer);
      if (top) ink.set(wall.id, top);
    }
    return ink;
  }, [placed, layers, viewer]);
  // Walls are cut from the slab's own material, the same in Light and Dark.
  const paper = '#FFFFFF';
  const line = RANK_INK.rimDark;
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
      <g transform={`translate(${-plate.ox} ${-plate.oy})`}>
        <g>
          <g clipPath="url(#plane-plate)">
            <FloorLines lines={plate.lines} at={AT} />
          </g>
          <FloorZones walls={walls} emphasis={NO_EMPHASIS} zoneInk={zoneInk} at={AT} />
        </g>
        {placed.map(({ wall, faces }) => (
          <SlabWall key={wall.id} id={wall.id} faces={faces} ink={inkFor(wall.setStatus === 'turf' ? layers.get(wall.id) : undefined, viewer).faces} paper={paper} line={line} />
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

