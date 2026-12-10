import { useQuery } from '@tanstack/react-query';
import { fetchGym, noRetryIfMissing } from './fetchGym';
import { useGym } from './GymContext';

/** True until the current gym has loaded or failed. The same query as useGameOn, so no extra request. Not pending while the request is paused offline with nothing cached: nothing is coming, and useGameOn already reads that as the game being on. */
export function useGymPayloadPending(): boolean {
  const { slug } = useGym();
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug), retry: noRetryIfMissing, staleTime: 60_000 });
  return gym.isPending && gym.fetchStatus !== 'paused';
}
