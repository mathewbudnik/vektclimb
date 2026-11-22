// The banked sets this player has a recap card for (GET /api/recap). Only asked once signed in.
import { useQuery } from '@tanstack/react-query';
import type { RecapList } from '@vekt/shared';

async function fetchRecaps(): Promise<RecapList> {
  const res = await fetch('/api/recap', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/recap → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.RecapListSchema.parse(await res.json());
}

export function useRecaps(enabled: boolean) {
  return useQuery({ queryKey: ['recaps'], queryFn: fetchRecaps, enabled, retry: false, staleTime: 60_000 });
}
