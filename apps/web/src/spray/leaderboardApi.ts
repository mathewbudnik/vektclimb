// GET /api/gyms/:slug/spray-leaderboard and its hook. Online only.
import { useQuery } from '@tanstack/react-query';
import type { SprayLeaderboard, SprayLeaderboardPeriod } from '@vekt/shared';
import { ApiError } from '../session';
import { SPRAY_GC_MS } from './browseApi';

export async function fetchSprayLeaderboard(slug: string, period: SprayLeaderboardPeriod): Promise<SprayLeaderboard> {
  const res = await fetch(`/api/gyms/${encodeURIComponent(slug)}/spray-leaderboard?period=${period}`, { credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, 'failed');
  const { SprayLeaderboardSchema } = await import('@vekt/shared');
  return SprayLeaderboardSchema.parse(await res.json());
}

export const useSprayLeaderboard = (slug: string, period: SprayLeaderboardPeriod) =>
  useQuery({ queryKey: ['spray', 'leaderboard', slug, period], queryFn: () => fetchSprayLeaderboard(slug, period), retry: false, staleTime: 0, gcTime: SPRAY_GC_MS });
