// Preview of the climb sheet, the zone card and the flick's glass over the map-first map, for stills: /lab/preview/climb.
// The real map (GymMap with the map-first paint and MapFirstLayer) glides to the climb's wall; the sheet, card and flick
// read the app's own hooks, so the API answers (mocked by docs/prototypes/glass-2026-12-14/scripts/climb-capture.mjs).
//   ?c=<climb id>       the climb the sheet opens on (Blue V1 on Comp Wall 13 by default)
//   ?zone=<wall id>     the zone card held out of that wall's label instead of a sheet
//   ?flick=1            no sheet: the map at the climb's wall, ready for a hold on a mark
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GymPayload } from '@vekt/shared';
import { ClimbSheet } from '../../climbsheet/ClimbSheet';
import { ZoneCard } from '../../climbsheet/ZoneCard';
import { fetchGym, noRetryIfMissing } from '../../gym/fetchGym';
import { useGym } from '../../gym/GymContext';
import { LogQueueProvider } from '../../log/useLogQueue';
import { GymMap, type MapApi, type MapOverlay } from '../../map/GymMap';
import { PetalMenu } from '../../map/hold/PetalMenu';
import { useHoldMenu } from '../../map/hold/useHoldMenu';
import type { MapLogClimb } from '../../map/hold/useMapLog';
import { MAP_FIRST_CROP, MAP_FIRST_PAINT } from '../../map/mapFirst';
import { MapFirstLayer } from '../../map/MapFirstLayer';
import { climbsByWall } from '../../map/model';
import { GRADES_AT, rowRuns, zoomFor } from '../../map/rowLayout';
import { useSent } from '../../sent/useSent';

const BLUE_V1_COMP_13 = 'sst-c2234288';
const NO_LAYERS: [] = [];

export default function ClimbPreview() {
  return (
    <LogQueueProvider>
      <Preview />
    </LogQueueProvider>
  );
}

function Preview() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const { slug } = useGym();
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug), retry: noRetryIfMissing });
  const payload = gym.data;
  const sent = useSent(slug, true);
  const [climbId, setClimbId] = useState(params.get('c') ?? BLUE_V1_COMP_13);
  const [sheet, setSheet] = useState(!params.get('zone') && params.get('flick') !== '1');
  const zoneId = params.get('zone');
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const wallId = zoneId ?? payload?.climbs.find((c) => c.id === climbId)?.wallId ?? null;

  // ----- the map, glided to the wall once it has drawn -----
  const api = useRef<MapApi>(null);
  const last = useRef<MapOverlay | null>(null);
  const glided = useRef(false);
  const glide = useCallback(
    (p: GymPayload, o: MapOverlay) => {
      const wall = p.walls.find((w) => w.id === wallId);
      if (!wall || glided.current) return;
      glided.current = true;
      const runs = rowRuns(p.walls, climbsByWall(p.climbs), o.painted, o.angle, () => true).filter((r) => r.wallId === wall.id);
      const atLeast = Math.max(GRADES_AT, zoomFor(runs, o.angle) ?? GRADES_AT);
      // Framed in the part of the screen the sheet leaves free.
      const bottom = sheet ? o.size[1] * 0.46 : o.size[1] - 124;
      api.current?.toWalls([wall], [14, 92, o.size[0] - 14, bottom], atLeast);
    },
    [wallId, sheet],
  );
  useEffect(() => {
    const t = setTimeout(() => payload && last.current && glide(payload, last.current), 400);
    return () => clearTimeout(t);
  }, [payload, glide]);

  // The zone card is held out of the zone's label: its rect once the glide has settled (with time for a still to touch
  // the map first, as the hold that opens it on a phone does).
  useEffect(() => {
    if (!zoneId || !payload) return;
    const t = setTimeout(() => {
      const el = document.querySelector(`[data-zone-count="${zoneId}"]`) ?? document.querySelector(`[data-wall-name="${zoneId}"]`);
      setAnchor(el ? el.getBoundingClientRect() : new DOMRect(window.innerWidth / 2 - 40, window.innerHeight / 2, 80, 24));
    }, 2600);
    return () => clearTimeout(t);
  }, [zoneId, payload]);

  // ----- the flick (logs nothing here: the preview shows the menu) -----
  const layerRef = useRef<HTMLDivElement>(null);
  const climbOf = useCallback(
    (id: string, wall: string): MapLogClimb | null => {
      const c = payload?.climbs.find((x) => x.id === id);
      const w = payload?.walls.find((x) => x.id === wall);
      return c && w ? { id, wallId: wall, wallName: w.name, grade: c.grade === 'V?' && c.gradeNumeric !== null ? `V${c.gradeNumeric}` : c.grade, hold: c.holdColor, hold2: c.holdColor2 } : null;
    },
    [payload],
  );
  const holdMenu = useHoldMenu({ layerRef, side: 1, climbOf, canFlash: (id) => !sent.data?.has(id), canLog: true, onPick: () => undefined, onBlocked: () => undefined });

  return (
    <div data-climb-preview className="fixed inset-0 overflow-hidden bg-[#121214] text-fg">
      {payload && (
        <GymMap
          payload={payload}
          layers={NO_LAYERS}
          selectedWallId={null}
          onSelectWall={() => undefined}
          onSelectClimb={(_wall, id) => {
            setClimbId(id);
            setSheet(true);
          }}
          sentIds={sent.data}
          hold={holdMenu.hold}
          hotClimbId={holdMenu.hotClimbId}
          api={api}
          overlay={(o) => {
            last.current = o;
            return <MapFirstLayer payload={payload} overlay={o} rows focus={wallId} selected={null} hot={holdMenu.hotClimbId} sent={sent.data} flashed={sent.flashed} off={false} />;
          }}
          rowMarks
          bare
          paint={MAP_FIRST_PAINT}
          fill
          crop={MAP_FIRST_CROP}
          quiet
          zoneTops
        />
      )}
      <div ref={layerRef} data-hold-layer className="pointer-events-none absolute inset-0">
        <PetalMenu menu={holdMenu.menu} hover={holdMenu.hover} />
      </div>
      <AnimatePresence>{sheet && <ClimbSheet key="climb" climbId={climbId} onClose={() => setSheet(false)} onOpenClimb={setClimbId} />}</AnimatePresence>
      <AnimatePresence>{zoneId && anchor && <ZoneCard key="zone" wallId={zoneId} anchor={anchor} onClose={() => setAnchor(null)} onOpenClimb={(id) => (setClimbId(id), setSheet(true))} />}</AnimatePresence>
    </div>
  );
}
