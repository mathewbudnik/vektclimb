// The offline LOG queue (spec §7.2). Sends go to IndexedDB first, then a sync loop posts them;
// the server dedupes on clientId, so posting the same queue twice never double-counts.
import type { LogRequest, LogResponse, LogSend } from '@vekt/shared';
import { LOG_MAX_SENDS } from '@vekt/shared/limits';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type QueuedSend = LogSend;

const GYM = 'sst'; // pilot: one gym
const STORE = 'sends';

interface QueueDB extends DBSchema {
  // Auto-increment key keeps the queue in the order sends were logged.
  sends: { key: number; value: QueuedSend; indexes: { clientId: string } };
}

/** Retry delay after `attempt` failures in a row: 1 s, 2 s, 4 s … capped at 60 s. */
export function backoffMs(attempt: number): number {
  return Math.min(60_000, 1000 * 2 ** attempt);
}

export type LogQueue = {
  enqueue(send: QueuedSend): Promise<void>;
  pending(): Promise<QueuedSend[]>;
  /**
   * Posts the oldest LOG_MAX_SENDS queued sends. Every answered send leaves the queue except
   * `rate_limited` ones, which wait for a later flush. Null when nothing is queued; a network
   * error rejects and leaves the queue as it was. Flushes run one at a time.
   */
  flush(post: (req: LogRequest) => Promise<LogResponse>): Promise<LogResponse | null>;
};

export function createQueue(name = 'vekt-log'): LogQueue {
  let db: Promise<IDBPDatabase<QueueDB>> | null = null;
  const open = () =>
    (db ??= openDB<QueueDB>(name, 1, {
      upgrade(d) {
        d.createObjectStore(STORE, { autoIncrement: true }).createIndex('clientId', 'clientId', { unique: true });
      },
    }));

  const pending = async () => (await open()).getAll(STORE);

  async function flushOnce(post: (req: LogRequest) => Promise<LogResponse>) {
    const sends = (await pending()).slice(0, LOG_MAX_SENDS);
    if (sends.length === 0) return null;
    const res = await post({ gym: GYM, sends });
    const done = new Set([
      ...res.accepted.map((a) => a.clientId),
      ...res.rejected.filter((r) => r.reason !== 'rate_limited').map((r) => r.clientId),
    ]);
    const tx = (await open()).transaction(STORE, 'readwrite');
    const byClient = tx.store.index('clientId');
    for (const id of done) {
      const key = await byClient.getKey(id);
      if (key !== undefined) await tx.store.delete(key);
    }
    await tx.done;
    return res;
  }

  let chain: Promise<unknown> = Promise.resolve();
  return {
    async enqueue(send) {
      await (await open()).add(STORE, send);
    },
    pending,
    flush(post) {
      const run = chain.then(() => flushOnce(post));
      chain = run.catch(() => undefined);
      return run;
    },
  };
}

/** The app's queue. */
export const logQueue = createQueue();
