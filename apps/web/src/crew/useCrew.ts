// The signed-in player's crew (GET /api/crews/mine): roster, score, held walls and the activity feed.
import { useQuery } from '@tanstack/react-query';
import type { CrewMine } from '@vekt/shared';

export const CREW_KEY = ['crew'] as const;

/** null when the player has no crew (404). */
async function fetchCrew(): Promise<CrewMine | null> {
  const res = await fetch('/api/crews/mine', { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`/api/crews/mine → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.CrewMineSchema.parse(await res.json());
}

export function useCrew(enabled: boolean) {
  return useQuery({ queryKey: CREW_KEY, queryFn: fetchCrew, enabled, retry: false, staleTime: 15_000 });
}
