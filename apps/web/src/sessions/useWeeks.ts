// The signed-in player's weekly goal and last 12 weeks (GET /api/me/weeks), and setting the goal (PUT /api/me/goal).
import { useQuery } from '@tanstack/react-query';
import type { Weeks } from '@vekt/shared';

export const WEEKS_KEY = ['weeks'] as const;

async function fetchWeeks(): Promise<Weeks> {
  const res = await fetch('/api/me/weeks', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/weeks → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.WeeksSchema.parse(await res.json());
}

export function useWeeks(enabled: boolean) {
  return useQuery({ queryKey: WEEKS_KEY, queryFn: fetchWeeks, enabled, retry: false, staleTime: 30_000 });
}

/** Sessions per week (1–7), or null to clear the goal. Answers with the fresh weeks. */
export async function putGoal(sessions: number | null): Promise<Weeks> {
  const res = await fetch('/api/me/goal', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessions }),
  });
  if (!res.ok) throw new Error(`/api/me/goal → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.WeeksSchema.parse(await res.json());
}
