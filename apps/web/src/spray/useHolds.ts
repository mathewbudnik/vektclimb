import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SprayHold } from '@vekt/shared';
import { fetchHolds, saveHolds, sprayHoldsKey } from './api';
import { SPRAY_GC_MS } from './browseApi';

/** The copy the problem list draws its thumbnails from. It is kept for the session, so it has a key of its own: the hold editor
 *  copies the first set it sees, and must never start from one that was kept from earlier. */
const keptKey = (photoId: string) => [...sprayHoldsKey(photoId), 'kept'] as const;

/**
 * The saved holds of one photo. The editor copies them once and then works on its own copy, so nothing refetches by itself:
 * `refetch` is for "Load their holds". `keep` is for the list's thumbnails: the set is kept for the session (and read offline).
 */
export const useHolds = (photoId: string | null, enabled = true, keep = false) =>
  useQuery({
    queryKey: keep ? keptKey(photoId ?? '') : sprayHoldsKey(photoId ?? ''),
    queryFn: () => fetchHolds(photoId!),
    enabled: enabled && photoId !== null,
    retry: false,
    staleTime: 0,
    gcTime: keep ? SPRAY_GC_MS : 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

/** Sends the whole set. Throws the HoldSaveError for holdsCopy.ts to word. */
export function useSaveHolds(photoId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (body: { baseVersion: number; holds: SprayHold[] }) => saveHolds(photoId, body),
    onSuccess: (set) => {
      qc.setQueryData(sprayHoldsKey(photoId), set);
      qc.setQueryData(keptKey(photoId), set);
    },
  });
  return { save: (body: { baseVersion: number; holds: SprayHold[] }) => m.mutateAsync(body) };
}
