import { useQuery } from '@tanstack/react-query';
import { fetchGym } from './fetchGym';
import { useGym } from './GymContext';

/** Whether the territory game is on at the current gym. True while the gym loads. Shares the map's query. */
export function useGameOn(): boolean {
  const { slug } = useGym();
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug) });
  return gym.data?.gym.game ?? true;
}
