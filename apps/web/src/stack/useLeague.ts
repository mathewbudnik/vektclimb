// The Divisions league board: GET /api/gyms/:slug/league (spec 2026-11-25).
import type { LeagueBoard } from '@vekt/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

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

/** Load every floor's board for this week in the background, so tapping a floor is instant. */
export function usePrefetchFloors(count: number, ready: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!ready) return;
    for (let f = 0; f < count; f++) void qc.prefetchQuery({ queryKey: [...LEAGUE_KEY, SLUG, f, 'this'], queryFn: () => fetchLeague(f, 'this'), staleTime: 30_000 });
  }, [qc, count, ready]);
}

export async function markLeagueSeen(): Promise<void> {
  await fetch(`/api/gyms/${SLUG}/league/seen`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' } });
}
