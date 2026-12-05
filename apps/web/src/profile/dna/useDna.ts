// The signed-in climber's DNA (GET /api/me/dna), read fresh from their sends and tags.
import { useQuery } from '@tanstack/react-query';
import type { Dna } from '@vekt/shared';

export const DNA_KEY = ['dna'] as const;

async function fetchDna(): Promise<Dna> {
  const res = await fetch('/api/me/dna', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/dna → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.DnaSchema.parse(await res.json());
}

export function useDna(enabled: boolean) {
  return useQuery({ queryKey: DNA_KEY, queryFn: fetchDna, retry: false, staleTime: 30_000, enabled });
}
