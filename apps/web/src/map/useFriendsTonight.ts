// What the people the signed-in player follows sent at one gym today, in gym time (GET /api/gyms/:slug/friends-tonight): sends
// per climb, counts only. The server answers 401 to a signed-out viewer, so nothing is fetched unless `signedIn` and `enabled`.
import { useQuery } from '@tanstack/react-query';
import type { GymSlug } from '@vekt/shared';

/** Prefix of every gym's query. */
export const FRIENDS_TONIGHT_KEY = ['friends-tonight'] as const;

async function fetchFriendsTonight(gym: GymSlug) {
  const res = await fetch(`/api/gyms/${gym}/friends-tonight`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/gyms/${gym}/friends-tonight → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.FriendsTonightSchema.parse(await res.json());
}

export function useFriendsTonight(gym: GymSlug, signedIn: boolean, enabled: boolean) {
  return useQuery({ queryKey: [...FRIENDS_TONIGHT_KEY, gym], queryFn: () => fetchFriendsTonight(gym), enabled: signedIn && enabled, retry: false, staleTime: 30_000 });
}
