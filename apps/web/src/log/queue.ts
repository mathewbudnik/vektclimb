// The offline LOG queue (spec §7.2). Sends go to IndexedDB first, then a sync loop posts them;
// the server dedupes on clientId, so posting the same queue twice never double-counts.
import { DEFAULT_GYM, type GeoFix, type GymSlug, type LogRequest, LogResponse, LogSend } from '@vekt/shared';
import { LOG_MAX_SENDS } from '@vekt/shared/limits';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

/** A queued send: the wire send plus who logged it and whether its position is still coming. */
export type QueuedSend = LogSend & {
  /** The gym the climber logged at. Records saved before gyms existed have none and read as the pilot gym. */
  gym: GymSlug;
  /** The player who pressed LOG. Only their session posts it. */
  userId: string;
  /** Saved before the position answer; the geo is patched in when it arrives. */
  geoPending: boolean;
  queuedAt: number;
};

/** How long a flush waits for a pending position before posting the send without one. */
export const GEO_WAIT_MS = 5000;

const STORE = 'sends';

interface QueueDB extends DBSchema {
  // Auto-increment key keeps the queue in the order sends were logged.
  sends: { key: number; value: QueuedSend; indexes: { clientId: string } };
}

/** Retry delay after `attempt` failures in a row: 1 s, 2 s, 4 s … capped at 60 s. */
export function backoffMs(attempt: number): number {
  return Math.min(60_000, 1000 * 2 ** attempt);
}

/** A non-2xx answer from POST /api/log. */
export class LogPostError extends Error {
  constructor(readonly status: number) {
    super(`/api/log → ${status}`);
  }
}

export type Post = (req: LogRequest) => Promise<LogResponse>;

/**
 * A flush's answer: the server's, merged over any split requests, plus the sends it refused as
 * malformed (`dropped`). `tier` is null only when every send was dropped.
 */
export type FlushResult = Omit<LogResponse, 'tier'> & { tier: LogResponse['tier'] | null; dropped: string[] };

const wire = ({ clientId, climbId, isFlash, isRepeat, tappedAt, geo, tries, day }: QueuedSend | LogSend): LogSend => ({
  clientId,
  climbId,
  isFlash,
  isRepeat,
  tappedAt,
  geo,
  // Only when counted, so records queued before tries existed post unchanged.
  ...(typeof tries === 'number' ? { tries } : {}),
  // Only for an earlier day, so today's sends post unchanged.
  ...(day ? { day } : {}),
});

/**
 * Posts `sends`. A 400 means something in the batch is malformed: split it in halves until the
 * bad sends stand alone, and drop those. Every other error (network, 401/403, 5xx) rejects.
 */
async function postSplitting(post: Post, gym: GymSlug, sends: QueuedSend[]): Promise<FlushResult> {
  try {
    return { ...(await post({ gym, sends: sends.map(wire) })), dropped: [] };
  } catch (e) {
    if (!(e instanceof LogPostError && e.status === 400)) throw e;
    if (sends.length === 1) return { accepted: [], rejected: [], tier: null, dropped: [sends[0]!.clientId] };
    const mid = Math.ceil(sends.length / 2);
    const a = await postSplitting(post, gym, sends.slice(0, mid));
    const b = await postSplitting(post, gym, sends.slice(mid));
    return merge(a, b);
  }
}

/** Two flush answers as one; the later tier wins. */
const merge = (a: FlushResult, b: FlushResult): FlushResult => ({
  accepted: [...a.accepted, ...b.accepted],
  rejected: [...a.rejected, ...b.rejected],
  bounties: [...(a.bounties ?? []), ...(b.bounties ?? [])],
  takes: [...(a.takes ?? []), ...(b.takes ?? [])],
  // The later answer's walls first: they are the newer state of any wall both touched.
  walls: [...(b.walls ?? []), ...(a.walls ?? [])],
  tier: b.tier ?? a.tier,
  dropped: [...a.dropped, ...b.dropped],
});

/** The climbs `userId` has sends queued for, each with its gym: sent on this phone, though the server may not have them yet. */
export function queuedClimbIds(sends: QueuedSend[], userId: string): ReadonlyMap<string, GymSlug> {
  return new Map(sends.filter((s) => s.userId === userId).map((s) => [s.climbId, s.gym]));
}

/** The climbs, each with its gym, of `userId`'s sends in `before` (the queue ahead of a flush) that the server accepted. */
export function acceptedClimbs(before: QueuedSend[], accepted: readonly { clientId: string }[], userId: string): ReadonlyMap<string, GymSlug> {
  const ids = new Set(accepted.map((a) => a.clientId));
  return queuedClimbIds(before.filter((s) => ids.has(s.clientId)), userId);
}

export type LogQueue = {
  enqueue(send: QueuedSend): Promise<void>;
  pending(): Promise<QueuedSend[]>;
  /** Patches the position into sends saved with `geoPending`. */
  setGeo(clientIds: string[], geo: GeoFix | null): Promise<void>;
  /** Deletes every queued send not logged by `userId`. */
  discardOthers(userId: string): Promise<void>;
  /**
   * Posts the oldest LOG_MAX_SENDS sends of `userId` (others are held), skipping ones still
   * waiting for a position unless they've waited GEO_WAIT_MS. Every answered or dropped send
   * leaves the queue except `rate_limited` ones. Null when nothing is ready; a network or auth
   * error rejects and leaves the queue as it was. Flushes run one at a time.
   */
  flush(post: Post, userId: string): Promise<FlushResult | null>;
};

export function createQueue(name = 'vekt-log'): LogQueue {
  let db: Promise<IDBPDatabase<QueueDB>> | null = null;
  const open = () =>
    (db ??= openDB<QueueDB>(name, 1, {
      upgrade(d) {
        d.createObjectStore(STORE, { autoIncrement: true }).createIndex('clientId', 'clientId', { unique: true });
      },
    }));

  const pending = async () =>
    (await (await open()).getAll(STORE)).map((s): QueuedSend => ({ ...s, gym: s.gym ?? DEFAULT_GYM }));

  async function remove(ids: Iterable<string>) {
    const tx = (await open()).transaction(STORE, 'readwrite');
    const byClient = tx.store.index('clientId');
    for (const id of ids) {
      const key = await byClient.getKey(id);
      if (key !== undefined) await tx.store.delete(key);
    }
    await tx.done;
  }

  async function flushOnce(post: Post, userId: string) {
    const now = Date.now();
    const sends = (await pending())
      .filter((s) => s.userId === userId && !(s.geoPending && now - s.queuedAt < GEO_WAIT_MS))
      .slice(0, LOG_MAX_SENDS);
    if (sends.length === 0) return null;
    // One request per gym, in the order each gym's first send was logged.
    const byGym = new Map<GymSlug, QueuedSend[]>();
    for (const s of sends) byGym.set(s.gym, [...(byGym.get(s.gym) ?? []), s]);
    let res: FlushResult | null = null;
    let failure: unknown;
    let failed = false;
    for (const [gym, batch] of byGym) {
      try {
        const part = await postSplitting(post, gym, batch);
        res = res ? merge(res, part) : part;
      } catch (e) {
        // One gym failing must not lose another gym's answer: remove what was answered, then rethrow.
        if (!failed) failure = e;
        failed = true;
      }
    }
    if (!res) {
      if (failed) throw failure;
      return null;
    }
    await remove([
      ...res.accepted.map((a) => a.clientId),
      ...res.rejected.filter((r) => r.reason !== 'rate_limited').map((r) => r.clientId),
      ...res.dropped,
    ]);
    if (failed) throw failure;
    return res;
  }

  let chain: Promise<unknown> = Promise.resolve();
  return {
    async enqueue(send) {
      await (await open()).add(STORE, send);
    },
    pending,
    async setGeo(clientIds, geo) {
      const tx = (await open()).transaction(STORE, 'readwrite');
      const byClient = tx.store.index('clientId');
      for (const id of clientIds) {
        const key = await byClient.getKey(id);
        const s = key === undefined ? undefined : await tx.store.get(key);
        if (key !== undefined && s) await tx.store.put({ ...s, geo, geoPending: false }, key);
      }
      await tx.done;
    },
    async discardOthers(userId) {
      await remove((await pending()).filter((s) => s.userId !== userId).map((s) => s.clientId));
    },
    flush(post, userId) {
      const run = chain.then(() => flushOnce(post, userId));
      chain = run.catch(() => undefined);
      return run;
    },
  };
}

/**
 * Saves a LOG's sends to the queue at once (position pending), then waits for the position and
 * patches it in. If this browser has no usable IndexedDB, nothing can wait offline: it waits for
 * the position and posts directly instead (`res`, or null when that post failed).
 */
export async function submit(
  queue: LogQueue,
  sends: Omit<LogSend, 'geo'>[],
  userId: string,
  gym: GymSlug,
  fix: () => Promise<GeoFix | null>,
  post: Post,
  /** Called once the sends are safely queued, before the position is asked for. */
  onQueued: () => void = () => {},
): Promise<{ stored: true } | { stored: false; res: LogResponse | null }> {
  const queuedAt = Date.now();
  let stored = true;
  try {
    for (const s of sends) await queue.enqueue({ ...s, geo: null, gym, userId, geoPending: true, queuedAt });
  } catch {
    stored = false;
  }
  if (stored) onQueued();
  const geo = await fix();
  if (!stored) {
    const res = await post({ gym, sends: sends.map((s) => wire({ ...s, geo })) }).catch(() => null);
    return { stored: false, res };
  }
  await queue.setGeo(
    sends.map((s) => s.clientId),
    geo,
  );
  return { stored: true };
}

/** The app's queue. */
export const logQueue = createQueue();
