import { useQuery } from '@tanstack/react-query';
import { fetchGym, noRetryIfMissing } from './fetchGym';
import { useGym } from './GymContext';

/** True until the current gym has loaded or failed. The same query as useGameOn, so no extra request. */
export function useGymPayloadPending(): boolean {
  const { slug } = useGym();
  return useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug), retry: noRetryIfMissing, staleTime: 60_000 }).isPending;
}
