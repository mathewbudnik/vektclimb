// The social side of a problem page as hooks: the reads (social, activity, comments), logging with the offline queue, like, vote and
// comment writes. Each write throws the ApiError (or a network error) for socialCopy.ts to word. Game-free.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { SprayComment, SprayLogAnswer, SprayLogCreate, SprayLogPatch, SpraySocial } from '@vekt/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { refreshAfterAscentChange } from '../sessions/ascentApi';
import { ApiError, useMe } from '../session';
import { SPRAY_GC_MS } from './browseApi';
import { sprayLogQueue, type PendingLog } from './logQueue';
import { deleteComment, deleteLog, fetchActivity, fetchComments, fetchSocial, patchComment, patchLog, postComment, postLog, putVote, setLike, sprayActivityKey, sprayCommentsKey, spraySocialKey } from './socialApi';
import { editedIn, optimisticLike, postedInto, removedFrom, withLike, withVote, type CommentPages } from './socialState';

/** The counts, your logs, the crowd grade and the grade history. */
export const useSocial = (id: string, enabled = true) =>
  useQuery({ queryKey: spraySocialKey(id), queryFn: () => fetchSocial(id), enabled, retry: false, staleTime: 0, gcTime: SPRAY_GC_MS });

export const useActivity = (id: string, enabled = true) =>
  useInfiniteQuery({
    queryKey: sprayActivityKey(id),
    queryFn: ({ pageParam }) => fetchActivity(id, pageParam),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
    retry: false,
    gcTime: SPRAY_GC_MS,
  });

export const useSprayComments = (id: string, enabled = true) =>
  useInfiniteQuery({
    queryKey: sprayCommentsKey(id),
    queryFn: ({ pageParam }) => fetchComments(id, pageParam),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
    retry: false,
    gcTime: SPRAY_GC_MS,
  });

/** Every write that moves a count refreshes the page's social data and the lists it shows in. */
const refreshSocial = (qc: QueryClient, id: string) =>
  Promise.all([qc.invalidateQueries({ queryKey: spraySocialKey(id) }), qc.invalidateQueries({ queryKey: sprayActivityKey(id) }), qc.invalidateQueries({ queryKey: ['spray', 'browse'] })]);

/** What this phone still holds to send for one problem. `reload` reads the queue again (after a tap that queued, or an undo). */
export function usePendingLogs(problemId: string): { rows: PendingLog[]; reload: () => void } {
  const userId = useMe().data?.id ?? null;
  const [rows, setRows] = useState<PendingLog[]>([]);
  const qc = useQueryClient();
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true; // StrictMode runs the cleanup once and then the effect again
    return () => void (alive.current = false);
  }, []);
  const reload = useCallback(() => {
    if (!userId) return setRows([]);
    void sprayLogQueue.pending(userId, problemId).then((r) => alive.current && setRows(r));
  }, [userId, problemId]);
  useEffect(reload, [reload]);
  useEffect(() => {
    window.addEventListener('online', reload);
    // The queue tells us when a flush has finished: the waiting rows are re-read and the page's server state is refreshed.
    const off = sprayLogQueue.subscribe((flushed) => {
      reload();
      if (flushed) void Promise.all([refreshSocial(qc, problemId), refreshAfterAscentChange(qc)]);
    });
    return () => {
      window.removeEventListener('online', reload);
      off();
    };
  }, [reload, qc, problemId]);
  return { rows, reload };
}

export type LogOutcome = { status: 'saved'; answer: SprayLogAnswer } | { status: 'queued' };

/** No answer from the server (no signal, or it fell over): the log is worth keeping on the phone. */
const worthQueuing = (e: unknown): boolean => !(e instanceof ApiError) || e.status >= 500;

export function useLogActions(problemId: string) {
  const qc = useQueryClient();
  const userId = useMe().data?.id ?? null;
  const after = async () => {
    await Promise.all([refreshSocial(qc, problemId), refreshAfterAscentChange(qc)]);
  };
  return {
    /** Posts the log. With no answer it goes to the phone's queue and resolves `queued`; a refusal throws. */
    async log(body: SprayLogCreate): Promise<LogOutcome> {
      try {
        const answer = await postLog(problemId, body);
        void after();
        return { status: 'saved', answer };
      } catch (e) {
        if (!userId || !worthQueuing(e)) throw e;
        await sprayLogQueue.put({ userId, problemId, body, at: Date.now() });
        return { status: 'queued' };
      }
    },
    async edit(logId: string, patch: SprayLogPatch): Promise<void> {
      await patchLog(logId, patch);
      await after();
    },
    async undo(logId: string): Promise<void> {
      await deleteLog(logId);
      await after();
    },
    /** Undo of a log that never left the phone: nothing to tell the server. */
    removeQueued: (clientId: string) => sprayLogQueue.remove(clientId),
  };
}

/** Like and unlike: the count moves at once and goes back if the server refuses. */
export function useLike(problemId: string) {
  const qc = useQueryClient();
  const key = spraySocialKey(problemId);
  const m = useMutation({
    mutationFn: (want: boolean) => setLike(problemId, want),
    onMutate: async (want) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<SpraySocial>(key);
      if (before) qc.setQueryData(key, optimisticLike(before, want));
      return { before };
    },
    onError: (_e, _want, ctx) => {
      if (ctx?.before) qc.setQueryData(key, ctx.before);
    },
    onSuccess: (answer) => {
      qc.setQueryData<SpraySocial | undefined>(key, (s) => s && withLike(s, answer));
      void qc.invalidateQueries({ queryKey: ['spray', 'browse'] });
    },
  });
  return { set: (want: boolean) => m.mutateAsync(want), busy: m.isPending };
}

/** A grade vote (0 to 17) or null to take it back. The crowd line takes the server's answer. */
export function useVote(problemId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (grade: number | null) => putVote(problemId, grade),
    onSuccess: (answer) => qc.setQueryData<SpraySocial | undefined>(spraySocialKey(problemId), (s) => s && withVote(s, answer)),
  });
  return { vote: (grade: number | null) => m.mutateAsync(grade), busy: m.isPending };
}

/** Post (the id is made on the phone, so a retry can't double), edit and delete your own comments. */
export function useCommentActions(problemId: string) {
  const qc = useQueryClient();
  const key = sprayCommentsKey(problemId);
  const counts = () => Promise.all([qc.invalidateQueries({ queryKey: spraySocialKey(problemId) }), qc.invalidateQueries({ queryKey: ['spray', 'browse'] })]);
  return {
    post: async (text: string, id: string = crypto.randomUUID()): Promise<SprayComment> => {
      const c = await postComment(problemId, id, text);
      qc.setQueryData<CommentPages | undefined>(key, (d) => postedInto(d, c));
      void counts();
      return c;
    },
    edit: async (id: string, text: string): Promise<SprayComment> => {
      const c = await patchComment(id, text);
      qc.setQueryData<CommentPages | undefined>(key, (d) => editedIn(d, c));
      return c;
    },
    remove: async (id: string): Promise<void> => {
      await deleteComment(id);
      qc.setQueryData<CommentPages | undefined>(key, (d) => removedFrom(d, id));
      void counts();
    },
    /** After a report: the server now leaves the reporter's view of it out. */
    refresh: () => void qc.invalidateQueries({ queryKey: key }),
  };
}
