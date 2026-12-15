// The map-first screen's overlay: zone counts, wall names and climb marks, over one shared layout (so a name keeps clear of
// the marks). The levels follow the mock-up's absolute zoom (lab/halftone-map/layout5.ts CLIMBS_K), not GymMap's own
// gym/wall/zone steps: below it each zone shows a count and each structure a name; from it each zone shows its climbs in a
// row (or its count when they would touch) and its own name.
import type { GymPayload } from '@vekt/shared';
import { ClimbRows, useRowLayout } from './ClimbRows';
import type { MapOverlay } from './GymMap';
import { CLIMBS_K } from './rowLayout';
import { WallNames } from './WallNames';
import { ZoneEdges } from './ZoneEdges';

type Props = {
  payload: GymPayload;
  overlay: MapOverlay;
  rows: boolean;
  /** The zone the climber tapped: it gets its room in the row layout first. */
  focus: string | null;
  selected: string | null;
  hot: string | null;
  sent?: ReadonlySet<string>;
  flashed?: ReadonlySet<string>;
  shown?: ReadonlySet<string>;
  off: boolean;
};

export function MapFirstLayer({ payload, overlay, rows, focus, selected, hot, sent, flashed, shown, off }: Props) {
  const o: MapOverlay = { ...overlay, level: overlay.view.k >= CLIMBS_K ? 'zone' : 'gym' };
  const layout = useRowLayout({ payload, overlay: o, shown, off: off || !rows, focus });
  return (
    <>
      <ZoneEdges payload={payload} overlay={o} />
      <WallNames payload={payload} overlay={o} layout={layout} />
      {rows && <ClimbRows payload={payload} overlay={o} layout={layout} selected={selected} hot={hot} sent={sent} flashed={flashed} />}
    </>
  );
}
