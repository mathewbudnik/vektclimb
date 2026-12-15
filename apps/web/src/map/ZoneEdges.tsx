// The map-first gym view's zone layer (owner 2026-12-14): each zone's segment along the top edge of its wall in the
// wall's colour, and one climb count by it. Drawn through GymMap's overlay slot, in screen space at the drawn view.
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
/** Screen px left bare at each end of a zone's segment, so neighbouring zones show a gap (lab/halftone-map/R5.tsx `trim`, 4 for the medium edge). */
const CUT = 4;

const d = (l: Pt[]) => l.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');

/** Zones with climbs, in the payload's order: where two counts would touch, the first keeps its number (as the lab's R5 does). */
export const withClimbs = <T extends { e: { count: number } }>(zones: T[]): T[] => zones.filter(({ e }) => e.count > 0);

/** A screen polyline less `cut` px at both ends; empty when it is too short for that. Copied from lab/halftone-map/R5.tsx. */
export function trimScreen(line: Pt[], cut: number): Pt[] {
  const gap = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const cutStart = (l: Pt[]): Pt[] => {
    let u = cut;
    for (let i = 0; i < l.length - 1; i++) {
      const L = gap(l[i]!, l[i + 1]!);
      if (u < L) {
        const f = u / L;
        return [[l[i]![0] + (l[i + 1]![0] - l[i]![0]) * f, l[i]![1] + (l[i + 1]![1] - l[i]![1]) * f], ...l.slice(i + 1)];
      }
      u -= L;
    }
    return [];
  };
  const a = cutStart(line);
  return a.length > 1 ? cutStart([...a].reverse()).reverse() : [];
}

/** The counts that fit: the first at each spot wins, and the rest are left out (their segments still show). */
export function keepCounts<T extends { at: Pt }>(tags: T[]): T[] {
  const kept: T[] = [];
  for (const t of tags) if (kept.every((k) => Math.abs(k.at[0] - t.at[0]) >= CLASH[0] || Math.abs(k.at[1] - t.at[1]) >= CLASH[1])) kept.push(t);
  return kept;
}

export function ZoneEdges({ payload, overlay }: { payload: GymPayload; overlay: MapOverlay }) {
  const edges = useMemo<ZoneEdge[]>(() => zoneEdges(payload.gym.slug as GymSlug, payload.walls, payload.climbs), [payload]);
  const { view, angle, level, turning } = overlay;
  // A tap on a count closes in on its zone, as a tap on the zone's name does.
  const zoneOf = useMemo(() => new Map(payload.walls.flatMap((w) => (w.regionId ? [[w.id, w.regionId] as const] : []))), [payload]);
  // Nothing is projected while the map turns: the drawing would be stale anyway.
  const drawn = useMemo(() => {
    if (turning) return [];
    const at = project({ angle });
    const sc = ([x, y, z]: [number, number, number]) => toScreen(view, at(x, y, z));
    return edges.map((e) => ({ e, lines: e.lines.map((l) => trimScreen(l.map(sc), CUT)).filter((l) => l.length > 1), mid: sc(e.mid) }));
  }, [edges, view, angle, turning]);
  if (drawn.length === 0) return null;
  // Counts wait for the gym view: closer in, the climbs themselves (or a zone's own count) are on screen.
  const tags = level === 'gym' ? keepCounts(withClimbs(drawn).map(({ e, mid }) => ({ e, at: [mid[0], mid[1] - LIFT] as Pt }))) : [];
  return (
    <div data-zone-edges={level}>
      <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
        {drawn.flatMap(({ e, lines }) =>
          lines.map((l, i) => (
            <path key={`${e.wallId}:${i}`} data-zone-edge={e.wallId} data-family={e.family} d={d(l)} fill="none" stroke={e.colour} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
          )),
        )}
      </svg>
      {tags.map(({ e, at }) => (
        <div
          key={e.wallId}
          data-zone-count={e.wallId}
          aria-hidden="true"
          className="absolute -translate-x-1/2 -translate-y-1/2 text-[12px] leading-none font-semibold whitespace-nowrap tabular-nums"
          style={{ left: at[0], top: at[1], color: e.colour, textShadow: HALO }}
        >
          {e.count}
          {zoneOf.get(e.wallId) && <span data-count-zone={zoneOf.get(e.wallId)} className="pointer-events-auto absolute -inset-3.5 cursor-pointer" />}
        </div>
      ))}
    </div>
  );
}
