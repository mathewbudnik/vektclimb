// The offline TAG queue: a climber's tags for sent climbs, one pending row per climb (latest wins),
// PUT to the server once the send it belongs to has been accepted. Each row belongs to the player who tagged
// it: only their session sends it, and another player's rows stay held on the device (as the log queue does).
import type { ClimbTag } from '@vekt/shared';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

const STORE = 'tags';

type Pending = { userId: string; climbId: string; tag: ClimbTag };

interface TagDB extends DBSchema {
  tags: { key: [string, string]; value: Pending };
}

export type TagQueue = {
  /** Saves `userId`'s tag for `climbId`, replacing any pending one of theirs. */
  put(userId: string, climbId: string, tag: ClimbTag): Promise<void>;
  /**
   * PUTs every pending tag of `userId` (another player's are held). A 2xx or 400 clears it, and so does any 403 but `no_send` (suspended:
   * retrying cannot succeed) and a 404. A network error, 5xx, or 403 `no_send` (the send isn't on
   * the server yet) keeps it for the next flush. A call made during a run triggers one more run after it (calls coalesce).
   */
  flush(userId: string): Promise<void>;
  /** The tags `userId` saved on this device and the server has not accepted yet, by climb. */
  pending(userId: string): Promise<Record<string, ClimbTag>>;
  /** Deletes every pending tag not saved by `userId`. */
  discardOthers(userId: string): Promise<void>;
};

/** Whether the server's answer means this tag will never be accepted. */
async function isFinal(res: Response): Promise<boolean> {
  if (res.ok || res.status === 400 || res.status === 404) return true;
  if (res.status !== 403) return false;
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error !== 'no_send';
}

export function createTagQueue(name = 'vekt-tags'): TagQueue {
  let db: Promise<IDBPDatabase<TagDB>> | null = null;
  const open = () =>
    (db ??= openDB<TagDB>(name, 2, {
      upgrade(d) {
        // Version 1 rows carried no player: they are dropped.
        if (d.objectStoreNames.contains(STORE)) d.deleteObjectStore(STORE);
        d.createObjectStore(STORE, { keyPath: ['userId', 'climbId'] });
      },
    }));

  const rowsOf = async (userId: string) => (await (await open()).getAll(STORE)).filter((row) => row.userId === userId);

  async function sendOne({ userId, climbId, tag }: Pending) {
    let res: Response;
    try {
      res = await fetch(`/api/climbs/${encodeURIComponent(climbId)}/tag`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(tag),
      });
    } catch {
      return; // offline: keep it
    }
    if (!(await isFinal(res))) return;
    // Only clear the row we sent: a newer put for this climb stays for the next flush.
    const tx = (await open()).transaction(STORE, 'readwrite');
    const now = await tx.store.get([userId, climbId]);
    if (now && JSON.stringify(now.tag) === JSON.stringify(tag)) await tx.store.delete([userId, climbId]);
    await tx.done;
  }

  async function run(userId: string) {
    for (const row of await rowsOf(userId)) await sendOne(row);
  }

  let inFlight: Promise<void> | null = null;
  let rerun: Promise<void> | null = null;
  /** The player the next rerun sends for: the latest asked. */
  let rerunFor = '';
  const start = (userId: string) =>
    (inFlight = run(userId)
      .catch(() => undefined) // no IndexedDB: nothing is ever queued
      .finally(() => {
        inFlight = null;
      }));
  return {
    async put(userId, climbId, tag) {
      await (await open()).put(STORE, { userId, climbId, tag });
    },
    async pending(userId) {
      try {
        return Object.fromEntries((await rowsOf(userId)).map((row) => [row.climbId, row.tag]));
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
      // A run is under way and has already read its rows: ask for one more after it, shared by every caller meanwhile.
      rerunFor = userId;
      return (rerun ??= inFlight.then(() => {
        rerun = null;
        return start(rerunFor);
      }));
    },
  };
}

/** The app's tag queue. */
export const tagQueue = createTagQueue('vekt-tags');
