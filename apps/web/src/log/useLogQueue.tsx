// The sync loop around the offline queue: flush on app load, on `online`, and after each LOG;
// retry with exponential backoff (capped at 60 s) on network errors and rate limits. Only the
// signed-in player's sends are posted; another player's stay held on the device.
import type { GeoFix, GymSlug, LogAccepted, LogRequest, LogTake, LogResponse, LogSend } from '@vekt/shared';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GlassButton } from '../design/GlassButton';
import { PROFILE_KEY } from '../profile/useProfile';
import { PROGRESS_KEY } from '../profile/progress/useProgress';
import { LEAGUE_KEY } from '../stack/useLeague';
import { useGym } from '../gym/GymContext';
import { POPULARITY_KEY } from '../map/usePopularity';
import { ME_KEY, useMe } from '../session';
import { SENT_KEY } from '../sent/useSent';
import { MY_CLIMBS_KEY } from '../projects/useClimbState';
import { PROJECTS_KEY } from '../projects/useProjects';
import { CREW_MONTH_KEY } from '../crew/useCrewMonth';
import { WEEKS_KEY } from '../sessions/useWeeks';
import { CALENDAR_KEY, STREAK_KEY } from '../streak/useStreak';
import { LogPostError, acceptedClimbs, backoffMs, logQueue, queuedClimbIds, submit, type FlushResult, type LogQueue } from './queue';
import { noteQueue } from './noteQueue';
import { rateQueue } from './rateQueue';
import { sprayLogQueue } from '../spray/logQueue';
import { tagQueue } from './tagQueue';
import { tryQueue, type TryFlush } from './tryQueue';

const schemas = () => import('@vekt/shared');

/**
 * POST /api/log. Throws on network errors, a connection that stalls past 15 s, and non-2xx answers (LogPostError),
 * so the sends stay queued and a stalled POST doesn't hold every later LOG behind it. A JSON answer this build can't
 * fully read (a newer server's kind or reason) is read loosely (looseLogResponse); anything else that isn't the API's
 * answer (a Wi-Fi login page, the app's own HTML) throws, and the sends stay queued.
 */
export async function postLog(req: LogRequest): Promise<LogResponse> {
  const res = await fetch('/api/log', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new LogPostError(res.status);
  const [body, api] = await Promise.all([res.json(), schemas()]);
  const strict = api.LogResponseSchema.safeParse(body);
  if (strict.success) return strict.data;
  const loose = res.headers.get('content-type')?.includes('application/json') ? looseLogResponse(body, api.LOG_REJECT_REASONS) : null;
  if (!loose) throw strict.error;
  return loose;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/**
 * A LOG answer read for its ids alone, for one that names a value this build doesn't know. An accepted send leaves
 * the queue, with no XP to show; a refusal for a reason this build doesn't know is left out, so that send stays queued
 * (as rate_limited does). Null when it isn't a LOG answer at all.
 */
export function looseLogResponse(body: unknown, knownReasons: readonly string[]): LogResponse | null {
  if (!isRecord(body) || !Array.isArray(body.accepted) || !Array.isArray(body.rejected)) return null;
  if (!body.accepted.every((a) => isRecord(a) && typeof a.clientId === 'string')) return null;
  if (!body.rejected.every((r) => isRecord(r) && typeof r.clientId === 'string' && typeof r.reason === 'string')) return null;
  const accepted = (body.accepted as Record<string, unknown>[]).map(({ xp: _xp, ...a }) => a);
  const rejected = (body.rejected as { clientId: string; reason: string }[]).filter((r) => knownReasons.includes(r.reason));
  return { accepted, rejected, tier: body.tier } as LogResponse;
}

/**
 * The phone's position for the location check, asked for when a signed-in climber marks their
 * first climb, and again at LOG if none is cached. Denied, no GPS, or no fix within 4 s → null,
 * and the server saves the sends unverified.
 */
export function getFix(): Promise<GeoFix | null> {
  return askPosition().then((fix) => {
    if (fix) last = { at: Date.now(), fix };
    return fix;
  });
}

let last: { at: number; fix: GeoFix } | null = null;

/** The newest position any getFix returned, if it is at most `maxAgeMs` old. Never asks the phone. */
export function cachedFix(maxAgeMs = 30_000): GeoFix | null {
  return last && Date.now() - last.at <= maxAgeMs ? last.fix : null;
}

function askPosition(): Promise<GeoFix | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    // Backstop for browsers that never call back (the 4 s timeout doesn't run during a permission prompt).
    const backstop = setTimeout(() => resolve(null), 15_000);
    const done = (fix: GeoFix | null) => {
      clearTimeout(backstop);
      resolve(fix);
    };
    navigator.geolocation.getCurrentPosition(
      (p) => done({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => done(null),
      { timeout: 4000, maximumAge: 30_000 },
    );
  });
}

/** This LOG's answer from the server; `queued` when it couldn't reach it (yet); `failed` when nothing could keep it. */
export type LogOutcome =
  | { status: 'synced'; accepted: LogAccepted[]; rejected: LogResponse['rejected']; bounties?: LogResponse['bounties']; takes?: LogTake[]; walls?: LogResponse['walls'] }
  | { status: 'queued' }
  | { status: 'failed' };

type Blocked = 'signin' | 'profile' | null;

type Ctx = {
  /** The signed-in player's queued sends (all of them when signed out). */
  waiting: number;
  /** Sends queued on this device by another player, held until they sign back in. */
  others: number;
  /** Climbs the signed-in player has sends queued for (or just synced, until the sent list refetches), each with its gym: sent here, though the server's list may not say so yet. */
  queuedSent: ReadonlyMap<string, GymSlug>;
  /** Sends the server refused as malformed and that were dropped, until dismissed. */
  dropped: number;
  /** Why nothing syncs right now, if it's the session. */
  blocked: Blocked;
  /** `fix`: a position the caller already has, so the phone isn't asked twice; `false` sends no position at all. */
  log: (sends: Omit<LogSend, 'geo'>[], fix?: GeoFix | null | false) => Promise<LogOutcome>;
  discardOthers: () => Promise<void>;
  dismissDropped: () => void;
  /**
   * Posts the + Try taps waiting on this device; retries with backoff while some are left. Never rejects. Resolves
   * with the flush (`sent`: climbs the server refused a try on because they were already sent), null when signed out.
   */
  syncTries: () => Promise<TryFlush | null>;
  /** Bounty rewards from a flush that no live LOG was waiting on (background sync, reconnect, later open): each once. */
  lateBounties: { seq: number; beats: NonNullable<LogResponse['bounties']> } | null;
};

const LogQueueContext = createContext<Ctx | null>(null);
const NONE: ReadonlyMap<string, GymSlug> = new Map();

/** Deletes what other players left on this device: their sends, tags, notes and tries. */
export async function discardHeldFor(userId: string, queue: LogQueue) {
  await queue.discardOthers(userId);
  await tagQueue.discardOthers(userId).catch(() => undefined); // no IndexedDB: nothing is held
  await noteQueue.discardOthers(userId).catch(() => undefined);
  await rateQueue.discardOthers(userId).catch(() => undefined);
  await sprayLogQueue.discardOthers(userId).catch(() => undefined);
  await tryQueue.discardOthers(userId).catch(() => undefined);
}

export function LogQueueProvider({ children, queue = logQueue }: { children: ReactNode; queue?: LogQueue }) {
  const qc = useQueryClient();
  const me = useMe();
  const { slug: gym } = useGym();
  const userId = me.data?.profileComplete ? me.data.id : null;
  const [counts, setCounts] = useState({ waiting: 0, others: 0 });
  const [queuedSent, setQueuedSent] = useState<ReadonlyMap<string, GymSlug>>(NONE);
  const [dropped, setDropped] = useState(0);
  const [authError, setAuthError] = useState<Blocked>(null);
  const attempt = useRef(0);
  /** Client ids of LOG calls still waiting for their own answer: their bounties go through that call's outcome. */
  const waitingLogs = useRef(new Set<string>());
  const seenBounties = useRef(new Set<string>());
  const [lateBounties, setLateBounties] = useState<Ctx['lateBounties']>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const triesTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const triesAttempt = useRef(0);
  /**
   * Climbs whose sends a flush just took off the queue, one map per flush: they stay in queuedSent until the sent list
   * has refetched, so the map's mark does not read unsent in between.
   */
  const leaving = useRef(new Set<ReadonlyMap<string, GymSlug>>());

  const refresh = useCallback(async () => {
    try {
      const all = await queue.pending();
      const mine = me.data ? all.filter((s) => s.userId === me.data!.id).length : all.length;
      setCounts({ waiting: mine, others: all.length - mine });
      const ids = me.data ? new Map([...[...leaving.current].flatMap((m) => [...m]), ...queuedClimbIds(all, me.data.id)]) : NONE;
      setQueuedSent((prev) => (prev.size === ids.size && [...ids].every(([id, g]) => prev.get(id) === g) ? prev : ids));
    } catch {
      setCounts({ waiting: 0, others: 0 }); // no IndexedDB: nothing is ever queued
      setQueuedSent(NONE);
    }
  }, [queue, me.data]);

  useEffect(() => setAuthError(null), [userId]);
  useEffect(() => {
    if (userId) {
      void tagQueue.flush(userId); // tags left from an earlier visit
      void noteQueue.flush(userId);
      void rateQueue.flush(userId);
      void sprayLogQueue.flush(userId);
    }
  }, [userId]);

  /** Bounties no live LOG will deliver go out as a toast, each once. `skipWaiting`: leave those of a LOG still waiting on its own answer. */
  const publishLate = useCallback((list: LogResponse['bounties'], skipWaiting: boolean) => {
    const fresh = (list ?? []).filter((b) => !(skipWaiting && waitingLogs.current.has(b.clientId)) && !seenBounties.current.has(`${b.bountyId}:${b.clientId}`));
    if (fresh.length === 0) return;
    for (const b of fresh) seenBounties.current.add(`${b.bountyId}:${b.clientId}`);
    setLateBounties((l) => ({ seq: (l?.seq ?? 0) + 1, beats: fresh }));
  }, []);

  /** Flushes queued tries; any left (no signal, 5xx) → back off and try again, unless the session is the reason. */
  const syncTries = useCallback(async (): Promise<TryFlush | null> => {
    clearTimeout(triesTimer.current);
    if (!userId) return null;
    const r = await tryQueue.flush(userId);
    if (r.answered > 0) {
      qc.invalidateQueries({ queryKey: [MY_CLIMBS_KEY] });
      qc.invalidateQueries({ queryKey: PROJECTS_KEY });
      qc.invalidateQueries({ queryKey: WEEKS_KEY }); // a tries-only day is a session
      qc.invalidateQueries({ queryKey: STREAK_KEY }); // and a climbing day
      qc.invalidateQueries({ queryKey: CALENDAR_KEY });
    }
    if (r.sent.length > 0) qc.invalidateQueries({ queryKey: SENT_KEY }); // the climb was sent elsewhere: its chip should say so
    if (r.left > 0 && !r.blocked) {
      triesTimer.current = setTimeout(() => void syncTries(), backoffMs(triesAttempt.current));
      triesAttempt.current++;
    } else triesAttempt.current = 0;
    return r;
  }, [userId, qc]);

  /** One flush, then: more to send → go again now; only rate-limited or failed → back off. */
  const sync = useCallback(async (): Promise<FlushResult | null> => {
    clearTimeout(timer.current);
    if (!userId || authError) {
      await refresh();
      return null;
    }
    const retry = () => {
      timer.current = setTimeout(() => void sync(), backoffMs(attempt.current));
      attempt.current++;
    };
    // Tries first: a send closes its climb's tries, so a try replayed after its send would be refused.
    await syncTries();
    try {
      const before = await queue.pending();
      const res = await queue.flush(postLog, userId);
      let sentFresh: Promise<void> | null = null;
      if (res) {
        qc.invalidateQueries({ queryKey: ME_KEY }); // the tier may have moved
        qc.invalidateQueries({ queryKey: PROFILE_KEY }); // XP, level and history on You
        qc.invalidateQueries({ queryKey: LEAGUE_KEY }); // veks move the league board
        sentFresh = qc.invalidateQueries({ queryKey: SENT_KEY }); // sent climbs come off the map's chips
        qc.invalidateQueries({ queryKey: PROGRESS_KEY }); // personal bests, for the tick moment's Best rows
        qc.invalidateQueries({ queryKey: [MY_CLIMBS_KEY] }); // a send closes the climb's tries and project
        qc.invalidateQueries({ queryKey: PROJECTS_KEY }); // a sent project moves to Sent
        qc.invalidateQueries({ queryKey: WEEKS_KEY }); // the week's sessions and goal, for You and the tick row
        qc.invalidateQueries({ queryKey: STREAK_KEY });
        qc.invalidateQueries({ queryKey: CALENDAR_KEY });
        qc.invalidateQueries({ queryKey: CREW_MONTH_KEY }); // the crew's climbing days
        qc.invalidateQueries({ queryKey: POPULARITY_KEY }); // the climb's sends this week, for its sheet and Traffic
      }
      if (res) publishLate(res.bounties, true);
      if (res && res.accepted.length > 0) {
        void tagQueue.flush(userId); // tags wait for their send to be on the server
        void noteQueue.flush(userId);
        void rateQueue.flush(userId);
        void sprayLogQueue.flush(userId);
      }
      if (res?.dropped.length) setDropped((n) => n + res.dropped.length);
      const left = (await queue.pending()).filter((s) => s.userId === userId).length;
      const held = res ? acceptedClimbs(before, res.accepted, userId) : NONE;
      if (held.size > 0 && sentFresh) {
        leaving.current.add(held);
        // Not awaited: the LOG's outcome doesn't wait on the refetch.
        void sentFresh.finally(() => {
          leaving.current.delete(held);
          void refresh();
        });
      }
      await refresh();
      const limited = res ? res.rejected.filter((r) => r.reason === 'rate_limited').length : 0;
      const progressed = res !== null && res.accepted.length + res.rejected.length + res.dropped.length > limited;
      if (left > 0) {
        if (progressed) void sync();
        else retry(); // rate limited, or waiting on a position
      } else attempt.current = 0;
      return res;
    } catch (e) {
      await refresh();
      if (e instanceof LogPostError && (e.status === 401 || e.status === 403)) {
        // The session is gone or the profile isn't done: hold the sends and say so; no retry loop.
        setAuthError(e.status === 401 ? 'signin' : 'profile');
        qc.invalidateQueries({ queryKey: ME_KEY });
        return null;
      }
      retry();
      return null;
    }
  }, [queue, qc, refresh, userId, authError, publishLate, syncTries]);

  useEffect(() => {
    void sync();
    const online = () => {
      attempt.current = 0;
      triesAttempt.current = 0;
      void sync();
      if (userId) {
        void tagQueue.flush(userId); // a tag whose send is already on the server needn't wait for a log
        void noteQueue.flush(userId);
        void rateQueue.flush(userId);
        void sprayLogQueue.flush(userId);
      }
    };
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('online', online);
      clearTimeout(timer.current);
      clearTimeout(triesTimer.current);
    };
  }, [sync, userId]);

  const logInner = useCallback(
    async (sends: Omit<LogSend, 'geo'>[], knownFix?: GeoFix | null | false): Promise<LogOutcome> => {
      if (!userId) return { status: 'failed' };
      const fix = knownFix === false ? () => Promise.resolve(null) : knownFix ? () => Promise.resolve(knownFix) : getFix;
      const saved = await submit(queue, sends, userId, gym, fix, postLog, () => void refresh());
      const ids = new Set(sends.map((s) => s.clientId));
      let res: Pick<FlushResult, 'accepted' | 'rejected' | 'bounties' | 'takes' | 'walls'> & { dropped?: string[] };
      if (!saved.stored) {
        // No IndexedDB: it was one direct post, with nothing to retry.
        if (!saved.res) return { status: 'failed' };
        res = saved.res;
      } else {
        await refresh();
        attempt.current = 0;
        const flushed = await sync();
        if (!flushed) return { status: 'queued' };
        res = flushed;
      }
      const accepted = res.accepted.filter((a) => ids.has(a.clientId));
      const rejected = res.rejected.filter((r) => ids.has(r.clientId));
      const gone = (res.dropped ?? []).filter((id) => ids.has(id)).length;
      // Not all of this LOG answered yet (rate limited, or behind an older backlog): still queued.
      if (accepted.length + rejected.length + gone < ids.size || rejected.some((r) => r.reason === 'rate_limited')) {
        // Only part of it answered: what was won in this flush has no other way to reach the climber.
        publishLate(res.bounties?.filter((b) => ids.has(b.clientId)), false);
        return { status: 'queued' };
      }
      const bounties = (res.bounties ?? []).filter((b) => ids.has(b.clientId));
      // Takes are keyed by wall, not clientId: pass them all through, the capture screen picks its walls.
      const takes = res.takes ?? [];
      // Walls are keyed by wall too: the climb page picks its own.
      const walls = res.walls ?? [];
      return { status: 'synced', accepted, rejected, ...(bounties.length > 0 ? { bounties } : {}), ...(takes.length > 0 ? { takes } : {}), ...(walls.length > 0 ? { walls } : {}) };
    },
    [queue, refresh, sync, userId, gym, publishLate],
  );

  const log = useCallback(
    async (sends: Omit<LogSend, 'geo'>[], knownFix?: GeoFix | null | false): Promise<LogOutcome> => {
      if (!userId) return { status: 'failed' };
      const mine = sends.map((s) => s.clientId);
      for (const id of mine) waitingLogs.current.add(id);
      try {
        return await logInner(sends, knownFix);
      } finally {
        for (const id of mine) waitingLogs.current.delete(id);
      }
    },
    [logInner],
  );
  const discardOthers = useCallback(async () => {
    if (!me.data) return;
    await discardHeldFor(me.data.id, queue);
    await refresh();
  }, [queue, refresh, me.data]);

  // A /api/me that failed (weak signal, a 5xx) is not a sign-out: the sends wait for a connection, as while it loads.
  const blocked: Blocked = me.isPending || (me.isError && !me.data) ? null : !me.data ? 'signin' : !me.data.profileComplete ? 'profile' : authError;
  const value = useMemo(
    () => ({ ...counts, queuedSent, dropped, blocked, log, discardOthers, dismissDropped: () => setDropped(0), lateBounties, syncTries }),
    [counts, queuedSent, dropped, blocked, log, discardOthers, lateBounties, syncTries],
  );
  return <LogQueueContext.Provider value={value}>{children}</LogQueueContext.Provider>;
}

export function useLogQueue(): Ctx {
  const ctx = useContext(LogQueueContext);
  if (!ctx) throw new Error('useLogQueue outside LogQueueProvider');
  return ctx;
}

const plural = (n: number) => `${n} ${n === 1 ? 'send' : 'sends'}`;

const action = 'vekt-press inline-flex min-h-11 shrink-0 items-center font-semibold underline underline-offset-4 hover:no-underline';

/**
 * Queue status lines: a strip on top of the tab bar on phones, at the foot of the rail on
 * desktop. It floats (absolute), so showing it never resizes the screen above; the plain
 * "waiting" line fits in the frame's bottom padding.
 */
export function QueueBanner() {
  const { waiting, others, dropped, blocked, discardOthers, dismissDropped } = useLogQueue();
  const rows: ReactNode[] = [];
  if (waiting > 0) {
    rows.push(
      <p key="waiting" data-queue-banner className="flex items-center gap-2">
        <span>{plural(waiting)} waiting to sync</span>
        {blocked && (
          <Link to="/onboarding" className={`${action} ml-auto`}>
            {blocked === 'signin' ? 'Sign in to sync' : 'Finish profile to sync'}
          </Link>
        )}
      </p>,
    );
  }
  if (others > 0) {
    rows.push(
      <p key="others" data-queue-others className="flex items-center gap-2">
        <span className="whitespace-normal">{plural(others)} from another player on this device</span>
        <button type="button" onClick={() => void discardOthers()} className={`${action} ml-auto`}>
          Discard
        </button>
      </p>,
    );
  }
  if (dropped > 0) {
    rows.push(
      <p key="dropped" data-queue-dropped className="flex items-center gap-2">
        <span className="whitespace-normal">{plural(dropped)} refused, not saved</span>
        <button type="button" onClick={dismissDropped} className={`${action} ml-auto`}>
          Dismiss
        </button>
      </p>,
    );
  }
  if (rows.length === 0) return null;
  const tall = rows.length > 1 || blocked !== null || others > 0 || dropped > 0; // has actions: 44 px rows
  return (
    <div
      role="status"
      className={[
        'absolute inset-x-0 bottom-full z-20 flex flex-col border-t border-hair bg-tile px-4',
        'text-[14px] lg:inset-x-4 lg:bottom-6 lg:border lg:px-3',
        tall ? '[&>p]:min-h-11 [&>p+p]:border-t [&>p+p]:border-hair' : '[&>p]:h-6 lg:[&>p]:h-9',
      ].join(' ')}
    >
      {rows}
    </div>
  );
}

/** A quiet glass pill inside the queue pill. `red` for Discard: the kit's glass sets its own colour, so it is inline. */
function PillAction({ onClick, red = false, children }: { onClick: () => void; red?: boolean; children: ReactNode }) {
  return (
    <GlassButton shape="capsule" lens={false} onClick={onClick} className="h-11 shrink-0 px-4 text-[14px] font-semibold whitespace-nowrap" style={red ? { color: 'var(--red)' } : undefined}>
      {children}
    </GlassButton>
  );
}

/** What the queue pill says, most important first: refused sends, sends held for sign-in, another player's, offline (with any waiting), waiting. */
export function pillLine(q: { dropped: number; waiting: number; blocked: Blocked; others: number }, offline: boolean): 'dropped' | 'blocked' | 'others' | 'offline' | 'waiting' | null {
  if (q.dropped > 0) return 'dropped';
  if (q.waiting > 0 && q.blocked) return 'blocked';
  if (q.others > 0) return 'others';
  if (offline) return 'offline';
  if (q.waiting > 0) return 'waiting';
  return null;
}

/**
 * Map-first (owner 2026-12-14): the queue in one glass pill above the map's dock, only when there is something to say.
 * It says the one thing that matters most: sends the server refused (and to log them again), sends that cannot sync
 * until you sign in (or finish your profile), another player's sends left on this device, that the connection is down
 * (`offline`, with any sends waiting for it), then sends waiting for a connection. The old strip (QueueBanner) stays as
 * it was with the switch off.
 */
export function QueuePill({ offline = false }: { offline?: boolean }) {
  const { waiting, others, dropped, blocked, discardOthers, dismissDropped } = useLogQueue();
  const navigate = useNavigate();
  let attr: Record<string, string>;
  let text: string;
  let action: ReactNode = null;
  const line = pillLine({ dropped, waiting, blocked, others }, offline);
  if (line === 'dropped') {
    attr = { 'data-queue-dropped': '' };
    text = `${plural(dropped)} not saved. Log ${dropped === 1 ? 'it' : 'them'} again.`;
    action = <PillAction onClick={dismissDropped}>Dismiss</PillAction>;
  } else if (line === 'blocked') {
    attr = { 'data-queue-banner': '' };
    text = `${plural(waiting)} waiting`;
    action = <PillAction onClick={() => void navigate({ to: '/onboarding' })}>{blocked === 'signin' ? 'Sign in to sync' : 'Finish profile to sync'}</PillAction>;
  } else if (line === 'others') {
    attr = { 'data-queue-others': '' };
    text = `${plural(others)} from another player`;
    action = (
      <PillAction red onClick={() => void discardOthers()}>
        Discard
      </PillAction>
    );
  } else if (line === 'offline') {
    // No retry: the map refetches on reconnect and on focus.
    attr = waiting > 0 ? { 'data-offline-pill': '', 'data-queue-banner': '' } : { 'data-offline-pill': '' };
    text = waiting > 0 ? `Offline · ${plural(waiting)} waiting to sync` : 'Offline';
  } else if (line === 'waiting') {
    attr = { 'data-queue-banner': '' };
    text = `${plural(waiting)} waiting to sync`;
  } else return null;
  return (
    <div {...attr} data-queue-pill="" className={`vekt-glass flex max-w-[calc(100vw-32px)] items-center gap-1 rounded-full text-[14px] font-semibold ${action ? 'p-1 pl-4' : 'h-11 px-4'}`}>
      <span role="status" className="min-w-0 truncate">
        {text}
      </span>
      {action}
    </div>
  );
}
