import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SprayProblem, SprayProblemCreate, SprayProblemPatch } from '@vekt/shared';
import { SPRAY_GC_MS } from './browseApi';
import { refreshAfterAscentChange } from '../sessions/ascentApi';
import { sprayLogQueue, type PendingLog } from './logQueue';
import { deliverSentIt } from './problemSave';
import { postLog, spraySocialKey } from './socialApi';
import { createProblem, deleteProblem, fetchProblem, hideProblem, patchProblem, sprayProblemKey } from './problemsApi';

/** One problem. `live` false stops refetching on focus and reconnect (the setter, which works on its own copy). */
export const useProblem = (id: string, enabled = true, live = true) =>
  useQuery({ queryKey: sprayProblemKey(id), queryFn: () => fetchProblem(id), enabled, retry: false, staleTime: 0, gcTime: SPRAY_GC_MS, refetchOnWindowFocus: live, refetchOnReconnect: live });

/** Every write refreshes the problem and the lists it shows in: the wall's problem lists and the gym sheet's counts. Each throws the ProblemError for problemsCopy.ts to word. */
export function useProblemActions() {
  const qc = useQueryClient();
  const lists = () => Promise.all([qc.invalidateQueries({ queryKey: ['spray', 'browse'] }), qc.invalidateQueries({ queryKey: ['spray', 'list'] }), qc.invalidateQueries({ queryKey: ['spray', 'walls'] })]);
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
  const hide = useMutation({ mutationFn: ({ id, hidden }: { id: string; hidden: boolean }) => hideProblem(id, hidden), onSuccess: (_, v) => Promise.all([qc.invalidateQueries({ queryKey: sprayProblemKey(v.id) }), lists()]) });
  /** `I sent it`: the send goes on the phone's log queue and out at once; then the page's counts, the sessions and the lists reload. */
  const sentIt = async (log: PendingLog) => {
    const outcome = await deliverSentIt(log, sprayLogQueue, postLog);
    await Promise.all([qc.invalidateQueries({ queryKey: spraySocialKey(log.problemId) }), qc.invalidateQueries({ queryKey: ['spray', 'activity', log.problemId] }), lists(), refreshAfterAscentChange(qc)]);
    return outcome;
  };
  return {
    sentIt,
    create: (wallId: string, body: SprayProblemCreate) => create.mutateAsync({ wallId, body }),
    patch: (id: string, body: SprayProblemPatch) => patch.mutateAsync({ id, body }),
    remove: (id: string) => remove.mutateAsync(id),
    hide: (id: string, hidden: boolean) => hide.mutateAsync({ id, hidden }),
  };
}
