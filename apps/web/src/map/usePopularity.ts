// How many real sends each live climb at one gym had in the last 7 days (GET /api/gyms/:slug/popularity). Public,
// so it loads signed out too. Nothing is fetched until the map's popularity layer is on (`enabled`).
import { useQuery } from '@tanstack/react-query';
import type { GymSlug } from '@vekt/shared';

/** Prefix of every gym's query. */
export const POPULARITY_KEY = ['popularity'] as const;

async function fetchPopularity(gym: GymSlug) {
  const res = await fetch(`/api/gyms/${gym}/popularity`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/gyms/${gym}/popularity → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.GymPopularitySchema.parse(await res.json());
}

export function usePopularity(gym: GymSlug, enabled: boolean) {
  return useQuery({ queryKey: [...POPULARITY_KEY, gym], queryFn: () => fetchPopularity(gym), enabled, retry: false, staleTime: 30_000 });
}
