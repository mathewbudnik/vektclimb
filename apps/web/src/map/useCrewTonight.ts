// The signed-in player's crew's sends at one gym today, in gym time (GET /api/gyms/:slug/crew-tonight). The server
// answers 401 to a signed-out viewer, so nothing is fetched unless `signedIn` and `enabled` are both true.
import { useQuery } from '@tanstack/react-query';
import type { GymSlug } from '@vekt/shared';

/** Prefix of every gym's query. */
export const CREW_TONIGHT_KEY = ['crew-tonight'] as const;

async function fetchCrewTonight(gym: GymSlug) {
  const res = await fetch(`/api/gyms/${gym}/crew-tonight`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/gyms/${gym}/crew-tonight → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.CrewTonightSchema.parse(await res.json());
}

export function useCrewTonight(gym: GymSlug, signedIn: boolean, enabled: boolean) {
  return useQuery({ queryKey: [...CREW_TONIGHT_KEY, gym], queryFn: () => fetchCrewTonight(gym), enabled: signedIn && enabled, retry: false, staleTime: 30_000 });
}
