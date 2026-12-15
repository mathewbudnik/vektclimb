// The climbs on one gym's walls that the signed-in player has sent (GET /api/me/sent). The map takes them off
// its "left to send" chips. `flashed` is the subset sent on the first try.
import { useQuery } from '@tanstack/react-query';
import type { GymSlug } from '@vekt/shared';

/** Prefix of every gym's query: invalidating it after a log refreshes them all. */
export const SENT_KEY = ['sent'] as const;

interface SentSets {
  sent: ReadonlySet<string>;
  flashed: ReadonlySet<string>;
}

async function fetchSent(gym: GymSlug): Promise<SentSets> {
  const res = await fetch(`/api/me/sent?gym=${gym}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/sent → ${res.status}`);
  const api = await import('@vekt/shared');
  const body = api.SentSchema.parse(await res.json());
  return { sent: new Set(body.climbIds), flashed: new Set(body.flashedIds) };
}

export function useSent(gym: GymSlug, enabled: boolean) {
  const query = useQuery({ queryKey: [...SENT_KEY, gym], queryFn: () => fetchSent(gym), enabled, retry: false, staleTime: 30_000 });
  return { ...query, data: query.data?.sent, flashed: query.data?.flashed };
}
