// The lists side of the wall and problem pages as hooks: the reads (a wall's lists, one list, Saved, a problem's lists) and the writes.
// Every write refreshes every list view, the problem (its Benchmark mark) and the problem lists, so no screen shows the old answer.
// Each write throws the ApiError (or a network error) for listsCopy.ts to word. Game-free.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { SprayListCreate, SprayListPatch } from '@vekt/shared';
import { SPRAY_GC_MS } from './browseApi';
import { createList, deleteList, fetchList, fetchProblemLists, fetchSaved, fetchWallLists, listKey, patchList, problemListsKey, putGymOrder, putOrder, savedKey, setBenchmark, setInList, setSaved, wallListsKey } from './listsApi';

const read = { retry: false, staleTime: 0, gcTime: SPRAY_GC_MS } as const;

export const useWallLists = (wallId: string, enabled: boolean) => useQuery({ queryKey: wallListsKey(wallId), queryFn: () => fetchWallLists(wallId), enabled, ...read });
export const useSprayList = (listId: string) => useQuery({ queryKey: listKey(listId), queryFn: () => fetchList(listId), ...read });
export const useSaved = (wallId: string) => useQuery({ queryKey: savedKey(wallId), queryFn: () => fetchSaved(wallId), ...read });
export const useProblemLists = (problemId: string, enabled: boolean) => useQuery({ queryKey: problemListsKey(problemId), queryFn: () => fetchProblemLists(problemId), enabled, ...read });

/** Every query a list write can change: the wall's lists, each list, Saved, the problem lists, the problem and the problem browser (its counts and filters). */
export const refreshLists = (qc: QueryClient): Promise<unknown> =>
  Promise.all(
    [['spray', 'lists'], ['spray', 'list'], ['spray', 'saved'], ['spray', 'problemLists'], ['spray', 'problem'], ['spray', 'browse'], ['spray', 'browseCount']].map((queryKey) => qc.invalidateQueries({ queryKey })),
  );

export function useListActions() {
  const qc = useQueryClient();
  const after = async <T>(p: Promise<T>): Promise<T> => {
    const out = await p;
    void refreshLists(qc);
    return out;
  };
  return {
    create: (wallId: string, body: SprayListCreate) => after(createList(wallId, body)),
    patch: (listId: string, body: SprayListPatch) => after(patchList(listId, body)),
    remove: (listId: string) => after(deleteList(listId)),
    setIn: (listId: string, problemId: string, on: boolean) => after(setInList(listId, problemId, on)),
    order: (listId: string, problems: string[]) => after(putOrder(listId, problems)),
    gymOrder: (wallId: string, lists: string[]) => after(putGymOrder(wallId, lists)),
    benchmark: (problemId: string, on: boolean) => after(setBenchmark(problemId, on)),
    save: (problemId: string, on: boolean) => after(setSaved(problemId, on)),
  };
}
