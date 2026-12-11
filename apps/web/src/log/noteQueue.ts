// The offline NOTE queue: the optional private note a climber adds after logging, one pending row per send (latest
// wins), PUT to the server once the send it belongs to has been accepted. Modelled on tagQueue: each row belongs to the
// player who wrote it, and another player's rows stay held on the device.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { logQueue } from './queue';

const STORE = 'notes';

/** A note nobody could deliver in this long is dropped. */
export const NOTE_MAX_AGE_MS = 14 * 86_400_000;

type Pending = { userId: string; clientId: string; note: string; at: number };

interface NoteDB extends DBSchema {
  notes: { key: [string, string]; value: Pending };
}

export type NoteQueue = {
  /** Saves `userId`'s note for the send `clientId`, replacing any pending one of theirs. */
  put(userId: string, clientId: string, note: string): Promise<void>;
  /**
   * PUTs every pending note of `userId`. A 2xx, a 400, a 403 and a 404 that is not `no_send` clear it (retrying cannot
   * succeed). A network error, a 5xx, or a 404 `no_send` (the send isn't on the server yet) keeps it for the next flush,
   * unless the send is no longer queued on this device (it will never arrive), or the note is older than 14 days: those are dropped.
   * A call made during a run triggers one more run after it (calls coalesce).
   */
  flush(userId: string): Promise<void>;
  /** The notes `userId` saved on this device and the server has not accepted yet, by send. */
  pending(userId: string): Promise<Record<string, string>>;
  /** Deletes every pending note not saved by `userId`. */
  discardOthers(userId: string): Promise<void>;
};

/** Whether the server's answer means this note will never be accepted. */
async function isFinal(res: Response, sendIsQueued: () => Promise<boolean>): Promise<boolean> {
  if (res.ok || res.status === 400 || res.status === 403) return true;
  if (res.status !== 404) return false;
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  if (body?.error !== 'no_send') return true;
  return !(await sendIsQueued()); // the send is neither on the server nor waiting here: the note has nowhere to go
}

type Options = {
  /** Whether the send is still waiting in this device's log queue. Unknown reads as waiting. */
  isQueued?: (clientId: string) => Promise<boolean>;
  now?: () => number;
};

export function createNoteQueue(name = 'vekt-notes', { isQueued = async () => true, now = Date.now }: Options = {}): NoteQueue {
  let db: Promise<IDBPDatabase<NoteDB>> | null = null;
  const open = () =>
    (db ??= openDB<NoteDB>(name, 1, {
      upgrade(d) {
        d.createObjectStore(STORE, { keyPath: ['userId', 'clientId'] });
      },
    }));

  const rowsOf = async (userId: string) => (await (await open()).getAll(STORE)).filter((row) => row.userId === userId);

  async function drop(userId: string, clientId: string, note: string) {
    // Only clear the row we looked at: a newer put for this send stays for the next flush.
    const tx = (await open()).transaction(STORE, 'readwrite');
    const current = await tx.store.get([userId, clientId]);
    if (current && current.note === note) await tx.store.delete([userId, clientId]);
    await tx.done;
  }

  async function sendOne({ userId, clientId, note, at }: Pending) {
    if (now() - at > NOTE_MAX_AGE_MS) return drop(userId, clientId, note);
    let res: Response;
    try {
      res = await fetch(`/api/me/sends/${encodeURIComponent(clientId)}/note`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ note }),
      });
    } catch {
      return; // offline: keep it
    }
    if (!(await isFinal(res, () => isQueued(clientId)))) return;
    await drop(userId, clientId, note);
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
    async put(userId, clientId, note) {
      await (await open()).put(STORE, { userId, clientId, note, at: now() });
    },
    async pending(userId) {
      try {
        return Object.fromEntries((await rowsOf(userId)).map((row) => [row.clientId, row.note]));
      } catch {
        return {}; // no IndexedDB: nothing is ever queued
      }
    },
    async discardOthers(userId) {
      const tx = (await open()).transaction(STORE, 'readwrite');
      for (const row of await tx.store.getAll()) if (row.userId !== userId) await tx.store.delete([row.userId, row.clientId]);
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

/** The app's note queue. */
export const noteQueue = createNoteQueue('vekt-notes', {
  isQueued: async (clientId) => (await logQueue.pending()).some((s) => s.clientId === clientId),
});
