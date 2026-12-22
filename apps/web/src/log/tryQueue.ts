// The offline TRY queue: every + Try and Undo tap goes to IndexedDB first, then a flush POSTs them oldest first.
// Each row belongs to the player who tapped it: only their session sends it, and another player's rows stay held on
// the device (as the log queue does). A try carries its tap time, so a late replay still lands on the right day.
// Each tap carries its own client id, kept across retries, so the server counts a replay whose answer was lost once.
// Rows queued before ids existed have none and post as before.
import type { GymSlug, MyClimbs } from '@vekt/shared';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

const STORE = 'tries';

export type QueuedTry = { userId: string; gym: GymSlug; climbId: string; delta: 1 | -1; at: number; clientId?: string };

interface TryDB extends DBSchema {
  // Auto-increment key keeps the queue in the order the taps were made.
  tries: { key: number; value: QueuedTry };
}

/**
 * A flush's outcome: rows the server answered (or refused for good), rows still waiting, whether the session is the
 * reason, and the climb ids of rows the server answered 409 to (the climb was already sent, so the try did not count).
 */
export type TryFlush = { answered: number; left: number; blocked: boolean; sent: string[] };

export type TryQueue = {
  /** Saves a tap. Rejects when this browser has no usable IndexedDB. */
  add(row: QueuedTry): Promise<void>;
  /** Net tries waiting on this device for `userId` at `gym`, by climb. */
  pending(userId: string, gym: GymSlug): Promise<Record<string, number>>;
  /**
   * POSTs `userId`'s rows oldest first (another player's are held). A 2xx, 400, 404 or 409 (already sent) clears a
   * row; a network error, 401/403 or anything else stops the flush and keeps the rest for next time, in order.
   * Flushes run one at a time and never reject.
   */
  flush(userId: string): Promise<TryFlush>;
  /** Deletes every row not tapped by `userId`. */
  discardOthers(userId: string): Promise<void>;
};

const FINAL = new Set([400, 404, 409]);

export function createTryQueue(name = 'vekt-tries'): TryQueue {
  let db: Promise<IDBPDatabase<TryDB>> | null = null;
  const open = () =>
    (db ??= openDB<TryDB>(name, 1, {
      upgrade(d) {
        d.createObjectStore(STORE, { autoIncrement: true });
      },
    }).catch((e) => {
      db = null;
      throw e;
    }));

  async function flushOnce(userId: string): Promise<TryFlush> {
    const d = await open();
    const tx = d.transaction(STORE);
    const [keys, rows] = await Promise.all([tx.store.getAllKeys(), tx.store.getAll()]);
    const mine = keys.map((key, i) => ({ key, row: rows[i]! })).filter(({ row }) => row.userId === userId);
    let answered = 0;
    const sent: string[] = [];
    for (const [i, { key, row }] of mine.entries()) {
      let res: Response;
      try {
        res = await fetch(`/api/climbs/${encodeURIComponent(row.climbId)}/tries`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ delta: row.delta, at: row.at, ...(row.clientId ? { clientId: row.clientId } : {}) }),
          signal: AbortSignal.timeout(15_000), // a stalled connection counts as offline, not a hang
        });
      } catch {
        return { answered, left: mine.length - i, blocked: false, sent };
      }
      if (!res.ok && !FINAL.has(res.status)) return { answered, left: mine.length - i, blocked: res.status === 401 || res.status === 403, sent };
      await d.delete(STORE, key);
      answered++;
      if (res.status === 409) sent.push(row.climbId);
    }
    return { answered, left: 0, blocked: false, sent };
  }

  let chain: Promise<unknown> = Promise.resolve();
  return {
    async add(row) {
      await (await open()).add(STORE, row);
    },
    async pending(userId, gym) {
      try {
        const net: Record<string, number> = {};
        for (const r of await (await open()).getAll(STORE)) {
          if (r.userId === userId && r.gym === gym) net[r.climbId] = (net[r.climbId] ?? 0) + r.delta;
        }
        return net;
      } catch {
        return {}; // no IndexedDB: nothing is ever queued
      }
    },
    flush(userId) {
      const run = chain.then(() => flushOnce(userId)).catch((): TryFlush => ({ answered: 0, left: 0, blocked: false, sent: [] }));
      chain = run;
      return run;
    },
    async discardOthers(userId) {
      const tx = (await open()).transaction(STORE, 'readwrite');
      let cursor = await tx.store.openCursor();
      while (cursor) {
        if (cursor.value.userId !== userId) await cursor.delete();
        cursor = await cursor.continue();
      }
      await tx.done;
    },
  };
}

/** The server's per-climb state with the tries still waiting on this device added in, never below zero. */
export function withPending(server: MyClimbs, pending: Record<string, number>): MyClimbs {
  const ids = Object.keys(pending);
  if (ids.length === 0) return server;
  const climbs = { ...server.climbs };
  for (const id of ids) {
    const cur = climbs[id] ?? { tries: 0, project: false };
    climbs[id] = { ...cur, tries: Math.max(0, cur.tries + pending[id]!) };
  }
  return { ...server, climbs };
}

/** The app's try queue. */
export const tryQueue = createTryQueue();
