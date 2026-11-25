import type { GymPayload } from '@vekt/shared';
import { TIERS } from '@vekt/shared/tiers';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Frame } from '../design/Frame';
import type { PayoffRun } from '../log/Payoff';
import { TickMoment, type TickRun } from '../log/TickMoment';
import { useGymLive } from '../live/useGymLive';
import { GymMap } from '../map/GymMap';
import { bandLabel, climbsByWall, tierOf, type TierName } from '../map/model';
import { TierSelector } from '../map/TierSelector';
import { useWide, WallSheet } from '../map/WallSheet';
import { SinceLastVisit } from '../replay/SinceLastVisit';
import { useMe } from '../session';

const SLUG = 'sst';

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

// Responses are validated against the shared zod schemas. The schemas load as their own
// chunk, in parallel with the request, so zod stays out of the main bundle.
const schemas = () => import('@vekt/shared');

export async function fetchGym(): Promise<GymPayload> {
  const [body, api] = await Promise.all([getJson(`/api/gyms/${SLUG}`), schemas()]);
  return api.GymPayloadSchema.parse(body);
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
  const live = useGymLive(SLUG);
  const me = useMe();
  const [tier, setTier] = useState<TierName>('BASE'); // until sign-in places the player
  // Open on the player's own tier once we know it; after that the pills are theirs to change.
  const placed = useRef(false);
  const myTier = me.data?.tier.tier;
  useEffect(() => {
    if (placed.current || !myTier) return;
    placed.current = true;
    setTier(myTier);
  }, [myTier]);
  const [selected, setSelected] = useState<string | null>(null);
  const close = useCallback(() => setSelected(null), []);
  const [payoff, setPayoff] = useState<PayoffRun | null>(null);
  const payoffSeq = useRef(0);
  const startPayoff = useCallback(
    (wallId: string, points: number) => setPayoff({ id: ++payoffSeq.current, wallId, points }),
    [],
  );
  const endPayoff = useCallback(() => setPayoff(null), []);
  // LOG → the tick moment first; Continue → the wall floods in your ink on the map.
  const [tick, setTick] = useState<TickRun | null>(null);
  const tickSeq = useRef(0);
  const onLogged = useCallback((run: Omit<TickRun, 'id'>) => setTick({ ...run, id: ++tickSeq.current }), []);
  const onContinue = useCallback(() => {
    if (tick) startPayoff(tick.wallId, tick.points);
    setTick(null);
  }, [tick, startPayoff]);
  const wide = useWide();

  // Since-last-visit replay: it borrows the tier switch and the flip wipe, then puts the tier back.
  const [replayFlips, setReplayFlips] = useState<Map<string, number>>(() => new Map());
  const tierNow = useRef(tier);
  tierNow.current = tier;
  const tierBefore = useRef<TierName | null>(null);
  const replayTier = useCallback((t: TierName) => {
    tierBefore.current ??= tierNow.current;
    setTier(t);
  }, []);
  const replayFlip = useCallback((key: string) => setReplayFlips((m) => new Map(m).set(key, (m.get(key) ?? 0) + 1)), []);
  const replayDone = useCallback(() => {
    if (tierBefore.current) setTier(tierBefore.current);
    tierBefore.current = null;
  }, []);
  const flips = useMemo(() => {
    if (replayFlips.size === 0) return live.flips;
    const all = new Map(live.flips);
    for (const [k, v] of replayFlips) all.set(k, (all.get(k) ?? 0) + v);
    return all;
  }, [live.flips, replayFlips]);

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
  const layers = useMemo(() => [...live.layers.values()], [live.layers]);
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
          flips={flips}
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
        <SinceLastVisit onTier={replayTier} onFlip={replayFlip} onDone={replayDone} />
        <AnimatePresence>
          {wall && (
            <WallSheet
              key="sheet"
              wall={wall}
              climbs={derived.byWall.get(wall.id) ?? []}
              tier={tier}
              inTier={inTier}
              layer={layers.find((l) => l.tier === tier && (l.unit === wall.id || l.unit === wall.regionId))}
              bands={derived.bands}
              onClose={close}
              onLogged={onLogged}
            />
          )}
        </AnimatePresence>
        <AnimatePresence>{tick && <TickMoment key={tick.id} run={tick} onContinue={onContinue} />}</AnimatePresence>
      </div>
    );
  }

  return <Frame title="Silver Street">{body}</Frame>;
}
