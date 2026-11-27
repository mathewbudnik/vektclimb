// The signed-in player's crew (GET /api/crews/mine): roster, score, held walls and the activity feed.
import { useQuery } from '@tanstack/react-query';
import type { CrewMine, GymSlug } from '@vekt/shared';
import { useGym } from '../gym/GymContext';

export const CREW_KEY = ['crew'] as const;
export const crewKey = (slug: GymSlug) => [...CREW_KEY, slug] as const;

/** The selected gym has no walls here yet (404 `gym_not_found`): says nothing about whether the player has a crew. */
export class GymNotFoundError extends Error {
  constructor() {
    super('gym_not_found');
  }
}

/** null when the player has no crew (404 `not_in_crew`). Throws GymNotFoundError for a gym that isn't seeded. */
async function fetchCrew(slug: GymSlug): Promise<CrewMine | null> {
  const res = await fetch(`/api/crews/mine?gym=${slug}`, { credentials: 'same-origin' });
  if (res.status === 404) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (body.error === 'gym_not_found') throw new GymNotFoundError();
    return null;
  }
  if (!res.ok) throw new Error(`/api/crews/mine → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.CrewMineSchema.parse(await res.json());
}

export function useCrew(enabled: boolean) {
  const { slug } = useGym();
  return useQuery({ queryKey: crewKey(slug), queryFn: () => fetchCrew(slug), enabled, retry: false, staleTime: 15_000 });
}
