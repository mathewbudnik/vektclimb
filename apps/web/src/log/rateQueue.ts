// The offline RATE queue: the optional stars and grade vote a climber gives after logging, one pending row per climb
// (latest wins), PUT to the server once the send it belongs to has been accepted. Modelled on noteQueue: each row
// belongs to the player who wrote it, and another player's rows stay held on the device.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { RatingBody } from '@vekt/shared';
import { logQueue } from './queue';

const STORE = 'ratings';

/** A rating nobody could deliver in this long is dropped. */
export const RATE_MAX_AGE_MS = 14 * 86_400_000;

/** `body` holds only the parts the climber touched; a part left out is never sent. */
type Pending = { userId: string; climbId: string; body: RatingBody; at: number };

interface RateDB extends DBSchema {
  ratings: { key: [string, string]; value: Pending };
}

export type RateQueue = {
  /** Saves `userId`'s rating for `climbId`, merged over any pending one of theirs (a later part replaces an earlier one). */
  put(userId: string, climbId: string, rating: RatingBody): Promise<void>;
  /**
   * PUTs every pending rating of `userId`. A 2xx, a 400, a 404 and a 403 that is not `no_send` clear it. A 409
   * `grade_hidden` retries once without the grade vote (nothing left to send: clears). A network error, a 5xx and a 429 keep it for
   * the next flush, as does a 403 `no_send` while the send is still queued here; once the send is gone from the
   * device queue (it will never arrive), or the rating is older than 14 days, it is dropped.
   * A call made during a run triggers one more run after it (calls coalesce).
   */
  flush(userId: string): Promise<void>;
  /** The ratings `userId` saved on this device and the server has not accepted yet, by climb. */
  pending(userId: string): Promise<Record<string, RatingBody>>;
  /** Deletes every pending rating not saved by `userId`. */
  discardOthers(userId: string): Promise<void>;
};

type Options = {
  /** Whether a send of this climb is still waiting in this device's log queue. Unknown reads as waiting. */
  isQueued?: (climbId: string) => Promise<boolean>;
  now?: () => number;
};

/** The parts of a body that are present: a key left out must not overwrite a queued one. */
const definedParts = ({ stars, gradeVote }: RatingBody): RatingBody => ({ ...(stars !== undefined && { stars }), ...(gradeVote !== undefined && { gradeVote }) });

export function createRateQueue(name = 'vekt-ratings', { isQueued = async () => true, now = Date.now }: Options = {}): RateQueue {
  let db: Promise<IDBPDatabase<RateDB>> | null = null;
  const open = () =>
    (db ??= openDB<RateDB>(name, 1, {
      upgrade(d) {
        d.createObjectStore(STORE, { keyPath: ['userId', 'climbId'] });
      },
    }));

  const rowsOf = async (userId: string) => (await (await open()).getAll(STORE)).filter((row) => row.userId === userId);

  async function drop({ userId, climbId, body, at }: Pending) {
    // Only clear the row we looked at: a newer put for this climb stays for the next flush.
    const tx = (await open()).transaction(STORE, 'readwrite');
    const current = await tx.store.get([userId, climbId]);
    if (current && current.at === at && JSON.stringify(current.body) === JSON.stringify(body)) await tx.store.delete([userId, climbId]);
    await tx.done;
  }

  const put = (climbId: string, body: RatingBody) =>
    fetch(`/api/climbs/${encodeURIComponent(climbId)}/rating`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  const errorOf = async (res: Response) => ((await res.json().catch(() => null)) as { error?: string } | null)?.error;

  /** Whether the server's answer means this rating will never be accepted. */
  async function isFinal(res: Response, climbId: string): Promise<boolean> {
    if (res.ok || res.status === 400 || res.status === 404) return true;
    if (res.status !== 403) return false; // 5xx, 429 and anything else: try again later
    if ((await errorOf(res)) !== 'no_send') return true;
    return !(await isQueued(climbId)); // the send is neither on the server nor waiting here: the rating has nowhere to go
  }

  async function sendOne(row: Pending) {
    if (now() - row.at > RATE_MAX_AGE_MS) return drop(row);
    try {
      let res = await put(row.climbId, row.body);
      if (res.status === 409 && (await errorOf(res.clone())) === 'grade_hidden') {
        if (row.body.stars === undefined) return drop(row); // nothing left to send
        res = await put(row.climbId, { stars: row.body.stars });
      }
      if (res.status === 409 || (await isFinal(res, row.climbId))) await drop(row);
    } catch {
      // offline: keep it
    }
  }

  async function run(userId: string) {
    for (const row of await rowsOf(userId)) await sendOne(row);
  }

  let inFlight: Promise<void> | null = null;
  let rerun: Promise<void> | null = null;
  let rerunFor = '';
  const start = (userId: string) =>
    (inFlight = run(userId)
      .catch(() => undefined) // no IndexedDB: nothing is ever queued
      .finally(() => {
        inFlight = null;
      }));
  return {
    async put(userId, climbId, rating) {
      const tx = (await open()).transaction(STORE, 'readwrite');
      const before = await tx.store.get([userId, climbId]);
      await tx.store.put({ userId, climbId, body: { ...before?.body, ...definedParts(rating) }, at: now() });
      await tx.done;
    },
    async pending(userId) {
      try {
        return Object.fromEntries((await rowsOf(userId)).map((row) => [row.climbId, row.body]));
      } catch {
        return {}; // no IndexedDB: nothing is ever queued
      }
    },
    async discardOthers(userId) {
      const tx = (await open()).transaction(STORE, 'readwrite');
      for (const row of await tx.store.getAll()) if (row.userId !== userId) await tx.store.delete([row.userId, row.climbId]);
      await tx.done;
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

/** The app's rate queue. */
export const rateQueue = createRateQueue('vekt-ratings', {
  isQueued: async (climbId) => (await logQueue.pending()).some((s) => s.climbId === climbId),
});
