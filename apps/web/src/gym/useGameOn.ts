import { useQuery } from '@tanstack/react-query';
import { fetchGym, noRetryIfMissing } from './fetchGym';
import { useGym } from './GymContext';

/** Whether the territory game is on at the current gym. False while the gym loads (the game is off by default, so a cold load never flashes game UI that then disappears). Shares the map's query, with a minute of freshness and the map's retry rule so this check on every route doesn't refetch the gym on each focus. */
export function useGameOn(): boolean {
  const { slug } = useGym();
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug), retry: noRetryIfMissing, staleTime: 60_000 });
  return gym.data?.gym.game ?? false;
}
