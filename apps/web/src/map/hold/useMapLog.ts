// Logging from the map's hold menu: a send waits UNDO_MS with Undo showing, then is posted through the normal log()
// (see heldSend.ts for why it is held); a try goes through the offline try queue; the bar says what happened.
// The logic is a plain controller, createMapLog, with everything injected, so it is tested with fake timers and no
// React; useMapLog is the thin hook that wires it to the app's queries and the page's lifecycle.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GeoFix, GymSlug, LogSend } from '@vekt/shared';
import { sendFailed, sendResult } from '../../climb/sendResult';
import { haptic } from '../../design/haptics';
import { cachedFix, getFix, useLogQueue, type LogOutcome } from '../../log/useLogQueue';
import { MY_CLIMBS_KEY, TrySentError, useClimbState, useTry } from '../../projects/useClimbState';
import { PROJECTS_KEY } from '../../projects/useProjects';
import { notices } from '../WallSheet';
import { NOTICE_MS, RESULT_MS, UNDO_MS, clearHeld, readHeldAll, writeHeld, type HeldSend } from './heldSend';

export type MapLogClimb = { id: string; wallId: string; wallName: string; grade: string; hold: string; hold2?: string | null };

export type Bar =
  | { kind: 'send'; climb: MapLogClimb; flash: boolean; phase: 'held' | 'posting' | 'saved' | 'queued' | 'failed'; xp: number | null; line: string | null; notice: string | null; short?: string | null }
  | { kind: 'try'; climb: MapLogClimb; tries: number }
  | { kind: 'note'; climb: MapLogClimb | null; text: string; link?: { to: '/onboarding'; label: string } };

export type MapLogState = { bar: Bar | null; localSent: ReadonlySet<string> };

export type MapLogDeps = {
  gym: string;
  /** Null when signed out or the profile is not finished: nothing can be logged. */
  userId: string | null;
  signedIn: boolean;
  gameOn: boolean;
  /** Points one send at your tier is worth here, for the wall line. */
  perSend: number;
  step?: number;
  log: (sends: Omit<LogSend, 'geo'>[], fix?: GeoFix | null | false) => Promise<LogOutcome>;
  mutateTry: (climbId: string, delta: 1 | -1, onError?: (e: unknown) => void) => void;
  triesOf: (climbId: string) => number;
  isSent: (climbId: string) => boolean;
  cachedFix: () => GeoFix | null;
  getFix: () => Promise<GeoFix | null>;
  /** The two query invalidations a settled send needs (the climb's state and the projects list). */
  invalidate: () => void;
  onSettled?: (wallId: string, status: LogOutcome['status']) => void;
  onOutcome?: (climb: MapLogClimb, outcome: LogOutcome) => void;
  storage: { readAll: () => HeldSend[]; write: (h: HeldSend) => void; clear: (clientId: string) => void };
  now: () => number;
  uuid: () => string;
  haptic: (kind: 'flip') => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (t: unknown) => void;
  /** Publishes the state after every change. */
  onChange: (state: MapLogState) => void;
};

/** One send's life: held for UNDO_MS, then posted once. `promise` is set the moment the post starts. */
type Entry = {
  rec: HeldSend;
  climb: MapLogClimb;
  timer: unknown;
  promise: Promise<LogOutcome | null> | null;
  /** The climb was already in localSent when this send was logged: Undo must not take it out. */
  wasLocal: boolean;
  /** Whether the answer goes to onOutcome (a leftover record from an earlier visit has no capture moment). */
  announce: boolean;
  /** Set when the gym or player changed under this send: it posts for its own gym and player through this `log`. */
  logWith?: MapLogDeps['log'];
};

const SENT_NOTE = 'Already sent. A try only counts before the send.';
const QUEUED_LINE = 'Saved on this phone. It syncs when you are back online.';

export function createMapLog(deps: MapLogDeps) {
  let bar: Bar | null = null;
  let localSent: ReadonlySet<string> = new Set();
  /** The send waiting out its Undo window; at most one. */
  let held: Entry | null = null;
  /** The send the bar is about (held, posting or answered). */
  let current: Entry | null = null;
  /** Every send this controller has taken on, so a stored record is never posted twice. */
  const known = new Set<string>();
  let barTimer: unknown = null;
  /** A try the queue refused while another bar was up: its "already sent" note waits for that bar to go. */
  let pendingSent: MapLogClimb | null = null;
  /** After dispose nothing publishes and no timer starts (storage still clears for a send that settles). */
  let disposed = false;

  const publish = () => {
    if (!disposed) deps.onChange({ bar, localSent });
  };
  const setLocal = (id: string, on: boolean) => {
    if (localSent.has(id) === on) return;
    const next = new Set(localSent);
    if (on) next.add(id);
    else next.delete(id);
    localSent = next;
  };
  const stopBarTimer = () => {
    if (barTimer !== null) deps.clearTimer(barTimer);
    barTimer = null;
  };
  /** Shows `next` (or nothing) and, with `hideAfter`, takes it away again. */
  const setBar = (next: Bar | null, hideAfter?: number) => {
    stopBarTimer();
    if (disposed) return;
    if (!next && pendingSent) {
      next = { kind: 'note', climb: pendingSent, text: SENT_NOTE };
      hideAfter = NOTICE_MS;
      pendingSent = null;
    }
    bar = next;
    if (next && hideAfter !== undefined) {
      barTimer = deps.setTimer(() => {
        barTimer = null;
        current = null;
        setBar(null);
      }, hideAfter);
    }
    publish();
  };
  const note = (climb: MapLogClimb | null, text: string, link?: { to: '/onboarding'; label: string }) => setBar({ kind: 'note', climb, text, ...(link ? { link } : {}) }, NOTICE_MS);
  const barFor = (e: Entry): Extract<Bar, { kind: 'send' }> | null => (current === e && bar?.kind === 'send' ? bar : null);

  function settle(e: Entry, outcome: LogOutcome): LogOutcome {
    // After dispose nobody is looking, whatever bar was left behind.
    const shown = disposed ? null : barFor(e);
    // A failed send nobody saw a bar for stays stored, so the next resume tries it again.
    if (!(outcome.status === 'failed' && !shown)) deps.storage.clear(e.rec.clientId);
    deps.invalidate();
    deps.onSettled?.(e.climb.wallId, outcome.status);
    if (e.announce) deps.onOutcome?.(e.climb, outcome);
    const failed = sendFailed(outcome);
    if (failed) setLocal(e.climb.id, false);
    if (!shown) {
      publish();
      return outcome;
    }
    const result = { sends: 1, xp: 0, state: failed && outcome.status === 'failed' ? ('failed' as const) : ('saved' as const), outcome };
    const first = notices(result)[0];
    const notice = first?.text ?? null;
    if (failed) {
      setBar({ ...shown, phase: 'failed', xp: null, line: null, notice: notice ?? 'Not saved. Try again.' }, NOTICE_MS);
    } else if (outcome.status === 'queued') {
      setBar({ ...shown, phase: 'queued', xp: null, line: QUEUED_LINE, notice: null }, RESULT_MS);
    } else {
      const r = deps.gameOn && deps.userId ? sendResult(outcome, { wallId: e.climb.wallId, wallName: e.climb.wallName, me: deps.userId, perSend: deps.perSend, step: deps.step }) : null;
      // `short` is the map-first dock's line; the climb sheet and the old bar keep the full sentence.
      setBar({ ...shown, phase: 'saved', xp: r?.xp ?? null, line: r?.line ?? null, notice, short: first?.short ?? null }, notice ? NOTICE_MS : RESULT_MS);
    }
    return outcome;
  }

  /** Posts a send, once: a second call (timer, flush, another log) gets the same promise. */
  function post(e: Entry): Promise<LogOutcome | null> {
    if (e.promise) return e.promise;
    deps.clearTimer(e.timer);
    if (held === e) held = null;
    // The gym or the player changed while it waited: log() would file it under the wrong one. The record stays on the
    // device and is posted when that player is back at that gym.
    if (!e.logWith && (e.rec.userId !== deps.userId || e.rec.gym !== deps.gym)) {
      known.delete(e.rec.clientId);
      if (!e.wasLocal) setLocal(e.climb.id, false);
      if (current === e) {
        current = null;
        setBar(null);
      } else publish();
      return (e.promise = Promise.resolve(null));
    }
    const { rec } = e;
    const shown = barFor(e);
    if (shown) setBar({ ...shown, phase: 'posting' });
    const logIt = e.logWith ?? deps.log;
    e.promise = (async () => logIt([{ clientId: rec.clientId, climbId: rec.climbId, isFlash: rec.isFlash, isRepeat: false, tappedAt: rec.tappedAt, ...(rec.tries > 0 ? { tries: rec.tries } : {}) }], deps.cachedFix()))()
      .catch((): LogOutcome => ({ status: 'failed' }))
      .then((outcome) => settle(e, outcome));
    return e.promise;
  }

  const entryFor = (rec: HeldSend, climb: MapLogClimb, announce: boolean): Entry => {
    known.add(rec.clientId);
    const e: Entry = { rec, climb, timer: null, promise: null, wasLocal: localSent.has(climb.id), announce };
    setLocal(climb.id, true);
    return e;
  };

  const blockedNote = (climb: MapLogClimb): boolean => {
    if (deps.userId) return false;
    if (!deps.signedIn) note(climb, 'Sign in to log climbs', { to: '/onboarding', label: 'Sign in' });
    else note(climb, 'Finish your profile to log climbs', { to: '/onboarding', label: 'Finish profile' });
    return true;
  };
  const sentNote = (climb: MapLogClimb) => note(climb, SENT_NOTE);

  return {
    logSend(climb: MapLogClimb, flash: boolean) {
      if (blockedNote(climb) || !deps.userId) return;
      if (held) void post(held);
      const tries = deps.triesOf(climb.id);
      const isFlash = flash && tries === 0 && !deps.isSent(climb.id) && !localSent.has(climb.id);
      const rec: HeldSend = { userId: deps.userId, gym: deps.gym, clientId: deps.uuid(), climbId: climb.id, wallId: climb.wallId, wallName: climb.wallName, grade: climb.grade, isFlash, tries, tappedAt: deps.now() };
      deps.storage.write(rec);
      const e = entryFor(rec, climb, true);
      held = e;
      current = e;
      e.timer = deps.setTimer(() => void post(e), UNDO_MS);
      deps.haptic('flip');
      setBar({ kind: 'send', climb, flash: isFlash, phase: 'held', xp: null, line: null, notice: null });
    },

    logTry(climb: MapLogClimb) {
      if (blockedNote(climb)) return;
      if (deps.isSent(climb.id) || localSent.has(climb.id)) return sentNote(climb);
      deps.mutateTry(climb.id, 1, (e) => {
        // A late answer must not replace a newer bar (a send being held, say).
        if (!(e instanceof TrySentError)) return;
        const mine = bar === null || (bar.kind === 'try' && bar.climb.id === climb.id);
        if (mine) sentNote(climb);
        else pendingSent = climb;
      });
      setBar({ kind: 'try', climb, tries: deps.triesOf(climb.id) + 1 }, UNDO_MS);
    },

    undo() {
      if (bar?.kind === 'try') {
        deps.mutateTry(bar.climb.id, -1);
        setBar(null);
        return;
      }
      if (bar?.kind !== 'send' || bar.phase !== 'held' || !current || current !== held) return;
      const e = current;
      deps.clearTimer(e.timer);
      held = null;
      current = null;
      known.delete(e.rec.clientId);
      deps.storage.clear(e.rec.clientId);
      if (!e.wasLocal) setLocal(e.climb.id, false);
      setBar(null);
    },

    /** "Add details": posts a held send now and resolves with the server's answer; null when the bar is not a send. */
    openDetails(): Promise<LogOutcome | null> {
      if (bar?.kind !== 'send' || !current) return Promise.resolve(null);
      return post(current);
    },

    /** Hides the bar; a held send is posted, not dropped. */
    dismiss() {
      if (held) void post(held);
      current = null;
      setBar(null);
    },

    warm() {
      if (deps.gameOn && deps.userId) void deps.getFix();
    },

    /** Every record left by an earlier visit (killed tab, or another gym) for this player and gym is posted, once, with no bar. */
    resume(userId: string, gym: string) {
      for (const rec of deps.storage.readAll()) {
        if (rec.userId !== userId || rec.gym !== gym || known.has(rec.clientId)) continue;
        const climb: MapLogClimb = { id: rec.climbId, wallId: rec.wallId, wallName: rec.wallName, grade: rec.grade, hold: '' };
        const e = entryFor(rec, climb, false);
        publish();
        void post(e);
      }
    },

    /**
     * The gym or the player this controller was serving has changed: a send still held for that gym and player is posted
     * now through `log`, the one that belonged to them (the controller's own deps already point at the new ones), with
     * no bar. Does nothing for a send held for anyone else, or when the player changed (the record is kept for later).
     */
    handOff(gym: string, userId: string, log: MapLogDeps['log']) {
      // A late "already sent" note was about the old gym's map.
      pendingSent = null;
      const e = held;
      // A different player: the session may already be the new player's, so nothing posts. The record stays stored
      // and resumes when that player next opens that gym's map.
      if (!e || e.rec.gym !== gym || e.rec.userId !== userId || deps.userId !== userId) return;
      e.logWith = log;
      e.announce = false;
      if (current === e) {
        current = null;
        setBar(null);
      }
      void post(e);
    },

    /** Another player, or nobody: the ticks made on this phone were the last player's. */
    forgetLocal() {
      if (localSent.size === 0) return;
      localSent = new Set();
      publish();
    },

    /**
     * The server's sent list has new data: a climb it has no longer needs its local tick, so the list is the truth from
     * here and a send deleted later (Sessions) reads unsent again. Not the queued sends: a queue entry clears before the
     * list refetches, and the mark would read unsent in between.
     */
    confirm(ids: ReadonlySet<string> | undefined) {
      if (!ids) return;
      const before = localSent;
      for (const id of before) if (ids.has(id)) setLocal(id, false);
      if (localSent !== before) publish();
    },

    /** The page is hiding: a held send goes out now. A bar on screen keeps its timer, so it still hides when the tab is back. */
    flush() {
      if (held) void post(held);
    },

    /** The screen is closing: flush, and nothing may publish after it. */
    dispose() {
      disposed = true;
      if (held) void post(held);
      stopBarTimer();
      pendingSent = null;
    },

    /** Undoes dispose, for a mount that follows a cleanup of the same controller (StrictMode). */
    revive() {
      disposed = false;
    },
  };
}

export type MapLog = ReturnType<typeof createMapLog>;

export function useMapLog(opts: {
  gym: GymSlug;
  /** Null when signed out or the profile is not finished: nothing can be logged. */
  userId: string | null;
  signedIn: boolean;
  gameOn: boolean;
  /** Points one send at your tier is worth here, for the wall line (gym.config.atTierPoints, default 100). */
  perSend: number;
  /** The handicap's step, at a gym that plays by it: the wall line then says points. */
  step?: number;
  sentIds: ReadonlySet<string> | undefined;
  /** The server's sent list alone (GET /api/me/sent, no queued sends): a climb on it drops its local tick (`confirm`). */
  serverSent?: ReadonlySet<string>;
  /** A send's post settled: the map refetches its live state. */
  onSettled?: (wallId: string, status: LogOutcome['status']) => void;
  /** The server's answer for a send, for the capture moment. */
  onOutcome?: (climb: MapLogClimb, outcome: LogOutcome) => void;
  /**
   * Post the sends an earlier visit left stored (default true). The climb sheet logs alongside the map's own controller
   * and passes false: resuming there would post a flick send the map is still holding for Undo.
   */
  resume?: boolean;
}) {
  const qc = useQueryClient();
  const { log } = useLogQueue();
  const addTry = useTry(opts.gym);
  const climbState = useClimbState(opts.gym, opts.userId !== null, opts.userId ?? undefined).data;
  const [state, setState] = useState<MapLogState>({ bar: null, localSent: new Set() });

  const triesOf = useCallback((climbId: string) => climbState?.climbs[climbId]?.tries ?? 0, [climbState]);
  // The controller outlives renders and reads its dependencies live, through this object refreshed every render.
  const live = useRef<MapLogDeps | null>(null);
  const next: Omit<MapLogDeps, 'onChange'> = {
    gym: opts.gym,
    userId: opts.userId,
    signedIn: opts.signedIn,
    gameOn: opts.gameOn,
    perSend: opts.perSend,
    step: opts.step,
    log,
    mutateTry: (climbId, delta, onError) => addTry.mutate({ climbId, delta }, onError ? { onError } : undefined),
    triesOf,
    isSent: (id) => opts.sentIds?.has(id) ?? false,
    cachedFix: () => cachedFix(),
    getFix,
    invalidate: () => {
      void qc.invalidateQueries({ queryKey: [MY_CLIMBS_KEY, opts.gym] });
      void qc.invalidateQueries({ queryKey: PROJECTS_KEY });
    },
    onSettled: opts.onSettled,
    onOutcome: opts.onOutcome,
    storage: { readAll: readHeldAll, write: writeHeld, clear: clearHeld },
    now: () => Date.now(),
    uuid: () => crypto.randomUUID(),
    haptic,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
  };
  if (live.current) Object.assign(live.current, next);
  else live.current = { ...next, onChange: setState };
  const ctl = useRef<MapLog | null>(null);
  ctl.current ??= createMapLog(live.current);
  const c = ctl.current;

  useEffect(() => {
    const { gym, userId } = opts;
    // `log` here is this render's: it still posts for this gym and player after the next render moves on to another.
    const logHere = log;
    if (userId && opts.resume !== false) c.resume(userId, gym);
    return () => {
      // Only when the gym or player really changed; on unmount dispose posts it, with the freshest log.
      const now = live.current;
      if (userId && now && (now.gym !== gym || now.userId !== userId)) c.handOff(gym, userId, logHere);
    };
  }, [c, opts.userId, opts.gym]);

  useEffect(() => {
    c.revive();
    const hide = () => {
      if (document.visibilityState === 'hidden') c.flush();
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', c.flush);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', c.flush);
      c.dispose();
    };
  }, [c]);

  // A change of player (sign-out, another sign-in): the last player's ticks leave the map.
  const lastUser = useRef(opts.userId);
  useEffect(() => {
    if (lastUser.current !== null && lastUser.current !== opts.userId) c.forgetLocal();
    lastUser.current = opts.userId;
  }, [c, opts.userId]);

  // After revive, so a remount's first check can publish.
  useEffect(() => {
    c.confirm(opts.serverSent);
  }, [c, opts.serverSent]);

  return { bar: state.bar, localSent: state.localSent, triesOf, warm: c.warm, logSend: c.logSend, logTry: c.logTry, undo: c.undo, openDetails: c.openDetails, dismiss: c.dismiss };
}
