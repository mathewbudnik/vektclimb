// Tries (before the first send, all days) and project flag for each climb the player has touched (GET /api/me/climbs), plus the
// two taps that change them. Both taps update the cache first. A try goes through the offline try queue, so with no
// signal it waits on the device and still shows; a project tap rolls back if the server says no.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GymSlug, MyClimbs, TriesResponse } from '@vekt/shared';
import { useMe } from '../session';
import { useLogQueue } from '../log/useLogQueue';
import { tryQueue, withPending } from '../log/tryQueue';
import { PROJECTS_KEY } from './useProjects';

export const MY_CLIMBS_KEY = 'my-climbs';
const keyOf = (gym: GymSlug) => [MY_CLIMBS_KEY, gym] as const;

/** The server's state with `userId`'s tries still waiting on this device added in. */
async function fetchMyClimbs(gym: GymSlug, userId: string | undefined): Promise<MyClimbs> {
  const res = await fetch(`/api/me/climbs?gym=${gym}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/climbs → ${res.status}`);
  const api = await import('@vekt/shared');
  const server = api.MyClimbsSchema.parse(await res.json());
  return userId ? withPending(server, await tryQueue.pending(userId, gym)) : server;
}

export function useClimbState(gym: GymSlug, enabled: boolean, userId?: string) {
  return useQuery({ queryKey: keyOf(gym), queryFn: () => fetchMyClimbs(gym, userId), enabled, retry: false, staleTime: 30_000 });
}

/** A try was refused because the climb was already sent: the server closes a climb's tries at its send. */
export class TrySentError extends Error {}

/** A non-2xx answer, with its status so a caller can tell a refusal (409) from a failure. */
class SendError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function send(path: string, method: string, body: unknown): Promise<Response> {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new SendError(`${path} → ${res.status}`, res.status);
  return res;
}

type Entry = { tries: number; project: boolean };

/**
 * Taps can land faster than the server answers, so the cache is changed by small patches, never by
 * restoring a snapshot: a failed tap applies its inverse and later taps keep their counts, and only
 * the last write in flight refetches.
 */
function useWrites(gym: GymSlug) {
  const qc = useQueryClient();
  const key = keyOf(gym);
  const mutationKey = ['my-climbs-write', gym] as const;
  const patch = (climbId: string, change: (cur: Entry) => Entry) => {
    const prev = qc.getQueryData<MyClimbs>(key);
    qc.setQueryData<MyClimbs>(key, { climbs: { ...prev?.climbs, [climbId]: change(prev?.climbs[climbId] ?? { tries: 0, project: false }) } });
    return prev !== undefined;
  };
  return {
    qc,
    key,
    mutationKey,
    async apply(climbId: string, change: (cur: Entry) => Entry) {
      await qc.cancelQueries({ queryKey: key });
      return { hadEntry: patch(climbId, change) };
    },
    /** Undoes one failed write; with no cache entry to undo against, refetches instead. */
    undo(climbId: string, inverse: (cur: Entry) => Entry, ctx?: { hadEntry: boolean }) {
      if (ctx?.hadEntry) patch(climbId, inverse);
      else void qc.invalidateQueries({ queryKey: key });
    },
    /** Refetch only once the last write in flight has answered. */
    settle() {
      if (qc.isMutating({ mutationKey }) === 1) void qc.invalidateQueries({ queryKey: key });
    },
  };
}

/**
 * One tap on the tries counter. It is queued on the device first, then the queue is flushed: offline, the tap waits
 * there and the count keeps it. Only a browser with no IndexedDB posts directly, and rolls back if that fails.
 */
export function useTry(gym: GymSlug) {
  const w = useWrites(gym);
  const userId = useMe().data?.id;
  const { syncTries } = useLogQueue();
  return useMutation({
    mutationKey: w.mutationKey,
    mutationFn: async ({ climbId, delta }: { climbId: string; delta: 1 | -1 }): Promise<TriesResponse | null> => {
      const at = Date.now();
      try {
        if (!userId) throw new Error('signed out');
        await tryQueue.add({ userId, gym, climbId, delta, at, clientId: crypto.randomUUID() });
      } catch {
        try {
          return await (await send(`/api/climbs/${climbId}/tries`, 'POST', { delta, at })).json();
        } catch (e) {
          if (e instanceof SendError && e.status === 409) throw new TrySentError();
          throw e;
        }
      }
      const r = await syncTries();
      if (delta === 1 && r?.sent.includes(climbId)) throw new TrySentError();
      return null;
    },
    onMutate: async ({ climbId, delta }) => {
      // A minus at 0 changes nothing, so its undo must change nothing either.
      let applied = 0;
      const ctx = await w.apply(climbId, (c) => {
        const tries = Math.max(0, c.tries + delta);
        applied = tries - c.tries;
        return { ...c, tries };
      });
      return { ...ctx, applied };
    },
    onError: (_e, { climbId }, ctx) => w.undo(climbId, (c) => ({ ...c, tries: Math.max(0, c.tries - (ctx?.applied ?? 0)) }), ctx),
    onSettled: () => {
      w.settle();
      void w.qc.invalidateQueries({ queryKey: PROJECTS_KEY });
    },
  });
}

/** Mark or unmark a climb as a project. */
export function useProjectToggle(gym: GymSlug) {
  const w = useWrites(gym);
  return useMutation({
    mutationKey: w.mutationKey,
    mutationFn: async ({ climbId, on }: { climbId: string; on: boolean }) => {
      await send(`/api/climbs/${climbId}/project`, 'PUT', { on });
    },
    onMutate: ({ climbId, on }) => w.apply(climbId, (c) => ({ ...c, project: on })),
    onError: (_e, { climbId, on }, ctx) => w.undo(climbId, (c) => ({ ...c, project: !on }), ctx),
    onSettled: () => {
      w.settle();
      void w.qc.invalidateQueries({ queryKey: PROJECTS_KEY });
    },
  });
}
