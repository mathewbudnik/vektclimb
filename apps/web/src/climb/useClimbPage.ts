// One climb's page data (GET /api/climbs/:id). A 404 is data: the climb isn't there. When the request fails (no
// signal), the page falls back to the climb as the cached gym payload ['gym', slug] has it, with no details.
import { useQuery, useQueryClient, type QueryClient, type UseQueryResult } from '@tanstack/react-query';
import type { ClimbPage, GymPayload } from '@vekt/shared';
import { ApiError } from '../session';

export const climbPageKey = (id: string) => ['climb-page', id] as const;

/** What the cached gym payload knows about a climb: enough for the header, none of the details. */
export type ClimbOffline = Pick<ClimbPage, 'id' | 'gymSlug' | 'wallId' | 'wallName' | 'grade' | 'holdColor' | 'holdColor2'>;

export type ClimbPageState =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error'; retry: () => void }
  | { kind: 'page'; page: ClimbPage }
  | { kind: 'offline'; climb: ClimbOffline };

/** null for a climb the server doesn't have (404). */
export async function fetchClimbPage(id: string): Promise<ClimbPage | null> {
  const res = await fetch(`/api/climbs/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, json.error ?? 'failed');
  }
  const { ClimbPageSchema } = await import('@vekt/shared');
  return ClimbPageSchema.parse(await res.json());
}

/** The climb in whichever cached gym payload holds it, or null. */
export function climbFromGymCache(payloads: (GymPayload | undefined)[], id: string): ClimbOffline | null {
  for (const p of payloads) {
    const c = p?.climbs.find((x) => x.id === id);
    if (!p || !c) continue;
    return {
      id: c.id,
      gymSlug: p.gym.slug as ClimbPage['gymSlug'],
      wallId: c.wallId,
      wallName: p.walls.find((w) => w.id === c.wallId)?.name ?? '',
      grade: c.grade,
      holdColor: c.holdColor,
      holdColor2: c.holdColor2,
    };
  }
  return null;
}

/** `networkMode: 'always'`: offline the request fails at once (so the cached fallback shows) instead of pausing on "Loading". */
export const climbPageOptions = (id: string) => ({
  queryKey: climbPageKey(id),
  queryFn: () => fetchClimbPage(id),
  retry: false,
  staleTime: 15_000,
  networkMode: 'always' as const,
});

type Result = Pick<UseQueryResult<ClimbPage | null>, 'isPending' | 'isError' | 'fetchStatus'> & { data: ClimbPage | null | undefined; refetch: () => unknown };

/** A failed or paused request reads offline when a cached gym has the climb; error when none does. */
export function climbStateOf(q: Result, qc: QueryClient, id: string): ClimbPageState {
  const offline = q.isError || (q.isPending && q.fetchStatus === 'paused');
  if (offline) {
    const cached = climbFromGymCache(qc.getQueriesData<GymPayload>({ queryKey: ['gym'] }).map(([, data]) => data), id);
    return cached ? { kind: 'offline', climb: cached } : { kind: 'error', retry: () => void q.refetch() };
  }
  if (q.isPending) return { kind: 'loading' };
  return q.data == null ? { kind: 'missing' } : { kind: 'page', page: q.data };
}

export function useClimbPage(id: string): ClimbPageState {
  const qc = useQueryClient();
  return climbStateOf(useQuery(climbPageOptions(id)), qc, id);
}
