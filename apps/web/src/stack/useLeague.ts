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

/**
 * Load the boards of `focus` and the floors either side of it (clamped to the league), so a step
 * up or down is instant. Pass the viewer's floor, or the focused floor when signed out (Bronze:
 * Bronze and Silver). The board already on screen seeds its own floor's key instead of refetching.
 */
export function usePrefetchFloors(focus: number, count: number, loaded: LeagueBoard | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!loaded) return;
    if (loaded.week === 'this') qc.setQueryData([...LEAGUE_KEY, SLUG, loaded.floor, 'this'], (old: LeagueBoard | undefined) => old ?? loaded);
    for (let f = Math.max(0, focus - 1); f <= Math.min(count - 1, focus + 1); f++) {
      if (loaded.week === 'this' && f === loaded.floor) continue;
      void qc.prefetchQuery({ queryKey: [...LEAGUE_KEY, SLUG, f, 'this'], queryFn: () => fetchLeague(f, 'this'), staleTime: 30_000 });
    }
  }, [qc, focus, count, loaded]);
}

export async function markLeagueSeen(): Promise<void> {
  await fetch(`/api/gyms/${SLUG}/league/seen`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' } });
}
