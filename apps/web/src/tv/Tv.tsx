// The gym TV (/tv/:slug): a read-only wall display. The live map on the left cycles through the
// tiers every 20 s; the right column reads out who holds what. No auth, display names only.
import { gymInfo, isGymSlug, type GymSlug, type GymWall, type LayerStateDTO } from '@vekt/shared';
import { TIERS } from '@vekt/shared/tiers';
import { useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { wallCount } from '../crew/copy';
import { useGymLive } from '../live/useGymLive';
import { GymMap } from '../map/GymMap';
import { StateGlyph } from '../map/StateGlyph';
import { bandLabel, layerMood, tierOf, type TierName } from '../map/model';
import type { Viewer } from '../map/print';
import { buildTags, type Tag } from '../map/tags';
import { sentenceCase } from '../profile/copy';
import { GymNotFoundError, fetchGym } from '../screens/Map';

export const CYCLE_MS = 20_000;
export const STALE_MS = 120_000;
const GYM_REFRESH_MS = 600_000;
const MAX_WALL_ROWS = 7;

// Crews (Task 16), fresh sets and FA (Task 13) arrive later; until then these render empty states.
export type TvCrew = { id: string; name: string; points: number; walls: number };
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
      return [{ id: t.id, tag: t.text, name: pooled ? 'Pooled' : wall.name, state: `${Math.round(l.heldPct * 100)}% ${layerMood(l).toLowerCase()}`, glyph: t.glyph, rank: rank[layerMood(l)], pct: l.heldPct }];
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

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col border-t border-hair px-8 py-3 first:border-t-0">
      <h2 className="mb-2 text-[24px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: string }) => <p className="text-[22px] text-fg-muted">{children}</p>;

export function TvView({ slug, crews = [], fresh: freshProp, fa: faProp }: Extras & { slug: GymSlug }) {
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug),
    retry: (_failures, error) => !(error instanceof GymNotFoundError),
    retryDelay: (n) => Math.min(1_000 * 2 ** n, 30_000),
    refetchInterval: GYM_REFRESH_MS,
    refetchIntervalInBackground: true,
  });
  const live = useGymLive(slug, { keepPolling: true });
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
        .map((w) => ({ id: w.id, wall: w.name, pct: w.freshProgress / w.freshTarget! })),
    [freshProp, payload],
  );
  const fa = useMemo(
    () =>
      faProp ??
      (payload?.climbs ?? [])
        .filter((c) => c.faName)
        .map((c) => ({ id: c.id, name: c.faName!, climb: `${c.grade} on ${payload!.walls.find((w) => w.id === c.wallId)?.name ?? ''}` })),
    [faProp, payload],
  );
  const rows = useMemo(() => (payload ? wallRows(payload.walls, layers, tier) : []), [payload, layers, tier]);
  const counts = useMemo(() => {
    const c = Object.fromEntries(TIERS.map((t) => [t, 0])) as Record<TierName, number>;
    if (payload) for (const k of payload.climbs) { const t = tierOf(k.gradeNumeric, payload.gym.config.tierBands); if (t) c[t]++; }
    return c;
  }, [payload]);

  if (gym.error instanceof GymNotFoundError) return <TvMissing name={gymInfo(slug).name} />;

  return (
    <div className="grid h-dvh grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-6 overflow-hidden p-6">
      <section className="relative flex min-h-0 flex-col border border-hair">
        <header className="relative flex items-end justify-between gap-6 border-b border-hair px-8 pt-5 pb-4">
          <div className="flex items-end gap-6">
            <h1 data-testid="tv-tier" className="text-[104px] leading-[0.95] font-bold tracking-[-0.03em]">{sentenceCase(tier)}</h1>
            <p className="pb-2 text-[26px] text-fg-muted">
              {counts[tier]} {counts[tier] === 1 ? 'climb' : 'climbs'}{bands ? ` in ${bandLabel(tier, bands)}` : ''}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2 pb-1 text-right">
            {payload && <p className="text-[24px] text-fg-muted">{payload.gym.name}</p>}
            {lost ? (
              <p role="status" className="text-[32px] font-semibold text-[color:var(--ink-vermilion-text)]">Signal lost, retrying</p>
            ) : (
              <p className="flex items-center gap-3 text-[32px] font-semibold tabular-nums">
                <span aria-hidden="true" className="tv-live size-3 bg-fg" />
                Live <Clock />
              </p>
            )}
          </div>
        </header>
        <div className="relative min-h-0 flex-1">
          {payload && <GymMap tv payload={payload} layers={layers} flips={live.flips} tier={tier} selectedWallId={null} onSelectWall={() => {}} />}
        </div>
      </section>

      <aside className="flex min-h-0 flex-col border border-hair">
        <Panel title="Top holders">
          <ul className="flex flex-col">
            {TIERS.map((t) => {
              const h = holders[t];
              return (
                <li key={t} data-testid={`tv-holder-${t}`} className="relative flex items-baseline gap-4 border-t border-hair py-1.5 first:border-t-0">
                  {t === tier && <span aria-hidden="true" className="absolute -left-8 inset-y-0 w-1 bg-fg" />}
                  <span className="w-[110px] text-[34px] font-bold tracking-[-0.01em]">{sentenceCase(t)}</span>
                  <span className={`min-w-0 flex-1 truncate text-[26px] leading-tight ${h ? '' : 'text-[22px] text-fg-muted'}`}>
                    {h ? h.name : 'No holder'}
                  </span>
                  <span className="text-[20px] tabular-nums text-fg-muted">{h ? wallCount(h.layers) : ''}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title={`Walls in ${sentenceCase(tier)}`}>
          {rows.length === 0 ? (
            <Empty>No holders yet.</Empty>
          ) : (
            <ul data-testid="tv-walls" className="flex flex-col">
              {rows.slice(0, MAX_WALL_ROWS).map((r) => (
                <li key={r.id} data-wall-row={r.id} className="flex items-center gap-3 border-t border-hair py-1 first:border-t-0">
                  <svg aria-hidden="true" width={16} height={16} className="shrink-0 overflow-visible">
                    <StateGlyph kind={r.glyph} ink="c" x={0} y={0} size={14} />
                  </svg>
                  <span className="w-16 shrink-0 text-[20px] tabular-nums text-fg-muted">{r.tag}</span>
                  <span className="min-w-0 flex-1 truncate text-[22px]">{r.name}</span>
                  <span className="text-[20px] tabular-nums text-fg-muted">{r.state}</span>
                </li>
              ))}
              {rows.length > MAX_WALL_ROWS && (
                <li className="border-t border-hair pt-1 text-[18px] text-fg-muted">{rows.length - MAX_WALL_ROWS} more {rows.length - MAX_WALL_ROWS === 1 ? 'wall' : 'walls'}</li>
              )}
            </ul>
          )}
        </Panel>
        <Panel title="Crews">
          {crews.length === 0 ? (
            <Empty>No crews yet.</Empty>
          ) : (
            <ol className="flex flex-col">
              {crews.slice(0, 5).map((c, i) => (
                <li key={c.id} className="flex items-baseline gap-4 border-t border-hair py-1 first:border-t-0">
                  <span className="w-8 text-[20px] tabular-nums text-fg-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[24px]">{c.name}</span>
                  <span className="text-[22px] tabular-nums">{wallCount(c.walls)}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel title="Fresh sets">
          {fresh.length === 0 ? (
            <Empty>No fresh sets.</Empty>
          ) : (
            <ul className="flex flex-col">
              {fresh.slice(0, 4).map((f) => (
                <li key={f.id} className="flex items-baseline gap-4 border-t border-hair py-1 first:border-t-0">
                  <span className="min-w-0 flex-1 truncate text-[22px]">{f.wall}</span>
                  <span className="text-[20px] tabular-nums text-fg-muted">{Math.round(f.pct * 100)}% broken in</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="First ascents">
          {fa.length === 0 ? (
            <Empty>No first ascents yet.</Empty>
          ) : (
            <ul className="flex flex-col">
              {fa.slice(0, 4).map((f) => (
                <li key={f.id} className="flex items-baseline gap-4 border-t border-hair py-1.5 first:border-t-0">
                  <span className="min-w-0 flex-1 truncate text-[26px]">{f.name}</span>
                  <span className="text-[20px] text-fg-muted">{f.climb}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </aside>
    </div>
  );
}

async function fetchCrews(slug: GymSlug): Promise<TvCrew[]> {
  const res = await fetch(`/api/gyms/${slug}/crews`);
  if (!res.ok) throw new Error(`crews → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.TvCrewsSchema.parse(await res.json()).crews;
}

/** A gym the database doesn't hold: the TV says so instead of drawing an empty wall. */
function TvMissing({ name }: { name?: string }) {
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      {name && <h1 className="text-[64px] leading-[1.05] font-bold tracking-[-0.02em]">{name}</h1>}
      <p data-gym-missing className="text-[32px] text-fg-muted">We don’t have this gym’s walls yet.</p>
    </div>
  );
}

export function TvScreen() {
  const { slug } = useParams({ strict: false }) as { slug?: string };
  if (!isGymSlug(slug)) return <TvMissing />;
  return <TvForGym slug={slug} />;
}

function TvForGym({ slug }: { slug: GymSlug }) {
  // A failed fetch leaves the panel on its empty state; the next poll tries again.
  const crews = useQuery({ queryKey: ['tv-crews', slug], queryFn: () => fetchCrews(slug), retry: false, refetchInterval: 60_000, refetchIntervalInBackground: true });
  return <TvView slug={slug} crews={crews.data} />;
}
