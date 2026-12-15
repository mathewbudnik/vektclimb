// The map-first gym view's zone counts (owner 2026-12-14): one climb count by each zone's wall, in the wall's colour. The colour
// on the wall's top is drawn in the wall itself (IsoWall's CapTop, wallTops.ts), not here. Drawn through GymMap's overlay slot,
// in screen space at the drawn view.
import type { GymPayload, GymSlug } from '@vekt/shared';
import { useMemo } from 'react';
import { project } from './geometry';
import type { MapOverlay } from './GymMap';
import { toScreen, type Pt } from './model';
import { zoneEdges, type ZoneEdge } from './zoneEdgeGeometry';

// A halo in the page colour, so a count reads over the wall's print on either page.
const HALO = '0 0 3px var(--bg), 0 0 3px var(--bg), 0 1px 5px var(--bg)';
/** A count sits this far above its segment, and is dropped when it would land within this box of one already placed. */
const LIFT = 11;
const CLASH: Pt = [22, 15];
/** Zones with climbs, in the payload's order: where two counts would touch, the first keeps its number (as the lab's R5 does). */
export const withClimbs = <T extends { e: { count: number } }>(zones: T[]): T[] => zones.filter(({ e }) => e.count > 0);

/** The counts that fit: the first at each spot wins, and the rest are left out (their wall tops still show). */
export function keepCounts<T extends { at: Pt }>(tags: T[]): T[] {
  const kept: T[] = [];
  for (const t of tags) if (kept.every((k) => Math.abs(k.at[0] - t.at[0]) >= CLASH[0] || Math.abs(k.at[1] - t.at[1]) >= CLASH[1])) kept.push(t);
  return kept;
}

export function ZoneEdges({ payload, overlay }: { payload: GymPayload; overlay: MapOverlay }) {
  const edges = useMemo<ZoneEdge[]>(() => zoneEdges(payload.gym.slug as GymSlug, payload.walls, payload.climbs), [payload]);
  const { view, angle, level, turning } = overlay;
  // A tap on a count closes in on its wall (data-zoom-wall; GymMap's onZoom), and carries its zone for the log flow.
  const zoneOf = useMemo(() => new Map(payload.walls.flatMap((w) => (w.regionId ? [[w.id, w.regionId] as const] : []))), [payload]);
  // Nothing is projected while the map turns: the drawing would be stale anyway.
  const drawn = useMemo(() => {
    if (turning) return [];
    const at = project({ angle });
    const sc = ([x, y, z]: [number, number, number]) => toScreen(view, at(x, y, z));
    return edges.map((e) => ({ e, mid: sc(e.mid) }));
  }, [edges, view, angle, turning]);
  if (drawn.length === 0) return null;
  // Counts wait for the gym view: closer in, the climbs themselves (or a zone's own count) are on screen.
  const tags = level === 'gym' ? keepCounts(withClimbs(drawn).map(({ e, mid }) => ({ e, at: [mid[0], mid[1] - LIFT] as Pt }))) : [];
  return (
    <div data-zone-edges={level}>
      {tags.map(({ e, at }) => (
        <div
          key={e.wallId}
          data-zone-count={e.wallId}
          aria-hidden="true"
          className="absolute -translate-x-1/2 -translate-y-1/2 text-[12px] leading-none font-semibold whitespace-nowrap tabular-nums"
          style={{ left: at[0], top: at[1], color: e.colour, textShadow: HALO }}
        >
          {e.count}
          {zoneOf.get(e.wallId) && <span data-zoom-wall={e.wallId} data-count-zone={zoneOf.get(e.wallId)} className="pointer-events-auto absolute -inset-3.5 cursor-pointer" />}
        </div>
      ))}
    </div>
  );
}
