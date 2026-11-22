import type { GymPayload, GymState } from '@vekt/shared';
import { TIERS } from '@vekt/shared/tiers';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Frame } from '../design/Frame';
import type { PayoffRun } from '../log/Payoff';
import { GymMap } from '../map/GymMap';
import { bandLabel, climbsByWall, tierOf, type TierName } from '../map/model';
import { TierSelector } from '../map/TierSelector';
import { useWide, WallSheet } from '../map/WallSheet';

const SLUG = 'sst';

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

// Responses are validated against the shared zod schemas. The schemas load as their own
// chunk, in parallel with the request, so zod stays out of the main bundle.
const schemas = () => import('@vekt/shared');

async function fetchGym(): Promise<GymPayload> {
  const [body, api] = await Promise.all([getJson(`/api/gyms/${SLUG}`), schemas()]);
  return api.GymPayloadSchema.parse(body);
}

async function fetchState(): Promise<GymState> {
  const [body, api] = await Promise.all([getJson(`/api/gyms/${SLUG}/state`), schemas()]);
  return api.GymStateSchema.parse(body);
}

/** Status panel for loading, error and empty: a mono readout over plain copy, on the drafting grid. */
function Status({
  code,
  children,
  action,
  scan = false,
}: {
  code: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  scan?: boolean;
}) {
  return (
    <div className="relative h-full" aria-busy={scan || undefined}>
      <div aria-hidden="true" className={`map-plotting-grid absolute inset-0 ${scan ? 'map-plotting-scan' : ''}`} />
      <div className="relative flex h-full flex-col items-start justify-end px-4 py-6 lg:justify-center lg:px-8">
        <div className="flex flex-col gap-3 bg-bg py-3 pr-4">
          <p className="vekt-mono text-[13px] tracking-[0.06em] lg:text-[15px]">{code}</p>
          <p className="max-w-[34ch] text-[17px] leading-[1.4] lg:text-[20px]">{children}</p>
          {action}
        </div>
      </div>
    </div>
  );
}

function Plotting() {
  return (
    <Status code="PLOTTING SST // ISO 30°" scan>
      Drawing the walls from the latest set data.
    </Status>
  );
}

export function MapScreen() {
  const gym = useQuery({ queryKey: ['gym', SLUG], queryFn: fetchGym, retry: 1 });
  const state = useQuery({
    queryKey: ['gym-state', SLUG],
    queryFn: fetchState,
    enabled: gym.isSuccess,
  });
  const [tier, setTier] = useState<TierName>('BASE'); // provisional until sign-in places the player
  const [selected, setSelected] = useState<string | null>(null);
  const close = useCallback(() => setSelected(null), []);
  const [payoff, setPayoff] = useState<PayoffRun | null>(null);
  const payoffSeq = useRef(0);
  const startPayoff = useCallback(
    (wallId: string, points: number) => setPayoff({ id: ++payoffSeq.current, wallId, points }),
    [],
  );
  const endPayoff = useCallback(() => setPayoff(null), []);
  const wide = useWide();

  // When the sheet closes, focus goes back to the wall it was opened from.
  const lastWall = useRef<string | null>(null);
  useEffect(() => {
    if (selected) {
      lastWall.current = selected;
      return;
    }
    const id = lastWall.current;
    lastWall.current = null;
    if (id) document.querySelector<HTMLElement>(`[data-layer="base"] [data-wall-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }, [selected]);

  const payload = gym.data;
  const layers = state.data?.layers ?? [];
  const derived = useMemo(() => {
    if (!payload) return null;
    const bands = payload.gym.config.tierBands;
    const counts = Object.fromEntries(TIERS.map((t) => [t, 0])) as Record<TierName, number>;
    for (const c of payload.climbs) {
      const t = tierOf(c.gradeNumeric, bands);
      if (t) counts[t]++;
    }
    const labels = Object.fromEntries(TIERS.map((t) => [t, bandLabel(t, bands)])) as Record<TierName, string>;
    return { bands, counts, labels, byWall: climbsByWall(payload.climbs) };
  }, [payload]);

  let body: React.ReactNode;
  if (gym.isPending) body = <Plotting />;
  else if (gym.isError)
    body = (
      <Status
        code="SIGNAL LOST // RETRY"
        action={
          <button
            type="button"
            onClick={() => gym.refetch()}
            className="vekt-display vekt-press mt-2 inline-flex h-12 items-center self-start border border-fg px-5 text-[22px]"
          >
            RETRY
          </button>
        }
      >
        The gym map didn’t load. Check your connection, then retry.
      </Status>
    );
  else if (!payload || !derived || payload.walls.length === 0)
    body = <Status code="NO WALLS YET // SST">Walls appear here after the next sync from the gym’s set data.</Status>;
  else {
    const wall = selected ? payload.walls.find((w) => w.id === selected) : undefined;
    const inTier = (c: GymPayload['climbs'][number]) => tierOf(c.gradeNumeric, derived.bands) === tier;
    body = (
      <div className="relative h-full overflow-hidden">
        {/* On phones the sheet is modal: the map and tier switch behind it are inert. */}
        <div data-map-region className="absolute inset-0" inert={Boolean(wall) && !wide}>
        <GymMap
          payload={payload}
          layers={layers}
          tier={tier}
          selectedWallId={selected}
          onSelectWall={setSelected}
          payoff={payoff}
          onPayoffDone={endPayoff}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 px-3 pt-3 lg:px-8 lg:pt-4">
          <div className="pointer-events-auto lg:max-w-[680px]">
            <TierSelector tier={tier} onChange={setTier} bands={derived.labels} counts={derived.counts} />
          </div>
        </div>
        </div>
        <AnimatePresence>
          {wall && (
            <WallSheet
              key="sheet"
              wall={wall}
              climbs={derived.byWall.get(wall.id) ?? []}
              tier={tier}
              inTier={inTier}
              layer={layers.find((l) => l.tier === tier && (l.unitId === wall.id || l.unitId === wall.regionId))}
              bands={derived.bands}
              onClose={close}
              onPayoff={startPayoff}
            />
          )}
        </AnimatePresence>
      </div>
    );
  }

  return <Frame title="MAP">{body}</Frame>;
}
