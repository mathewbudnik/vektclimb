// The map-first screen's overlay: zone counts, wall names and climb marks, over one shared layout (so a name keeps clear of
// the marks). The levels follow the mock-up's absolute zoom (lab/halftone-map/layout5.ts CLIMBS_K), not GymMap's own
// gym/wall/zone steps: below it each zone shows a count and each structure a name; from it each zone shows its climbs in a
// row (or its count when they would touch) and its own name. A tapped zone (`focus`, owner 2026-12-15) shows only its own climbs,
// its marks lift with its wall, and the other zones' names and counts dim until the climber leaves it.
import type { GymPayload } from '@vekt/shared';
import { useReducedMotion } from 'motion/react';
import { useMemo } from 'react';
import { ClimbRows, useRowLayout } from './ClimbRows';
import { LIFT_PX, type MapOverlay } from './GymMap';
import { HeatCanvas, type HeatPrint } from './HeatCanvas';
import { MINE_INK, MINE_WEIGHT, POPULARITY_HALO_INK, heatBox, infrared, spotsOf, stretchHeat, type MapLayer } from './mapLayers';
import { CLIMBS_K } from './rowLayout';
import { DEFAULT_HEAT_STYLE, HEAT_STYLES, gymHeat, type HeatStyle } from './wallHeat';
import { WallNames, nameBox, useWallLabels } from './WallNames';
import { ZoneEdges } from './ZoneEdges';

type Props = {
  payload: GymPayload;
  overlay: MapOverlay;
  rows: boolean;
  /** The zone the climber tapped: only its climbs show, and the rest of the map's words dim. */
  focus: string | null;
  selected: string | null;
  hot: string | null;
  sent?: ReadonlySet<string>;
  flashed?: ReadonlySet<string>;
  shown?: ReadonlySet<string>;
  off: boolean;
  /** The layer on (map/useMapLayers.ts) and what it reads: sends this week per climb, friends' sends today per climb, open projects. */
  layer?: MapLayer | null;
  popularity?: Readonly<Record<string, number>>;
  friends?: Readonly<Record<string, number>>;
  projects?: ReadonlySet<string>;
};

/**
 * Climbs open from CLIMBS_K on a phone, which is about 2.2 times the zoom the gym opens at there. A big screen opens the
 * whole gym already past CLIMBS_K, so it keeps that same distance from its own opening zoom (the gym view, with its counts, stays reachable).
 */
const CLIMBS_FROM_OPEN = 2.2;
/** The zoom the climbs (the zone level) start from on a screen whose gym opens at `open`. */
export const climbsFrom = (open: number) => Math.max(CLIMBS_K, open * CLIMBS_FROM_OPEN);

/**
 * The zone counts wait until the climber has come in this much past the opening zoom (owner 2026-12-16: the numbers by
 * the walls "make no sense"). At the opening view on a phone, twenty "12 climbs" labels were a wall of text: the gym opens
 * on its names and coloured tops, and the counts come in with the first zoom.
 */
const COUNTS_FROM = 1.4;

/** Close in the halo of dots round each busy mark is as wide as the mock-up's (HalftoneMap.tsx MARK_PER_K). */
const MARK_PER_K = 8.5;

/** The heat's style: the default, or `?heat=band|face|wash` to compare them (the 2026-12-16 variants). */
function heatStyle(): HeatStyle {
  const asked = new URLSearchParams(window.location.search).get('heat');
  return HEAT_STYLES.find((s) => s === asked) ?? DEFAULT_HEAT_STYLE;
}

export function MapFirstLayer({ payload, overlay, rows, focus, selected, hot, sent, flashed, shown, off, layer = null, popularity, friends, projects }: Props) {
  const o: MapOverlay = { ...overlay, level: overlay.view.k >= climbsFrom(overlay.open) ? 'zone' : 'gym' };
  const reduced = useReducedMotion() ?? false;
  // A tapped zone: only its own climbs (still narrowed by the filter); the others' come back when the climber leaves it.
  const rowShown = useMemo(() => (focus ? new Set(payload.climbs.filter((c) => c.wallId === focus && (!shown || shown.has(c.id))).map((c) => c.id)) : shown), [focus, payload, shown]);
  const layout = useRowLayout({ payload, overlay: o, shown: rowShown, off: off || !rows, focus });
  // Heat: Popularity (infrared) and Mine (indigo) print a halftone from each climb's weight smoothed along its wall.
  const spots = useMemo(() => spotsOf(payload), [payload]);
  const box = useMemo(() => heatBox(payload), [payload]);
  const heat = useMemo(() => {
    if (layer === 'popularity') return stretchHeat(payload, (c) => popularity?.[c.id] ?? 0, true);
    if (layer === 'mine') return stretchHeat(payload, (c) => (sent?.has(c.id) ? MINE_WEIGHT : 0), false);
    return null;
  }, [layer, payload, popularity, sent]);
  // The heat along the walls is worked out once per payload and heat; a new view only redraws it.
  const style = useMemo(heatStyle, []);
  const walls = useMemo(() => (heat && heat.size > 0 ? gymHeat(payload.walls, spots.map((s) => ({ ...s, w: heat.get(s.id) ?? 0 })), style) : null), [heat, payload, spots, style]);
  const print = useMemo<HeatPrint | null>(() => {
    if (!walls || !heat) return null;
    const ink = layer === 'mine' ? MINE_INK : POPULARITY_HALO_INK;
    const marks = (layout?.rows.placed ?? []).flatMap((m) => {
      const w = heat.get(m.id) ?? 0;
      return w > 0.15 ? [{ wallId: m.wallId, at: m.at, w }] : [];
    });
    return {
      heat: walls,
      style,
      inkAt: layer === 'mine' ? () => MINE_INK : infrared,
      box,
      halo: layout ? { marks, markD: Math.min(24, Math.max(5.5, overlay.view.k * MARK_PER_K)), ink } : null,
    };
  }, [heat, walls, style, layer, box, layout, overlay.view.k]);
  const labels = useWallLabels({ payload, overlay: o, layout, focus });
  const picked = useMemo(() => (layer === 'mine' ? (sent ?? new Set<string>()) : layer === 'projects' ? (projects ?? new Set<string>()) : layer === 'friends' ? new Set(Object.keys(friends ?? {})) : null), [layer, sent, projects, friends]);
  return (
    <>
      {print && !o.turning && <HeatCanvas view={o.view} size={o.size} angle={o.angle} painted={o.painted} print={print} />}
      <ZoneEdges payload={payload} overlay={o} names={labels.map(nameBox)} counts={o.view.k >= o.open * COUNTS_FROM} focus={focus} />
      <WallNames overlay={o} labels={labels} focus={focus} />
      {rows && <ClimbRows layout={layout} selected={selected} hot={hot} sent={sent} flashed={flashed} picked={picked} friends={layer === 'friends' ? friends : undefined} lift={focus && !reduced ? { wallId: focus, px: LIFT_PX } : null} />}
    </>
  );
}
