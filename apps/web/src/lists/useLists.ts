import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addToList, createList, deleteList, fetchList, fetchMyLists, listKey, MY_LISTS_KEY, myListsForKey, patchList, removeFromList } from './api';

const LISTS = ['lists'] as const;

/** Your lists; with a climb id, each carries `has` (is that climb in it). `enabled` false while signed out. */
export function useMyLists(climbId?: string, enabled = true) {
  return useQuery({ queryKey: climbId ? myListsForKey(climbId) : MY_LISTS_KEY, queryFn: () => fetchMyLists(climbId), enabled, retry: false, staleTime: 30_000 });
}

export function useList(id: string, enabled = true) {
  return useQuery({ queryKey: listKey(id), queryFn: () => fetchList(id), enabled, retry: false, staleTime: 30_000 });
}

/** Every write refreshes all list reads (yours, yours-for-a-climb, and pages). Each throws the ApiError. */
export function useListActions() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: LISTS });
  return {
    create: async (input: { name: string; public: boolean }) => {
      const made = await createList(input);
      await done();
      return made;
    },
    patch: async (id: string, patch: { name?: string; public?: boolean }) => {
      await patchList(id, patch);
      await done();
    },
    remove: async (id: string) => {
      await deleteList(id);
      // Refresh your lists but not this page: it is mounted and would refetch a 404 before the screen leaves.
      await qc.invalidateQueries({ queryKey: MY_LISTS_KEY });
      qc.removeQueries({ queryKey: listKey(id) });
    },
    add: async (id: string, climbId: string) => {
      await addToList(id, climbId);
      await done();
    },
    removeItem: async (id: string, climbId: string) => {
      await removeFromList(id, climbId);
      await done();
    },
  };
}
