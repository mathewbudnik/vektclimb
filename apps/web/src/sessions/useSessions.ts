// The signed-in player's sessions (GET /api/me/sessions): ascents grouped by gym-local day, plus weekly volume.
import { useQuery } from '@tanstack/react-query';
import type { Sessions } from '@vekt/shared';

export const SESSIONS_KEY = ['sessions'] as const;

async function fetchSessions(): Promise<Sessions> {
  const res = await fetch('/api/me/sessions', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/sessions → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.SessionsSchema.parse(await res.json());
}

export function useSessions(enabled: boolean) {
  return useQuery({ queryKey: SESSIONS_KEY, queryFn: fetchSessions, enabled, retry: false, staleTime: 30_000 });
}
