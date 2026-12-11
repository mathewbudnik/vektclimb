import { useQuery } from '@tanstack/react-query';
import { SPRAY_GC_MS } from './browseApi';
import { fetchHolds } from './api';
import { fetchHoldUse, fetchPhotoHistory, sprayHoldUseKey, sprayPhotosKey } from './resetApi';

/** A wall's published photos. `enabled` is false while signed out. Refetched on mount: a new photo changes it. */
export const usePhotoHistory = (wallId: string, enabled = true) =>
  useQuery({ queryKey: sprayPhotosKey(wallId), queryFn: () => fetchPhotoHistory(wallId), enabled, retry: false, staleTime: 0, gcTime: SPRAY_GC_MS });

/** The hold use of one photo, asked for only while the staff heatmap is on. Never kept: it changes whenever a problem is set. */
export const useHoldUse = (photoId: string | null, enabled: boolean) =>
  useQuery({ queryKey: sprayHoldUseKey(photoId ?? ''), queryFn: () => fetchHoldUse(photoId!), enabled: enabled && photoId !== null, retry: false, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false });

/** The first of these older photos (nearest first) that has holds, for "Copy holds from the last photo". Null when none does. */
export const useCopyOutlines = (photoIds: string[], enabled: boolean) =>
  useQuery({
    queryKey: ['spray', 'copyFrom', ...photoIds],
    queryFn: async () => {
      for (const id of photoIds) {
        const set = await fetchHolds(id);
        if (set && set.holds.length > 0) return set;
      }
      return null;
    },
    enabled: enabled && photoIds.length > 0,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
