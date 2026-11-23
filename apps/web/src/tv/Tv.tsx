// The gym TV (/tv/sst): a read-only wall display. The live map on the left cycles through the
// tiers every 20 s; the right column reads out who holds what. No auth, display names only.
import type { GymWall, LayerStateDTO } from '@vekt/shared';
import { TIERS } from '@vekt/shared/tiers';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { ditherFill } from '../design/patterns';
import { Crosshair } from '../design/Frame';
import { useGymLive } from '../live/useGymLive';
import { GymMap } from '../map/GymMap';
import { StateGlyph } from '../map/StateGlyph';
import { bandLabel, layerMood, tierOf, type TierName } from '../map/model';
import type { Viewer } from '../map/print';
import { buildTags, type Tag } from '../map/tags';
import { fetchGym } from '../screens/Map';

const SLUG = 'sst';
export const CYCLE_MS = 20_000;
export const STALE_MS = 120_000;
const GYM_REFRESH_MS = 600_000;
const MAX_WALL_ROWS = 7;

// Crews (Task 16), fresh sets and FA (Task 13) arrive later; until then these render empty states.
export type TvCrew = { id: string; name: string; points: number };
export type TvFresh = { id: string; wall: string; pct: number };
export type TvFa = { id: string; name: string; climb: string };
type Extras = { crews?: TvCrew[]; fresh?: TvFresh[]; fa?: TvFa[] };

/** Per tier, the climber who holds the most layers (ties: the larger summed hold, then name). */
export function topHolders(layers: LayerStateDTO[]): Record<TierName, { name: string; layers: number } | null> {
  const out = {} as Record<TierName, { name: string; layers: number } | null>;
  for (const t of TIERS) {
    const by = new Map<string, { name: string; n: number; pct: number }>();
    for (const l of layers) {
      if (l.tier !== t || !l.holder) continue;
      const h = by.get(l.holder.userId) ?? { name: l.holder.displayName, n: 0, pct: 0 };
      h.n++;
      h.pct += l.heldPct;
      by.set(l.holder.userId, h);
    }
    const best = [...by.values()].sort((a, b) => b.n - a.n || b.pct - a.pct || a.name.localeCompare(b.name))[0];
    out[t] = best ? { name: best.name, layers: best.n } : null;
  }
  return out;
}

/** The wall TV has no viewer: every holder prints cobalt. */
const TV_VIEWER: Viewer = { userId: null, crewUserIds: new Set(), tv: true };

export type TvWallRow = { id: string; tag: string; name: string; state: string; glyph: NonNullable<Tag['glyph']> };

/** The tier's wall readouts for the right column, replacing the long callouts on the map: contested first, then fading, then held, strongest first. */
export function wallRows(walls: GymWall[], layers: LayerStateDTO[], tier: TierName): TvWallRow[] {
  const inTier = new Map(layers.filter((l) => l.tier === tier).map((l) => [l.unit, l]));
  const layerFor = (id: string, regionId: string | null) => inTier.get(id) ?? (regionId ? inTier.get(regionId) : undefined);
  const rank = { CONTESTED: 0, FADING: 1, HELD: 2 } as const;
  return buildTags(walls, layerFor, TV_VIEWER)
    .flatMap((t) => {
      const l = layerFor(t.id, walls.find((w) => w.id === t.id)?.regionId ?? null);
      if (!l || !t.glyph) return [];
      const wall = walls.find((w) => w.id === t.id)!;
      const pooled = t.wallIds.length > 1;
      return [{ id: t.id, tag: t.text, name: pooled ? 'POOLED' : wall.name.toUpperCase(), state: `${Math.round(l.heldPct * 100)}% ${layerMood(l)}`, glyph: t.glyph, rank: rank[layerMood(l)], pct: l.heldPct }];
    })
    .sort((a, b) => a.rank - b.rank || b.pct - a.pct || a.name.localeCompare(b.name))
    .map(({ rank: _r, pct: _p, ...row }) => row);
}

const clock = (d: Date) => d.toTimeString().slice(0, 8);

/** Its own component: the 1 s tick re-renders only this, not the map. */
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return <>{clock(now)}</>;
}

/** Steps through the tiers on a timer. */
function useTierCycle(): TierName {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % TIERS.length), CYCLE_MS);
    return () => clearInterval(t);
  }, []);
  return TIERS[i]!;
}

/** True once no snapshot, diff or poll has landed for STALE_MS (counted from mount, if none ever does). */
function useSignalLost(lastUpdate: number): boolean {
  const [lost, setLost] = useState(false);
  useEffect(() => {
    setLost(false);
    const t = setTimeout(() => setLost(true), STALE_MS);
    return () => clearTimeout(t);
  }, [lastUpdate]);
  return lost;
}

function Panel({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col border-t border-hair px-8 py-5 first:border-t-0">
      <h2 className="vekt-mono mb-3 text-[14px] tracking-[0.08em] text-fg-muted">
        {n} // {title}
      </h2>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: string }) => (
  <p className="vekt-mono text-[18px] tracking-[0.06em] text-fg-muted">{children}</p>
);

export function TvView({ crews = [], fresh: freshProp, fa: faProp }: Extras) {
  const gym = useQuery({ queryKey: ['gym', SLUG], queryFn: fetchGym,
    retry: true,
    retryDelay: (n) => Math.min(1_000 * 2 ** n, 30_000),
    refetchInterval: GYM_REFRESH_MS,
    refetchIntervalInBackground: true,
  });
  const live = useGymLive(SLUG, { keepPolling: true });
  const tier = useTierCycle();
  const lost = useSignalLost(live.lastUpdate);

  const layers = useMemo(() => [...live.layers.values()], [live.layers]);
  const holders = useMemo(() => topHolders(layers), [layers]);
  const payload = gym.data;
  const bands = payload?.gym.config.tierBands;
  // Fresh-set bars and named Features come straight from the gym payload; props override (tests, mocks).
  const fresh = useMemo(
    () =>
      freshProp ??
      (payload?.walls ?? [])
        .filter((w) => w.setStatus === 'fresh' && w.freshTarget)
        .map((w) => ({ id: w.id, wall: w.name.toUpperCase(), pct: w.freshProgress / w.freshTarget! })),
    [freshProp, payload],
  );
  const fa = useMemo(
    () =>
      faProp ??
      (payload?.climbs ?? [])
        .filter((c) => c.faName)
        .map((c) => ({ id: c.id, name: c.faName!, climb: `${c.grade} // ${payload!.walls.find((w) => w.id === c.wallId)?.name.toUpperCase() ?? ''}` })),
    [faProp, payload],
  );
  const rows = useMemo(() => (payload ? wallRows(payload.walls, layers, tier) : []), [payload, layers, tier]);
  const counts = useMemo(() => {
    const c = Object.fromEntries(TIERS.map((t) => [t, 0])) as Record<TierName, number>;
    if (payload) for (const k of payload.climbs) { const t = tierOf(k.gradeNumeric, payload.gym.config.tierBands); if (t) c[t]++; }
    return c;
  }, [payload]);

  return (
    <div className="grid h-dvh grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-6 overflow-hidden p-6">
      <section className="relative flex min-h-0 flex-col border border-hair">
        <Crosshair className="-top-[9px] -left-[9px]" />
        <Crosshair className="-top-[9px] -right-[9px]" />
        <Crosshair className="-bottom-[9px] -left-[9px]" />
        <Crosshair className="-right-[9px] -bottom-[9px]" />
        <header className="relative flex items-end justify-between gap-6 border-b border-hair px-8 pt-5 pb-4">
          <div className="flex items-end gap-6">
            <h1 data-testid="tv-tier" className="vekt-display text-[104px]">{tier}</h1>
            <p className="vekt-mono pb-1 text-[18px] tracking-[0.08em] text-fg-muted">
              {bands ? bandLabel(tier, bands) : ''} // {counts[tier]} CLIMBS
            </p>
          </div>
          <div className="vekt-mono flex flex-col items-end gap-2 pb-1 text-right">
            <p className="text-[16px] tracking-[0.08em] text-fg-muted">VEKT // SST{payload ? ` // ${payload.gym.name.toUpperCase()}` : ''}</p>
            {lost ? (
              <p role="status" className="text-[28px] tracking-[0.06em] text-vermilion">SIGNAL LOST // RETRYING</p>
            ) : (
              <p className="flex items-center gap-3 text-[28px] tracking-[0.06em]">
                <span aria-hidden="true" className="tv-live size-3 bg-vermilion" />
                LIVE <Clock />
              </p>
            )}
          </div>
          <span
            key={tier}
            aria-hidden="true"
            className="tv-cycle absolute inset-x-0 bottom-[-1px] h-px origin-left bg-fg motion-reduce:hidden"
            style={{ ['--cycle-ms' as string]: `${CYCLE_MS}ms` }}
          />
        </header>
        <div className="relative min-h-0 flex-1">
          {payload && <GymMap tv payload={payload} layers={layers} flips={live.flips} tier={tier} selectedWallId={null} onSelectWall={() => {}} />}
        </div>
      </section>

      <aside className="flex min-h-0 flex-col border border-hair">
        <Panel n="01" title="TOP HOLDER">
          <ul className="flex flex-col">
            {TIERS.map((t) => {
              const h = holders[t];
              return (
                <li key={t} data-testid={`tv-holder-${t}`} className="relative flex items-baseline gap-4 border-t border-hair py-2 first:border-t-0">
                  {t === tier && <span aria-hidden="true" className="absolute -left-8 inset-y-0 w-1 bg-fg" />}
                  <span className="vekt-display w-[110px] text-[34px]">{t}</span>
                  <span className={`min-w-0 flex-1 truncate text-[26px] leading-tight ${h ? '' : 'vekt-mono text-[18px] text-fg-muted'}`}>
                    {h ? h.name : 'NO HOLDER'}
                  </span>
                  <span className="vekt-mono text-[16px] tracking-[0.06em] text-fg-muted">{h ? `${h.layers} ${h.layers === 1 ? 'LAYER' : 'LAYERS'}` : ''}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel n="02" title={`WALLS // ${tier}`}>
          {rows.length === 0 ? (
            <Empty>NO HOLDERS YET</Empty>
          ) : (
            <ul data-testid="tv-walls" className="flex flex-col">
              {rows.slice(0, MAX_WALL_ROWS).map((r) => (
                <li key={r.id} data-wall-row={r.id} className="flex items-center gap-3 border-t border-hair py-1 first:border-t-0">
                  <svg aria-hidden="true" width={16} height={16} className="shrink-0 overflow-visible">
                    <StateGlyph kind={r.glyph} ink="c" x={0} y={0} size={14} />
                  </svg>
                  <span className="vekt-mono w-14 shrink-0 text-[18px]">{r.tag}</span>
                  <span className="min-w-0 flex-1 truncate text-[20px]">{r.name}</span>
                  <span className="vekt-mono text-[16px] tracking-[0.06em] text-fg-muted">{r.state}</span>
                </li>
              ))}
              {rows.length > MAX_WALL_ROWS && (
                <li className="vekt-mono border-t border-hair pt-1 text-[14px] tracking-[0.06em] text-fg-muted">+{rows.length - MAX_WALL_ROWS} MORE</li>
              )}
            </ul>
          )}
        </Panel>
        <Panel n="03" title="CREWS">
          {crews.length === 0 ? (
            <Empty>NO CREWS YET</Empty>
          ) : (
            <ol className="flex flex-col">
              {crews.slice(0, 5).map((c, i) => (
                <li key={c.id} className="flex items-baseline gap-4 border-t border-hair py-1.5 first:border-t-0">
                  <span className="vekt-mono w-8 text-[16px] text-fg-muted">{String(i + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1 truncate text-[24px]">{c.name}</span>
                  <span className="vekt-mono text-[20px]">{c.points.toLocaleString('en-US')}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel n="04" title="FRESH SET">
          {fresh.length === 0 ? (
            <Empty>NO FRESH SET</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {fresh.slice(0, 4).map((f) => (
                <li key={f.id} className="flex items-center gap-4">
                  <span className="w-[140px] truncate text-[20px]">{f.wall}</span>
                  <svg aria-hidden="true" className="h-4 min-w-0 flex-1 border border-hair">
                    <rect width={`${Math.round(Math.min(1, f.pct) * 100)}%`} height="100%" fill={ditherFill('vermilion', 1)} />
                  </svg>
                  <span className="vekt-mono w-14 text-right text-[18px]">{Math.round(f.pct * 100)}%</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel n="05" title="FA">
          {fa.length === 0 ? (
            <Empty>NO FA YET</Empty>
          ) : (
            <ul className="flex flex-col">
              {fa.slice(0, 4).map((f) => (
                <li key={f.id} className="flex items-baseline gap-4 border-t border-hair py-1.5 first:border-t-0">
                  <span className="min-w-0 flex-1 truncate text-[24px]">{f.name}</span>
                  <span className="vekt-mono text-[18px] tracking-[0.06em] text-fg-muted">{f.climb}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </aside>
    </div>
  );
}

async function fetchCrews(): Promise<TvCrew[]> {
  const res = await fetch(`/api/gyms/${SLUG}/crews`);
  if (!res.ok) throw new Error(`crews → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.TvCrewsSchema.parse(await res.json()).crews;
}

export function TvScreen() {
  // A failed fetch leaves the panel on its empty state; the next poll tries again.
  const crews = useQuery({ queryKey: ['tv-crews', SLUG], queryFn: fetchCrews, retry: false, refetchInterval: 60_000, refetchIntervalInBackground: true });
  return <TvView crews={crews.data} />;
}
