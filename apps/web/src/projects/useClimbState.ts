// Today's tries and project flag for each climb the player has touched (GET /api/me/climbs), plus the
// two taps that change them. Both taps update the cache first and roll back if the server says no.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GymSlug, MyClimbs, TriesResponse } from '@vekt/shared';
import { PROJECTS_KEY } from './useProjects';

export const MY_CLIMBS_KEY = 'my-climbs';
const keyOf = (gym: GymSlug) => [MY_CLIMBS_KEY, gym] as const;

async function fetchMyClimbs(gym: GymSlug): Promise<MyClimbs> {
  const res = await fetch(`/api/me/climbs?gym=${gym}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/climbs → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.MyClimbsSchema.parse(await res.json());
}

export function useClimbState(gym: GymSlug, enabled: boolean) {
  return useQuery({ queryKey: keyOf(gym), queryFn: () => fetchMyClimbs(gym), enabled, retry: false, staleTime: 30_000 });
}

async function send(path: string, method: string, body: unknown): Promise<Response> {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res;
}

/** Applies `patch` to one climb's entry in the cache (creating it if missing); returns the cache as it was. */
function useOptimistic(gym: GymSlug) {
  const qc = useQueryClient();
  const key = keyOf(gym);
  return {
    qc,
    key,
    async apply(climbId: string, patch: (cur: { tries: number; project: boolean }) => { tries: number; project: boolean }) {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<MyClimbs>(key);
      const cur = prev?.climbs[climbId] ?? { tries: 0, project: false };
      qc.setQueryData<MyClimbs>(key, { climbs: { ...prev?.climbs, [climbId]: patch(cur) } });
      return { prev };
    },
    rollback(ctx?: { prev: MyClimbs | undefined }) {
      qc.setQueryData(key, ctx?.prev);
    },
  };
}

/** One tap on the tries counter. */
export function useTry(gym: GymSlug) {
  const o = useOptimistic(gym);
  return useMutation({
    mutationFn: async ({ climbId, delta }: { climbId: string; delta: 1 | -1 }): Promise<TriesResponse> =>
      (await send(`/api/climbs/${climbId}/tries`, 'POST', { delta })).json(),
    onMutate: ({ climbId, delta }) => o.apply(climbId, (c) => ({ ...c, tries: Math.max(0, c.tries + delta) })),
    onError: (_e, _v, ctx) => o.rollback(ctx),
    onSettled: () => o.qc.invalidateQueries({ queryKey: o.key }),
  });
}

/** Mark or unmark a climb as a project. */
export function useProjectToggle(gym: GymSlug) {
  const o = useOptimistic(gym);
  return useMutation({
    mutationFn: async ({ climbId, on }: { climbId: string; on: boolean }) => {
      await send(`/api/climbs/${climbId}/project`, 'PUT', { on });
    },
    onMutate: ({ climbId, on }) => o.apply(climbId, (c) => ({ ...c, project: on })),
    onError: (_e, _v, ctx) => o.rollback(ctx),
    onSettled: () => {
      void o.qc.invalidateQueries({ queryKey: o.key });
      void o.qc.invalidateQueries({ queryKey: PROJECTS_KEY });
    },
  });
}
