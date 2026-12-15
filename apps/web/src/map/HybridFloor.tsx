// The map-first map's floor (owner 2026-12-14, on the walls with no floor under them: "it didn't feel like free floating
// walls"): the old map's floor, quietened. The plate is one dark surface whose edge fades out, in place of the old grid,
// hard outline and checker slab; the mats are the old FloorLines as they were; each wall's floor zone is filled a lighter grey,
// Plastic's padded floor against its white walkway, and keeps its hairline edge. No halftone of its own: Thermal's dots (HeatCanvas) are the only screen here.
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

/** The padded floor's lightness over the plate: clearly a second floor, still well under the walls' faces. */
const ZONE_ALPHA = 0.16;
/** Plastic draws its padded floor a cool blue-grey (rgb 231 237 243 on white); here a slate, so it reads as floor, not as a wall's shadow. */
const ZONE_INK = "#8FA3BF";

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
      {/* Plastic's two floors (owner 2026-12-15, "the grey and the white"): each wall's floor zone, the padded fall zone in
          front of it, is a lighter grey; the walkway is the plate. One group opacity, so where zones meet they do not darken. */}
      <g data-hybrid-zones fill={ZONE_INK} opacity={ZONE_ALPHA}>
        {walls.map((w) => (w.zone ? <polygon key={w.id} points={pts(w.zone.map(([x, y]) => at(x, y)))} /> : null))}
      </g>
      {/* The outlines stay over the shading (owner 2026-12-15: "it's important to have those floor outlines ... to determine
          where you are in the gym"): the mats, then each zone's own edge, FloorZones' hairline. */}
      <FloorLines lines={lines} at={at} />
      <g data-hybrid-zone-edges fill="none" stroke="var(--fg)" strokeOpacity={0.22} strokeWidth={1}>
        {walls.map((w) => (w.zone ? <polygon key={w.id} points={pts(w.zone.map(([x, y]) => at(x, y)))} vectorEffect="non-scaling-stroke" /> : null))}
      </g>
    </g>
  );
}
