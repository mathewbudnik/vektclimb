import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SprayProblem, SprayProblemCreate, SprayProblemPatch } from '@vekt/shared';
import { createProblem, deleteProblem, fetchMyProblems, fetchProblem, hideProblem, patchProblem, sprayMyProblemsKey, sprayProblemKey } from './problemsApi';

/** One problem. `live` false stops refetching on focus and reconnect (the setter, which works on its own copy). */
export const useProblem = (id: string, enabled = true, live = true) =>
  useQuery({ queryKey: sprayProblemKey(id), queryFn: () => fetchProblem(id), enabled, retry: false, staleTime: 0, refetchOnWindowFocus: live, refetchOnReconnect: live });

/** The caller's own problems on a wall, drafts included. */
export const useMyProblems = (wallId: string, enabled = true) =>
  useQuery({ queryKey: sprayMyProblemsKey(wallId), queryFn: () => fetchMyProblems(wallId), enabled, retry: false, staleTime: 0 });

/** Every write refreshes the problem and the lists it shows in. Each throws the ProblemError for problemsCopy.ts to word. */
export function useProblemActions() {
  const qc = useQueryClient();
  const lists = () => qc.invalidateQueries({ queryKey: ['spray', 'myProblems'] });
  const stored = (p: SprayProblem) => {
    qc.setQueryData(sprayProblemKey(p.id), p);
    return lists();
  };
  const create = useMutation({ mutationFn: ({ wallId, body }: { wallId: string; body: SprayProblemCreate }) => createProblem(wallId, body), onSuccess: stored });
  const patch = useMutation({ mutationFn: ({ id, body }: { id: string; body: SprayProblemPatch }) => patchProblem(id, body), onSuccess: stored });
  const remove = useMutation({
    mutationFn: (id: string) => deleteProblem(id),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: sprayProblemKey(id) });
      return lists();
    },
  });
  const hide = useMutation({ mutationFn: ({ id, hidden }: { id: string; hidden: boolean }) => hideProblem(id, hidden), onSuccess: (_, v) => qc.invalidateQueries({ queryKey: sprayProblemKey(v.id) }) });
  return {
    create: (wallId: string, body: SprayProblemCreate) => create.mutateAsync({ wallId, body }),
    patch: (id: string, body: SprayProblemPatch) => patch.mutateAsync({ id, body }),
    remove: (id: string) => remove.mutateAsync(id),
    hide: (id: string, hidden: boolean) => hide.mutateAsync({ id, hidden }),
  };
}
