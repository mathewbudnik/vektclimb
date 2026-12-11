import { useQuery } from '@tanstack/react-query';
import { climberKey, fetchClimber } from './api';

export function useClimber(id: string) {
  return useQuery({ queryKey: climberKey(id), queryFn: () => fetchClimber(id), retry: false, staleTime: 30_000 });
}
