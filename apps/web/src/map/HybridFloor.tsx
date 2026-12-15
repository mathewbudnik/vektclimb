// The map-first map's floor (owner 2026-12-14, on the walls with no floor under them: "it didn't feel like free floating
// walls"): the old map's floor, quietened. The plate is one dark surface whose edge fades out, in place of the old grid,
// hard outline and checker slab; the mats are the old FloorLines as they were; each wall's floor zone keeps the hairline
// FloorZones gives it, without the dot fill. No halftone of its own: Thermal's dots (HeatCanvas) are the only screen here.
// Drawn in plan space at the live angle (FloorLayer's `hybrid`), under the walls; it takes no taps.
import type { GymWall } from '@vekt/shared';
import type { FloorBox } from './geometry';
import { FloorLines } from './FloorLines';
import type { Pt } from './model';

/** How far past the plate the surface fades out, plan units (about 40 px at the gym view), in RINGS steps. */
const FADE = 100;
const RINGS = 6;
/** Each ring's share of the page's ink: six stacked make the plate about 3 % lighter than the page (24 against 18 of 255),
 *  so the walls' dark faces keep most of their edge and the labels' page-coloured halos stay out of sight. */
const RING_ALPHA = 0.005;

const pts = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

export function HybridFloor({ floor: f, lines, walls, at }: { floor: FloorBox; lines: Pt[][]; walls: Pick<GymWall, 'id' | 'zone'>[]; at: (x: number, y: number) => Pt }) {
  // The plate grown by d: the inner rings overlap, so the surface is full on the plate and thins ring by ring past it.
  const ring = (d: number) => pts([at(f.x0 - d, f.y0 - d), at(f.x1 + d, f.y0 - d), at(f.x1 + d, f.y1 + d), at(f.x0 - d, f.y1 + d)]);
  return (
    <g data-hybrid-floor aria-hidden="true" pointerEvents="none">
      <g data-hybrid-plate fill="var(--fg)" fillOpacity={RING_ALPHA}>
        {Array.from({ length: RINGS }, (_, i) => (
          <polygon key={i} points={ring((FADE * i) / RINGS)} />
        ))}
      </g>
      <FloorLines lines={lines} at={at} />
      {/* FloorZones' footprint edge (var(--fg) at 0.2, 1 px), without its dot fill. */}
      <g data-hybrid-zones fill="none" stroke="var(--fg)" strokeOpacity={0.2} strokeWidth={1}>
        {walls.map((w) => (w.zone ? <polygon key={w.id} points={pts(w.zone.map(([x, y]) => at(x, y)))} vectorEffect="non-scaling-stroke" /> : null))}
      </g>
    </g>
  );
}
