// The setting day's work, shared by every phone on the crew. A change shows at once and is sent in order behind it; the
// answer replaces what is shown. With no connection it waits and is sent again (each change is safe to send twice, see
// packages/shared/src/setterJobs.ts). Others' changes arrive every 3 seconds.
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { editJob, JobsReadSchema, sectionsIn, swapDocs, swapStands, type DownClimb, type GymPayload, type JobEdit, type JobsRead, type NewJob, type SetClimb, type SetterJob, type Swap } from '@vekt/shared';
import { KEYS, SetterError, call } from '../api';
import { isNoConnection } from '../live/offlineQueue';
import { BehindContext } from '../frame';

export type Change =
  | { do: 'new'; job: string; body: NewJob; climbs: DownClimb[] }
  | { do: 'edit'; job: string; edit: JobEdit }
  | { do: 'off'; job: string }
  /** `was`: the job as it stood, to show it again at once after it was put back. */
  | { do: 'open'; job: string; was?: SetterJob }
  | { do: 'publish'; job: string }
  /** A climb that is up and not one of today's boulders. `look`: how the map shows it until the gym is read again. */
  | { do: 'climb'; id: string; set: SetClimb; look: { grade?: string; hex?: string } }
  /** `live`: the two climbs' ids on the climber map, when they are up there. */
  | { do: 'swap'; swap: Swap; live: { a: string | null; b: string | null } };

/** What the screen shows before the server has answered: the same rules the server runs (editJob). */
export function applyChange(read: JobsRead, c: Change): JobsRead {
  if (c.do === 'climb') return read;
  if (c.do === 'swap') return applySwap(read, c.swap);
  const at = read.jobs.findIndex((j) => j.id === c.job);
  const put = (j: SetterJob): JobsRead => ({ ...read, jobs: at < 0 ? [...read.jobs, j] : read.jobs.map((x, i) => (i === at ? j : x)) });
  const job = read.jobs[at];
  switch (c.do) {
    case 'new': {
      if (job) return read;
      const b = c.body;
      const who = b.kind === 'fill' ? b.spots.map(() => read.me) : Array.from({ length: sectionsIn(b.spots.length) }, () => null);
      return put({ id: b.id, kind: b.kind, down: b.down, setters: b.setters, spots: b.spots, who, state: 'open', version: 0, at: Date.now(), upAt: null, busy: false, climbs: c.climbs, live: {} });
    }
    case 'edit': {
      if (!job) return read;
      const r = editJob(job, c.edit, read.me, read.admin);
      return 'doc' in r ? put({ ...job, ...r.doc }) : read;
    }
    case 'off':
      return { ...read, jobs: read.jobs.filter((j) => j.id !== c.job) };
    case 'open':
      return job ? put({ ...job, state: 'open', live: {} }) : c.was ? put({ ...c.was, state: 'open', live: {} }) : read;
    case 'publish':
      return job ? put({ ...job, state: 'up' }) : read;
  }
}

function applySwap(read: JobsRead, swap: Swap): JobsRead {
  const { a, b } = swap;
  const mine = read.jobs.filter((j) => j.id === a.job || j.id === b.job);
  const spotAt = (id: string) => mine.flatMap((j) => j.spots).find((s) => s.id === id);
  if (swapStands({ a: a.job ? spotAt(a.id) : a, b: b.job ? spotAt(b.id) : b }, swap) !== 'ready') return read;
  const live = Object.assign({}, ...mine.map((j) => j.live)) as Record<string, string>;
  const next = new Map(swapDocs(mine, swap).map((j) => [j.id, { ...j, live: Object.fromEntries(j.spots.flatMap((s) => (live[s.id] ? [[s.id, live[s.id]!]] : []))) }]));
  return { ...read, jobs: read.jobs.map((j) => next.get(j.id) ?? j) };
}

/** The climber map's gym with a change on it, until it is read again. A change already in the read changes nothing. */
export function applyToGym(gym: GymPayload, c: Change): GymPayload {
  if (c.do === 'climb') {
    const { grade, hex } = c.look;
    return { ...gym, climbs: gym.climbs.map((x) => (x.id === c.id ? { ...x, ...(grade ? { grade, gradeNumeric: c.set.grade ?? null } : {}), ...(hex ? { holdColor: hex, holdColor2: hex } : {}) } : x)) };
  }
  if (c.do !== 'swap') return gym;
  const { a, b } = c.swap;
  const setOf = new Map(gym.walls.map((w) => [w.id, w.setId]));
  const move = (x: GymPayload['climbs'][number], from: typeof a, to: typeof a) =>
    x.wallId === from.wallId && x.spatialIndex === from.order ? { ...x, wallId: to.wallId, setId: setOf.get(to.wallId) ?? x.setId, spatialIndex: to.order } : x;
  return { ...gym, climbs: gym.climbs.map((x) => (x.id === c.live.a ? move(x, a, b) : x.id === c.live.b ? move(x, b, a) : x)) };
}

const send = (slug: string, c: Change) =>
  c.do === 'climb' ? call('POST', `/gyms/${slug}/climbs/${encodeURIComponent(c.id)}/set`, c.set) : c.do === 'swap' ? call('POST', `/gyms/${slug}/swap`, c.swap) : c.do === 'new' ? call('POST', `/gyms/${slug}/jobs`, c.body) : c.do === 'edit' ? call('POST', `/jobs/${c.job}/edit`, c.edit) : call('POST', `/jobs/${c.job}/${c.do}`, {});

async function readJobs(qc: QueryClient, slug: string): Promise<JobsRead> {
  const key = KEYS.jobs(slug);
  const prev = qc.getQueryData<JobsRead>(key);
  const res = await call('GET', `/gyms/${slug}/jobs${prev ? `?rev=${encodeURIComponent(prev.rev)}` : ''}`);
  if (res === null) {
    const now = qc.getQueryData<JobsRead>(key);
    if (now) return now;
  }
  return JobsReadSchema.parse(res);
}

const RETRY_MS = 2500;
const GIVE_UP_MS = 5 * 60_000;
/** A change that didn't go: send it again after `wait` ms, stop until the setter signs in again, or drop it. `tries`: the server's answers to it so far;
 *  `failingMs`: how long the server has been failing it. `stuck`: it has failed a few times, so the board says it is waiting. */
export function afterFail(e: unknown, tries: number, failingMs = 0): { wait: number; stuck?: true } | 'signin' | 'drop' {
  if (isNoConnection(e)) return { wait: RETRY_MS };
  if (!(e instanceof SetterError)) return 'drop';
  if (e.status === 401) return 'signin';
  // A busy or stumbling server: a deploy or a database blip loses nothing; the wait doubles up to 30 s. A change it has failed for 5 minutes is
  // dropped (and said so), so one the server can't take doesn't hold up every change behind it.
  if (e.status === 429 || e.status >= 500) {
    if (failingMs >= GIVE_UP_MS) return 'drop';
    const wait = Math.min(RETRY_MS * 2 ** Math.max(0, tries - 1), 30_000);
    return tries >= 3 ? { wait, stuck: true } : { wait };
  }
  return 'drop';
}
/** What has not been sent yet, kept on the phone so a reload with no signal loses nothing. A day-old leftover is dropped. */
const keptKey = (slug: string) => `vekt:setting-day:${slug}`;
const keep = (slug: string, me: string | undefined, list: Change[]) => {
  try {
    if (!list.length) localStorage.removeItem(keptKey(slug));
    else if (me) localStorage.setItem(keptKey(slug), JSON.stringify({ me, at: Date.now(), list }));
  } catch {
    /* storage full or blocked: the changes still wait in memory */
  }
};
const kept = (slug: string, me: string): Change[] => {
  try {
    const k = JSON.parse(localStorage.getItem(keptKey(slug)) ?? 'null') as { me: string; at: number; list: Change[] } | null;
    return k && k.me === me && k.at > Date.now() - 12 * 3_600_000 ? k.list : [];
  } catch {
    return [];
  }
};

/** `poll`: off, the jobs are read once and not every 3 seconds. */
export function useJobs(slug: string, onRefused: (c: Change, code: string, holder: string | undefined) => void, poll = true) {
  const qc = useQueryClient();
  const key = KEYS.jobs(slug);
  const [waiting, setWaiting] = useState<Change[]>([]);
  const [offline, setOffline] = useState(false);
  const [stuck, setStuck] = useState(false);
  const queue = useRef<Change[]>([]);
  const running = useRef(false);
  const me = useRef<string | undefined>(undefined);
  const refused = useRef(onRefused);
  refused.current = onRefused;
  const behind = useContext(BehindContext);
  const query = useQuery({ queryKey: key, queryFn: () => readJobs(qc, slug), retry: false, refetchInterval: waiting.length || behind || !poll ? false : 3000, refetchIntervalInBackground: false });

  const drop = (f: (c: Change) => boolean) => {
    queue.current = queue.current.filter((c) => !f(c));
    keep(slug, me.current, queue.current);
    setWaiting(queue.current);
  };
  const readGym = () => {
    for (const k of [['gym', slug], KEYS.floor(slug), KEYS.gym(slug)]) void qc.invalidateQueries({ queryKey: k });
  };
  const run = async () => {
    if (running.current) return;
    running.current = true;
    let tries = 0;
    let failingSince = 0;
    while (queue.current.length) {
      const c = queue.current[0]!;
      try {
        await qc.cancelQueries({ queryKey: key }); // a read already out would put the old state back
        const answer = JobsReadSchema.safeParse(await send(slug, c));
        if (!answer.success) {
          // The server took it, but its answer can't be read (an app older or newer than the server): it went, so it is not
          // reported as refused, and the jobs are read again.
          console.error(answer.error);
          drop((x) => x === c);
          await qc.refetchQueries({ queryKey: key }).catch(() => {});
          if (c.do === 'climb' || c.do === 'swap') readGym();
          setOffline(false);
          setStuck(false);
          tries = 0;
          continue;
        }
        const fresh = answer.data;
        await qc.cancelQueries({ queryKey: key });
        qc.setQueryData(key, fresh);
        const onMap = c.do === 'climb' || (c.do === 'swap' && !!(c.live.a ?? c.live.b));
        if (onMap) {
          await qc.cancelQueries({ queryKey: ['gym', slug] });
          // The same reading with the change on it, so it keeps the time it was read.
          qc.setQueryData<GymPayload>(['gym', slug], (g) => g && applyToGym(g, c), { updatedAt: qc.getQueryState(['gym', slug])?.dataUpdatedAt });
        }
        drop((x) => x === c);
        if (onMap) readGym();
        setOffline(false);
        setStuck(false);
        tries = 0;
      } catch (e) {
        if (e instanceof SetterError) {
          if (tries === 0) failingSince = Date.now();
          tries += 1;
        } else if (isNoConnection(e)) tries = 0; // a dead spot breaks the run of server errors, so it doesn't count toward giving up
        const next = afterFail(e, tries, tries ? Date.now() - failingSince : 0);
        // The sign-in ran out: the changes stay on the phone (sent again once signed back in), and reading who is signed in sends the shell to sign-in.
        if (next === 'signin') {
          void qc.invalidateQueries({ queryKey: KEYS.me });
          break;
        }
        // No signal, or the server stumbled or asked to slow down: the change stays first in line and goes again.
        if (next !== 'drop') {
          if (isNoConnection(e)) setOffline(true);
          if (next.stuck) setStuck(true);
          await new Promise((r) => setTimeout(r, next.wait));
          continue;
        }
        tries = 0;
        setStuck(false);
        if (!(e instanceof SetterError)) console.error(e);
        // What was built on a refused start goes with it.
        drop((x) => x === c || (c.do === 'new' && (x.do === 'swap' ? x.swap.a.job === c.job || x.swap.b.job === c.job : x.do !== 'climb' && x.job === c.job)));
        await qc.refetchQueries({ queryKey: key }).catch(() => {});
        if (c.do === 'climb' || c.do === 'swap') readGym();
        refused.current(c, e instanceof SetterError ? e.code : '', e instanceof SetterError ? e.holder : undefined);
      }
    }
    running.current = false;
  };
  const change = (...list: Change[]) => {
    queue.current = [...queue.current, ...list];
    keep(slug, me.current, queue.current);
    setWaiting(queue.current);
    void run();
  };
  // Left from before a reload: sent first.
  useEffect(() => {
    if (!query.data || me.current) return;
    me.current = query.data.me;
    const left = kept(slug, query.data.me);
    if (left.length) change(...left);
  }); // runs once, on the first read

  const data = useMemo(() => (query.data ? waiting.reduce(applyChange, query.data) : undefined), [query.data, waiting]);
  // Climbs went down or came up, or one that is up was changed, here or on another phone: the gym map, the climber side's too, is read again.
  const moved = query.data?.jobs.map((j) => `${j.id}${j.state}${Object.keys(j.live).length}${j.state === 'up' ? j.version : ''}`).join();
  const was = useRef(moved);
  useEffect(() => {
    if (was.current !== undefined && was.current !== moved) readGym();
    was.current = moved;
  }, [moved, qc, slug]); // eslint-disable-line react-hooks/exhaustive-deps -- readGym is made of these
  return { data, waiting, failed: query.isError && !query.data, change, saving: waiting.length > 0, offline, stuck };
}
