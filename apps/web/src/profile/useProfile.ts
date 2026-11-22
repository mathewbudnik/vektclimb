// The signed-in player's profile (GET /api/me/profile): level, XP, style points, banners, FA names, history.
import { useQuery } from '@tanstack/react-query';
import type { Profile } from '@vekt/shared';

export const PROFILE_KEY = ['profile'] as const;

async function fetchProfile(): Promise<Profile> {
  const res = await fetch('/api/me/profile', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/profile → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.ProfileSchema.parse(await res.json());
}

export function useProfile(enabled: boolean) {
  return useQuery({ queryKey: PROFILE_KEY, queryFn: fetchProfile, enabled, retry: false, staleTime: 30_000 });
}
