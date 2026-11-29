// The signed-in player's profile (GET /api/me/profile): level, XP, style points, banners, FA names, history.
import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { Me, Profile } from '@vekt/shared';

export const PROFILE_KEY = ['profile'] as const;

async function fetchProfile(): Promise<Profile> {
  const res = await fetch('/api/me/profile', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/profile → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.ProfileSchema.parse(await res.json());
}

// One definition so the idle prefetch and the hook share the same cache entry and options.
export const profileQuery = { queryKey: PROFILE_KEY, queryFn: fetchProfile, retry: false, staleTime: 30_000 } as const;

export function useProfile(enabled: boolean) {
  return useQuery({ ...profileQuery, enabled });
}

/** Warm the cache for the Profile tab; only a finished sign-up has a profile to fetch (the same gate the screen uses). */
export function prefetchProfileIfSignedIn(qc: QueryClient, me: Me | null | undefined): void {
  if (me?.profileComplete !== true) return;
  void qc.prefetchQuery(profileQuery);
}
