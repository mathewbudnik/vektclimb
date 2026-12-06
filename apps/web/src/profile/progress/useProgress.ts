// The signed-in player's progress (GET /api/me/progress): grade pyramid per range plus personal bests.
import { useQuery } from '@tanstack/react-query';
import type { Progress } from '@vekt/shared';

export const PROGRESS_KEY = ['progress'] as const;

async function fetchProgress(): Promise<Progress> {
  const res = await fetch('/api/me/progress', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/progress → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.ProgressSchema.parse(await res.json());
}

export function useProgress(enabled: boolean) {
  return useQuery({ queryKey: PROGRESS_KEY, queryFn: fetchProgress, enabled, retry: false, staleTime: 30_000 });
}
