// The problem list for one photo and filter, the live count in the filter sheet, and the gym's foot-rule presets.
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { browseKey } from '@vekt/shared';
import { useEffect, useState } from 'react';
import { SPRAY_BROWSE_GC_MS, SPRAY_GC_MS, addFootRule, fetchBrowsePage, fetchFootRules, removeFootRule, sprayBrowseCountKey, sprayBrowseKey, sprayFootRulesKey } from './browseApi';
import type { BrowseState } from './browseFilter';

export const COUNT_DEBOUNCE_MS = 300;
const FRESH_MS = 30_000;
const COUNT_GC_MS = 60_000;

/** The pages of one filter on one photo. The same key is read by the problem page for Previous and Next. */
export function useBrowse(photoId: string | null, query: BrowseState, enabled = true) {
  return useInfiniteQuery({
    queryKey: sprayBrowseKey(photoId ?? '', browseKey(photoId ?? '', query)),
    queryFn: ({ pageParam }) => fetchBrowsePage(photoId!, query, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: enabled && photoId !== null,
    retry: false,
    staleTime: FRESH_MS,
    gcTime: SPRAY_BROWSE_GC_MS,
    // A new search or filter keeps the old list on screen until the new one arrives.
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}

/**
 * How many problems a filter in the sheet would show: the first page of that filter, fetched 300 ms after the last change.
 * Under its own cache key, so it never touches a list that is loaded. Null while counting, with no connection, or when `pending` is null.
 */
export function useBrowseCount(photoId: string, pending: BrowseState | null): number | null {
  const qc = useQueryClient();
  const key = pending ? browseKey(photoId, pending) : null;
  const [got, setGot] = useState<{ key: string; total: number } | null>(null);
  useEffect(() => {
    if (!pending || !key) return;
    let live = true;
    const timer = setTimeout(() => {
      qc.fetchQuery({
        queryKey: sprayBrowseCountKey(photoId, key),
        queryFn: () => fetchBrowsePage(photoId, pending, null).then((page) => page.total ?? 0),
        staleTime: FRESH_MS,
        gcTime: COUNT_GC_MS,
      }).then(
        (total) => live && setGot({ key, total }),
        () => {},
      );
    }, COUNT_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // `pending` is rebuilt on every render; `key` is what identifies it.
  }, [photoId, key, qc]);
  return got && got.key === key ? got.total : null;
}

/** The gym's presets, and whether this player can change them. */
export const useFootRules = (wallId: string, enabled = true) =>
  useQuery({ queryKey: sprayFootRulesKey(wallId), queryFn: () => fetchFootRules(wallId), enabled, retry: false, staleTime: FRESH_MS, gcTime: SPRAY_GC_MS });

/** Each throws the ApiError (with its reason) for browseCopy.presetError to word. */
export function useFootRuleActions() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ['spray', 'footRules'] });
  const add = useMutation({ mutationFn: ({ wallId, label }: { wallId: string; label: string }) => addFootRule(wallId, label), onSuccess: done });
  const remove = useMutation({ mutationFn: (id: string) => removeFootRule(id), onSuccess: done });
  return {
    add: (wallId: string, label: string) => add.mutateAsync({ wallId, label }),
    remove: (id: string) => remove.mutateAsync(id),
  };
}
