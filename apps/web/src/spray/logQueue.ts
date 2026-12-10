// The offline queue for spray logs (S5): a send, flash or attempt tapped with no signal waits here and is posted to the problem later.
// Modelled on log/rateQueue.ts: each row belongs to the player who tapped it, and another player's rows stay held on the phone.
// Never goes through /api/log (that is the climb queue).
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SprayLogCreate } from '@vekt/shared';

const STORE = 'logs';

/** A log nobody could deliver in this long is dropped. */
export const SPRAY_LOG_MAX_AGE_MS = 14 * 86_400_000;

export type PendingLog = { userId: string; problemId: string; body: SprayLogCreate; at: number };

interface SprayLogDB extends DBSchema {
  logs: { key: string; value: PendingLog };
}

export type SprayLogQueue = {
  /** Saves one log. Its `body.clientId` is its key, so putting it again changes nothing. */
  put(p: PendingLog): Promise<void>;
  /**
   * Posts every pending log of `userId`, oldest first. A 2xx, 400, 404, 409 and any 403 but `suspended` or `profile_incomplete` clear it.
   * A network error, a 5xx, a 429, a 401 and those two 403s keep it for the next flush. A log older than 14 days is dropped.
   * A call made during a run triggers one more run after it (calls coalesce).
   */
  flush(userId: string): Promise<void>;
  /** The logs `userId` saved here for `problemId` that the server has not accepted yet. */
  pending(userId: string, problemId: string): Promise<PendingLog[]>;
  /** Takes one waiting log back (undo of a log that was never sent). */
  remove(clientId: string): Promise<void>;
  /** Deletes every pending log not saved by `userId`. */
  discardOthers(userId: string): Promise<void>;
  /** Hears every change to the queue: `flushed` is true once a flush run has finished (rows may have reached the server). Returns the way to stop listening. */
  subscribe(listener: (flushed: boolean) => void): () => void;
};

type Options = {
  post?: (problemId: string, body: SprayLogCreate) => Promise<Response>;
  now?: () => number;
  /** Who is signed in right now (null when nobody). Asked before every post: a row is only ever sent as the player who tapped it. */
  getUser?: () => Promise<string | null>;
};

const postLog = (problemId: string, body: SprayLogCreate): Promise<Response> =>
  fetch(`/api/spray/problems/${encodeURIComponent(problemId)}/logs`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

export function createSprayLogQueue(name = 'vekt-spray-logs', { post = postLog, now = Date.now, getUser }: Options = {}): SprayLogQueue {
  let db: Promise<IDBPDatabase<SprayLogDB>> | null = null;
  const open = () =>
    (db ??= openDB<SprayLogDB>(name, 1, {
      upgrade(d) {
        d.createObjectStore(STORE, { keyPath: 'body.clientId' });
      },
    }));

  const all = async () => (await (await open()).getAll(STORE)).sort((a, b) => a.at - b.at);
  let cleared = false; // a row left the queue during this run (sent, or refused for good)
  const drop = async (clientId: string) => (await open()).delete(STORE, clientId);
  const errorOf = async (res: Response) => ((await res.json().catch(() => null)) as { error?: string } | null)?.error;

  /** Whether the server's answer means this log will never be accepted (or already was). */
  async function isFinal(res: Response): Promise<boolean> {
    if (res.ok || res.status === 400 || res.status === 404 || res.status === 409) return true;
    if (res.status !== 403) return false; // 5xx, 429, 401 and anything else: try again later
    const code = await errorOf(res);
    return code !== 'suspended' && code !== 'profile_incomplete';
  }

  /** false: the session changed under this run, so the rest must wait. */
  async function sendOne(row: PendingLog): Promise<boolean> {
    if (now() - row.at > SPRAY_LOG_MAX_AGE_MS) {
      await drop(row.body.clientId);
      return true;
    }
    try {
      if (getUser && (await getUser().catch(() => null)) !== row.userId) return false;
      if (await isFinal(await post(row.problemId, row.body))) {
        await drop(row.body.clientId);
        cleared = true;
      }
    } catch {
      // offline: keep it
    }
    return true;
  }

  async function run(userId: string) {
    for (const row of await all()) if (row.userId === userId && !(await sendOne(row))) return;
  }

  const listeners = new Set<(flushed: boolean) => void>();
  const tell = (flushed: boolean) => listeners.forEach((l) => l(flushed));

  let inFlight: Promise<void> | null = null;
  let rerun: Promise<void> | null = null;
  let rerunFor = '';
  const start = (userId: string) =>
    (inFlight = run(userId)
      .catch(() => undefined) // no IndexedDB: nothing is ever queued
      .finally(() => {
        inFlight = null;
        if (cleared) tell(true);
        cleared = false;
      }));
  return {
    async put(p) {
      await (await open()).put(STORE, p);
      tell(false);
    },
    async pending(userId, problemId) {
      try {
        return (await all()).filter((r) => r.userId === userId && r.problemId === problemId);
      } catch {
        return []; // no IndexedDB: nothing is ever queued
      }
    },
    async remove(clientId) {
      await drop(clientId);
      tell(false);
    },
    async discardOthers(userId) {
      const d = await open();
      for (const row of await d.getAll(STORE)) if (row.userId !== userId) await d.delete(STORE, row.body.clientId);
      tell(false);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    flush(userId) {
      if (!inFlight) return start(userId);
      rerunFor = userId;
      return (rerun ??= inFlight.then(() => {
        rerun = null;
        return start(rerunFor);
      }));
    },
  };
}

/** The app's spray log queue. */
export const sprayLogQueue: SprayLogQueue = createSprayLogQueue('vekt-spray-logs', {
  getUser: async () => {
    const res = await fetch('/api/me', { credentials: 'same-origin' });
    return res.ok ? (((await res.json()) as { id?: unknown }).id as string | undefined) ?? null : null;
  },
});
