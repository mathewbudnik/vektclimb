// The map-first gym view's zone counts (owner 2026-12-14): one climb count by each zone's wall, in the wall's colour. The colour
// on the wall's top is drawn in the wall itself (IsoWall's CapTop, wallTops.ts), not here. Drawn through GymMap's overlay slot,
// in screen space at the drawn view.
import type { GymPayload, GymSlug } from '@vekt/shared';
import { useMemo } from 'react';
import { project } from './geometry';
import type { MapOverlay } from './GymMap';
import { halfSize, placeCounts, type Zone } from './countPlacement';
import { toScreen, type Box, type Pt } from './model';
import { zoneEdges, type ZoneEdge } from './zoneEdgeGeometry';
import { BEING_SET, RESET, climbsText } from './zoneText';
import { liveAttrs, planAt3 } from './liveOverlay';

// A halo in the page colour, so a count reads over the wall's print on either page.
const HALO = '0 0 3px var(--bg), 0 0 3px var(--bg), 0 1px 5px var(--bg)';
/** Zones with climbs, in the payload's order: where two counts would touch, the first keeps its number (as the lab's R5 does). */
export const withClimbs = <T extends { e: { count: number } }>(zones: T[]): T[] => zones.filter(({ e }) => e.count > 0);
/**
 * The zones that get a label: those being reset or set (`noted`; from the opening view, so a grey wall never stands
 * unexplained), then, once `counts` is on, those with climbs. The noted ones go first and keep their spot where two would touch.
 */
export const labelled = <T extends { e: { count: number; wallId: string } }>(zones: T[], noted: ReadonlySet<string>, counts: boolean): T[] => [
  ...zones.filter(({ e }) => noted.has(e.wallId)),
  ...(counts ? withClimbs(zones.filter(({ e }) => !noted.has(e.wallId))) : []),
];

/** A label's lines: "Being reset", or the climbs (once `counts` is on) and "Being set" for a zone planned for today. */
export const labelText = (e: { count: number; wallId: string }, reset: ReadonlySet<string>, beingSet: ReadonlySet<string>, counts: boolean): string[] =>
  reset.has(e.wallId) ? [RESET] : [...(counts ? [climbsText(e.count)] : []), ...(beingSet.has(e.wallId) ? [BEING_SET] : [])];

/** `names`: the wall names' boxes, which a count keeps clear of (countPlacement.ts). `counts` off: the coloured tops only (the opening view). `focus`: the tapped zone; the other labels dim. */
export function ZoneEdges({ payload, overlay, names = [], counts = true, focus = null }: { payload: GymPayload; overlay: MapOverlay; names?: Box[]; counts?: boolean; focus?: string | null }) {
  const edges = useMemo<ZoneEdge[]>(() => zoneEdges(payload.gym.slug as GymSlug, payload.walls, payload.climbs), [payload]);
  const { view, angle, level, painted, size } = overlay;
  // A tap on a count closes in on its wall (data-zoom-wall; GymMap's onZoom), and carries its zone for the log flow.
  const zoneOf = useMemo(() => new Map(payload.walls.flatMap((w) => (w.regionId ? [[w.id, w.regionId] as const] : []))), [payload]);
  const floorOf = useMemo(() => new Map(payload.walls.flatMap((w) => (w.zone ? [[w.id, w.zone] as const] : []))), [payload]);
  const reset = useMemo(() => new Set(payload.walls.filter((w) => w.setStatus === 'stripped').map((w) => w.id)), [payload]);
  const beingSet = useMemo(() => new Set(payload.walls.filter((w) => w.beingSet).map((w) => w.id)), [payload]);
  // Where each count sits (countPlacement.ts): beside its zone's top edge, clear of every wall top, name and other count.
  // While the map moves they keep this layout, moved with the camera (map/liveOverlay.ts).
  const tags = useMemo(() => {
    // Counts wait for the gym view: closer in, the climbs themselves (or a zone's own count) are on screen.
    if (level !== 'gym') return [];
    const at = project({ angle });
    const sc = ([x, y, z]: [number, number, number]) => toScreen(view, at(x, y, z));
    // Plastic's floor zone, lifted to the wall's top so it shares the edge's screen frame: the count keeps to its side.
    const fillOf = (e: ZoneEdge) => {
      const z = floorOf.get(e.wallId);
      return z ? { fill: z.map(([x, y]) => sc([x, y, e.mid[2]])) } : {};
    };
    const zones = labelled(edges.map((e) => ({ e })), new Set([...reset, ...beingSet]), counts).map(({ e }): Zone & { e: ZoneEdge } => {
      const says = labelText(e, reset, beingSet, counts);
      return { e, id: e.wallId, text: says.reduce((a, b) => (b.length > a.length ? b : a)), rows: says.length, lines: e.lines.map((l) => l.map(sc)), ...fillOf(e) };
    });
    const caps = painted.flatMap((p) => p.faces.filter((f) => f.cap && !f.hidden).map((f) => f.pts.map(([x, y]): Pt => [x * view.k + view.x, y * view.k + view.y])));
    const sides = painted.flatMap((p) => p.faces.filter((f) => !f.cap && !f.hidden).map((f) => ({ id: p.wall.id, pts: f.pts.map(([x, y]): Pt => [x * view.k + view.x, y * view.k + view.y]) })));
    // The top bar and the dock (the names keep out of them too, WallNames.tsx) are not for counts either.
    const kept: Box[] = [...names, [0, 0, size[0], 88], [0, size[1] - 96, size[0], size[1]]];
    const placed = placeCounts(zones, caps, kept, size, sides);
    // A zone being set always says so where it can: with no room for its climbs too, the word alone, clear of the rest.
    const boxes = zones.flatMap((z): Box[] => {
      const [at, [hw, hh]] = [placed.get(z.id), halfSize(z.text, z.rows)];
      return at ? [[at[0] - hw, at[1] - hh, at[0] + hw, at[1] + hh]] : [];
    });
    const missed = zones.filter((z) => beingSet.has(z.id) && !placed.has(z.id)).map((z) => ({ ...z, text: BEING_SET, rows: 1, seek: true }));
    const alone = placeCounts(missed, caps, [...kept, ...boxes], size, sides);
    return zones.flatMap((z) => {
      const at = placed.get(z.id) ?? alone.get(z.id);
      return at ? [{ e: z.e, at, short: !placed.has(z.id) }] : [];
    });
  }, [edges, floorOf, reset, beingSet, view, angle, level, painted, names, size, counts]);
  return (
    <div data-zone-edges={level}>
      {tags.map(({ e, at, short }) => (
        <div
          key={e.wallId}
          {...liveAttrs(planAt3({ view, angle }, at, e.mid[2]), `c:${e.wallId}`)}
          // A zone being reset or set says so, quietly, in the muted text colour: nothing that reads as an error.
          {...(reset.has(e.wallId) ? { 'data-zone-reset': e.wallId } : counts && !short ? { 'data-zone-count': e.wallId } : {})}
          {...(beingSet.has(e.wallId) ? { 'data-zone-being-set': e.wallId } : {})}
          aria-hidden="true"
          className="absolute -translate-x-1/2 -translate-y-1/2 text-[12px] leading-none font-semibold whitespace-nowrap tabular-nums"
          style={{ left: at[0], top: at[1], color: reset.has(e.wallId) ? 'var(--fg-muted)' : e.colour, textShadow: HALO, opacity: focus && e.wallId !== focus ? 0.35 : 1, transition: 'opacity 200ms' }}
        >
          {labelText(e, reset, beingSet, counts && !short).map((t) => (
            <span key={t} className="block text-center not-first:mt-[3px]" style={t === BEING_SET ? { color: 'var(--fg-muted)' } : undefined}>
              {t}
            </span>
          ))}
          {zoneOf.get(e.wallId) && <span data-zoom-wall={e.wallId} data-count-zone={zoneOf.get(e.wallId)} className="pointer-events-auto absolute -inset-3.5 cursor-pointer" />}
        </div>
      ))}
    </div>
  );
}
