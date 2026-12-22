// Saves a setter makes alone at the wall, kept on the phone while it has no connection and sent in order when it's back:
// Done in the entry sheet (its spot and styles) and a status change on a wall row. Nothing the server has to decide
// between two people (claims, takes, releases, publish, plan saves) is ever queued.
// A replayed save the server refuses (409 someone changed it, 403 not yours) is never forced: it waits in the list as
// "Couldn't send" until the setter opens it or dismisses it.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import type { SetterClimb } from '@vekt/shared';
import { SetterError, call, useSetterMe } from '../api';

export type QueuedSave = {
  id: string;
  at: number;
  method: 'PUT' | 'POST';
  path: string;
  body: Record<string, unknown>;
  /** "Done", "Status: Complete": what the setter did. */
  what: string;
  /** "green V3 on Comp Wall 13": which climb. */
  climb: string;
  climbId: string;
  slug: string;
  state: 'waiting' | 'failed';
  /** A failed save's answer from the server: 409 someone changed the climb, 403 it isn't theirs. */
  status?: number;
  /** The email of the setter who made it: only their sign-in sends it or shows it. None on a save kept before this was. */
  owner?: string;
};
export type NewSave = Omit<QueuedSave, 'id' | 'at' | 'state' | 'status' | 'owner'>;

export type Store = { all(): Promise<QueuedSave[]>; put(item: QueuedSave): Promise<void>; delete(id: string): Promise<void> };

/** An in-memory store, for tests and for a browser without IndexedDB (the queue then lasts until the tab closes). */
export function memoryStore(): Store {
  const items = new Map<string, QueuedSave>();
  return {
    all: async () => [...items.values()].map((x) => structuredClone(x)),
    put: async (item) => void items.set(item.id, structuredClone(item)),
    delete: async (id) => void items.delete(id),
  };
}

function idbStore(): Store {
  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('vekt-setter', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('queue', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  const run = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction('queue', mode).objectStore('queue'));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).finally(() => db.close());
  };
  return {
    all: () => run('readonly', (s) => s.getAll() as IDBRequest<QueuedSave[]>),
    put: async (item) => void (await run('readwrite', (s) => s.put(item))),
    delete: async (id) => void (await run('readwrite', (s) => s.delete(id))),
  };
}

let store: Store = typeof indexedDB === 'undefined' ? memoryStore() : idbStore();
let items: QueuedSave[] = [];
/** Who is signed in on this phone. */
let owner: string | null = null;
/** A save with no owner, kept before saves had one, goes with whoever is signed in, as it did then. */
const mine = (x: QueuedSave) => x.owner === undefined || x.owner === owner;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const reload = async () => {
  items = (await store.all()).filter(mine).sort((a, b) => a.at - b.at);
  emit();
};

/** Who is signed in (null: nobody): only their saves are shown and sent. */
export function setOwner(email: string | null): Promise<void> {
  owner = email;
  return reload();
}

/** Tests swap the store. */
export function setStore(next: Store): Promise<void> {
  store = next;
  return reload();
}

/** True for a request that never reached the server, as against one the server refused. */
export const isNoConnection = (e: unknown): boolean => !(e instanceof SetterError) && (e instanceof TypeError || (typeof navigator !== 'undefined' && navigator.onLine === false));

/** Sends a save now, or keeps it on the phone when there's no connection. A refusal from the server is thrown as usual. */
export async function sendOrQueue<T>(save: NewSave): Promise<{ queued: true } | { queued: false; result: T }> {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    try {
      return { queued: false, result: await call<T>(save.method, save.path, save.body) };
    } catch (e) {
      if (!isNoConnection(e)) throw e;
    }
  }
  await store.put({ ...save, ...(owner ? { owner } : {}), id: crypto.randomUUID(), at: Date.now(), state: 'waiting' });
  await reload();
  return { queued: true };
}

/** A climb edit's fields other than its version: what the save would make the climb. */
const fieldsOf = (body: Record<string, unknown>) => Object.fromEntries(Object.entries(body).filter(([k]) => k !== 'version'));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** An answer about the moment, not the save: a server error, too many requests, an expired sign-in. The save keeps waiting. */
const isPassing = (e: unknown): boolean => e instanceof SetterError && (e.status >= 500 || e.status === 429 || e.status === 401);

let running: Promise<number> | null = null;

/** Sends what is waiting, oldest first; stops at the first save that still can't reach the server. Returns how many went. */
export function replay(): Promise<number> {
  running ??= (async () => {
    let sent = 0;
    try {
      // the version each climb is at after an earlier save in this replay, so two saves on one climb don't refuse each other
      const versions = new Map<string, number>();
      // climbs with a save that has to wait: their later saves wait behind it
      const held = new Set<string>();
      const list = (await store.all()).filter((x) => x.state === 'waiting' && mine(x)).sort((a, b) => a.at - b.at);
      // Kept on the phone too, so a replay that stops before a later save on the climb still sends it with this version.
      const carry = async (at: number, climbId: string, version: number) => {
        versions.set(climbId, version);
        for (const x of list.slice(at + 1)) if (x.climbId === climbId && 'version' in x.body) await store.put({ ...x, body: { ...x.body, version } });
      };
      for (const [at, item] of list.entries()) {
        if (held.has(item.climbId)) continue;
        const body = versions.has(item.climbId) && 'version' in item.body ? { ...item.body, version: versions.get(item.climbId) } : item.body;
        try {
          const res = await call<{ version?: number; skipped?: { id: string; reason: string }[] }>(item.method, item.path, body);
          // A tag tap the server passed over (someone changed the climb, it isn't theirs, it's gone) didn't go.
          const skip = res?.skipped?.find((x) => x.id === item.climbId);
          if (skip) {
            await store.put({ ...item, state: 'failed', status: skip.reason === 'stale' ? 409 : skip.reason === 'not_yours' ? 403 : 404 });
            continue;
          }
          if (typeof res?.version === 'number') await carry(at, item.climbId, res.version);
          await store.delete(item.id);
          sent += 1;
        } catch (e) {
          if (isNoConnection(e)) break;
          if (isPassing(e)) {
            held.add(item.climbId);
            await store.put({ ...item, body }); // with the version an earlier save left
            continue;
          }
          // A save that landed but whose answer was lost comes back as 409: if the climb already reads as this save, it went.
          if (e instanceof SetterError && e.status === 409 && item.method === 'PUT') {
            const now = await call<Record<string, unknown>>('GET', `/climbs/${item.climbId}`).catch(() => null);
            if (now && Object.entries(fieldsOf(item.body)).every(([k, v]) => same(now[k], v))) {
              if (typeof now.version === 'number') await carry(at, item.climbId, now.version);
              await store.delete(item.id);
              sent += 1;
              continue;
            }
          }
          await store.put({ ...item, state: 'failed', status: e instanceof SetterError ? e.status : undefined });
        }
      }
    } finally {
      await reload();
      running = null;
    }
    return sent;
  })();
  return running;
}

export const dismiss = async (id: string) => {
  await store.delete(id);
  await reload();
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => items;

/** The climbs with what this phone has saved but not sent yet, so a row shows what the setter just did. The version stays the one that was read. */
export const withWaiting = (climbs: SetterClimb[], queue: QueuedSave[]): SetterClimb[] => {
  const waiting = queue.filter((x) => x.state === 'waiting' && x.method === 'PUT').sort((a, b) => a.at - b.at);
  return climbs.map((c) => waiting.filter((x) => x.climbId === c.id).reduce((shown, x) => ({ ...shown, ...fieldsOf(x.body) }), c));
};

export const useWithWaiting = (climbs: SetterClimb[]) => withWaiting(climbs, useSyncExternalStore(subscribe, snapshot, snapshot));

/** Replays, and reloads every setter read when anything went. */
const sendAndRefresh = async (qc: ReturnType<typeof useQueryClient>) => {
  if ((await replay()) > 0) await qc.invalidateQueries({ queryKey: ['setter'] });
};

/** The queue as the shell shows it; sends what waits when the connection comes back (and every 15 s while something waits). */
export function useOfflineQueue() {
  const qc = useQueryClient();
  const email = useSetterMe().data?.email ?? null;
  const list = useSyncExternalStore(subscribe, snapshot, snapshot);
  const waiting = list.filter((x) => x.state === 'waiting');
  const failed = list.filter((x) => x.state === 'failed');
  useEffect(() => {
    const go = () => void sendAndRefresh(qc);
    void setOwner(email).then(go);
    window.addEventListener('online', go);
    return () => window.removeEventListener('online', go);
  }, [qc, email]);
  useEffect(() => {
    if (!waiting.length) return;
    const t = setInterval(() => navigator.onLine && void sendAndRefresh(qc), 15_000);
    return () => clearInterval(t);
  }, [waiting.length, qc]);
  return { waiting, failed, dismiss };
}
