// The Divisions league board: GET /api/gyms/:slug/league (spec 2026-11-25).
import type { LeagueBoard } from '@vekt/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

export const LEAGUE_KEY = ['league'] as const;
const SLUG = 'sst';

async function fetchLeague(floor: number | null, week: 'this' | 'last'): Promise<LeagueBoard> {
  const q = new URLSearchParams({ week });
  if (floor != null) q.set('floor', String(floor));
  const res = await fetch(`/api/gyms/${SLUG}/league?${q}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`league → ${res.status}`);
  const [body, api] = await Promise.all([res.json(), import('@vekt/shared')]);
  return api.LeagueBoardSchema.parse(body);
}

/** `floor` null asks for the viewer's own floor (Bronze when signed out). */
export function useLeague(floor: number | null, week: 'this' | 'last') {
  return useQuery({
    queryKey: [...LEAGUE_KEY, SLUG, floor, week],
    queryFn: () => fetchLeague(floor, week),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

export async function markLeagueSeen(): Promise<void> {
  await fetch(`/api/gyms/${SLUG}/league/seen`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' } });
}
