// The offline TAG queue: a climber's tags for sent climbs, one pending row per climb (latest wins),
// PUT to the server once the send it belongs to has been accepted.
import type { ClimbTag } from '@vekt/shared';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

const STORE = 'tags';

type Pending = { climbId: string; tag: ClimbTag };

interface TagDB extends DBSchema {
  tags: { key: string; value: Pending };
}

export type TagQueue = {
  /** Saves the tag for `climbId`, replacing any pending one. */
  put(climbId: string, tag: ClimbTag): Promise<void>;
  /**
   * PUTs every pending tag. A 2xx or 400 clears it, and so does any 403 but `no_send` (suspended:
   * retrying cannot succeed) and a 404. A network error, 5xx, or 403 `no_send` (the send isn't on
   * the server yet) keeps it for the next flush. A call made during a run triggers one more run after it (calls coalesce).
   */
  flush(): Promise<void>;
  /** The tags saved on this device and not yet accepted by the server, by climb. */
  pending(): Promise<Record<string, ClimbTag>>;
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
    (db ??= openDB<TagDB>(name, 1, {
      upgrade(d) {
        d.createObjectStore(STORE, { keyPath: 'climbId' });
      },
    }));

  async function sendOne({ climbId, tag }: Pending) {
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
    const now = await tx.store.get(climbId);
    if (now && JSON.stringify(now.tag) === JSON.stringify(tag)) await tx.store.delete(climbId);
    await tx.done;
  }

  async function run() {
    for (const row of await (await open()).getAll(STORE)) await sendOne(row);
  }

  let inFlight: Promise<void> | null = null;
  let rerun: Promise<void> | null = null;
  const start = () =>
    (inFlight = run()
      .catch(() => undefined) // no IndexedDB: nothing is ever queued
      .finally(() => {
        inFlight = null;
      }));
  return {
    async put(climbId, tag) {
      await (await open()).put(STORE, { climbId, tag });
    },
    async pending() {
      try {
        return Object.fromEntries((await (await open()).getAll(STORE)).map((row) => [row.climbId, row.tag]));
      } catch {
        return {}; // no IndexedDB: nothing is ever queued
      }
    },
    flush() {
      if (!inFlight) return start();
      // A run is under way and has already read its rows: ask for one more after it, shared by every caller meanwhile.
      return (rerun ??= inFlight.then(() => {
        rerun = null;
        return start();
      }));
    },
  };
}

/** The app's tag queue. */
export const tagQueue = createTagQueue('vekt-tags');
