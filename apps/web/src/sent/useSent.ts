// The climbs on one gym's walls that the signed-in player has sent (GET /api/me/sent). The map takes them off
// its "left to send" chips.
import { useQuery } from '@tanstack/react-query';
import type { GymSlug } from '@vekt/shared';

/** Prefix of every gym's query: invalidating it after a log refreshes them all. */
export const SENT_KEY = ['sent'] as const;

async function fetchSent(gym: GymSlug): Promise<ReadonlySet<string>> {
  const res = await fetch(`/api/me/sent?gym=${gym}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/sent → ${res.status}`);
  const api = await import('@vekt/shared');
  return new Set(api.SentSchema.parse(await res.json()).climbIds);
}

export function useSent(gym: GymSlug, enabled: boolean) {
  return useQuery({ queryKey: [...SENT_KEY, gym], queryFn: () => fetchSent(gym), enabled, retry: false, staleTime: 30_000 });
}
