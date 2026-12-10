import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SprayHold } from '@vekt/shared';
import { fetchHolds, saveHolds, sprayHoldsKey } from './api';

/**
 * The saved holds of one photo. The editor copies them once and then works on its own copy, so nothing refetches by itself:
 * `refetch` is for "Load their holds".
 */
export const useHolds = (photoId: string | null, enabled = true) =>
  useQuery({
    queryKey: sprayHoldsKey(photoId ?? ''),
    queryFn: () => fetchHolds(photoId!),
    enabled: enabled && photoId !== null,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

/** Sends the whole set. Throws the HoldSaveError for holdsCopy.ts to word. */
export function useSaveHolds(photoId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (body: { baseVersion: number; holds: SprayHold[] }) => saveHolds(photoId, body),
    onSuccess: (set) => qc.setQueryData(sprayHoldsKey(photoId), set),
  });
  return { save: (body: { baseVersion: number; holds: SprayHold[] }) => m.mutateAsync(body) };
}
