import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LogOutcome } from '../../log/useLogQueue';
import { TrySentError } from '../../projects/useClimbState';
import { HELD_KEY, NOTICE_MS, RESULT_MS, UNDO_MS, type HeldSend } from './heldSend';
import { createMapLog, type MapLogClimb, type MapLogDeps, type MapLogState } from './useMapLog';

const climb: MapLogClimb = { id: 'c1', wallId: 'w1', wallName: 'Hummingbird', grade: 'V4', hold: '#E02424' };
const T0 = 1_765_000_000_000;
const synced = (xp = 25): LogOutcome => ({ status: 'synced', accepted: [{ clientId: 'x', xp }] as never, rejected: [] });

let stored: HeldSend[];
let n: number;
let state: MapLogState;
let tries: Record<string, number>;
let sent: Set<string>;
let resolvers: ((o: LogOutcome) => void)[];

const make = (over: Partial<MapLogDeps> = {}) => {
  const deps: MapLogDeps = {
    gym: 'sst',
    userId: 'u1',
    signedIn: true,
    gameOn: false,
    perSend: 100,
    log: vi.fn(
      () =>
        new Promise<LogOutcome>((res) => {
          resolvers.push(res);
        }),
    ),
    mutateTry: vi.fn(),
    triesOf: (id) => tries[id] ?? 0,
    isSent: (id) => sent.has(id),
    cachedFix: () => null,
    getFix: vi.fn(async () => null),
    invalidate: vi.fn(),
    onSettled: vi.fn(),
    onOutcome: vi.fn(),
    storage: {
      readAll: () => stored,
      write: (h) => void (stored = [...stored.filter((r) => r.clientId !== h.clientId), h]),
      clear: (id) => void (stored = stored.filter((r) => r.clientId !== id)),
    },
    now: () => Date.now(),
    uuid: () => `id-${++n}`,
    haptic: vi.fn(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
    onChange: (s) => void (state = s),
    ...over,
  };
  return { deps, ml: createMapLog(deps) };
};
const send = (d: MapLogDeps) => (d.log as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0] as Record<string, unknown>[]);
const tryCall = (d: MapLogDeps) => (d.mutateTry as ReturnType<typeof vi.fn>).mock.calls[0]![2] as (e: unknown) => void;
const flushAsync = () => vi.advanceTimersByTimeAsync(0);
const resolveNext = async (o: LogOutcome = synced()) => {
  resolvers.shift()!(o);
  await flushAsync();
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  stored = [];
  n = 0;
  tries = {};
  sent = new Set();
  resolvers = [];
  state = { bar: null, localSent: new Set() };
});
afterEach(() => vi.useRealTimers());

describe('createMapLog: sends', () => {
  it('holds a send: not posted before UNDO_MS, posted once after, with the release time', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    expect(state.bar).toMatchObject({ kind: 'send', phase: 'held', flash: false });
    expect(state.localSent.has('c1')).toBe(true);
    expect(stored[0]).toMatchObject({ climbId: 'c1', userId: 'u1', gym: 'sst', tappedAt: T0, isFlash: false });
    vi.setSystemTime(T0 + 1000);
    await vi.advanceTimersByTimeAsync(UNDO_MS - 1001);
    expect(send(deps)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1001);
    expect(send(deps)).toHaveLength(1);
    expect(send(deps)[0]!).toEqual([{ clientId: 'id-1', climbId: 'c1', isFlash: false, isRepeat: false, tappedAt: T0 }]);
    expect(state.bar).toMatchObject({ phase: 'posting' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(send(deps)).toHaveLength(1);
    expect(deps.haptic).toHaveBeenCalledWith('flip');
  });

  it('undo inside the window posts nothing, clears storage and the chip', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    ml.undo();
    expect(state.bar).toBeNull();
    expect(state.localSent.size).toBe(0);
    expect(stored).toEqual([]);
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    expect(send(deps)).toHaveLength(0);
  });

  it('flash is kept for a first send and dropped after tries or for a sent climb', () => {
    const a = make();
    a.ml.logSend(climb, true);
    expect(stored.at(-1)?.isFlash).toBe(true);
    expect(state.bar).toMatchObject({ flash: true });
    tries.c1 = 2;
    const b = make();
    b.ml.logSend(climb, true);
    expect(stored.at(-1)?.isFlash).toBe(false);
    expect(state.bar).toMatchObject({ flash: false });
    tries.c1 = 0;
    sent.add('c1');
    const c = make();
    c.ml.logSend(climb, true);
    expect(stored.at(-1)?.isFlash).toBe(false);
  });

  it('passes tries when above zero and leaves them out at zero', async () => {
    tries.c1 = 3;
    const a = make();
    a.ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(send(a.deps)[0]![0]).toMatchObject({ tries: 3 });
    tries.c2 = 0;
    const b = make();
    b.ml.logSend({ ...climb, id: 'c2' }, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(send(b.deps)[0]![0]).not.toHaveProperty('tries');
  });

  it('openDetails posts at once and resolves with the answer; the timer then posts nothing more', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    const p = ml.openDetails();
    expect(send(deps)).toHaveLength(1);
    expect(state.bar).toMatchObject({ phase: 'posting' });
    ml.undo(); // gone once posting
    expect(state.bar).toMatchObject({ kind: 'send' });
    const out = synced(25);
    resolvers[0]!(out);
    expect(await p).toBe(out);
    expect(state.bar).toMatchObject({ phase: 'saved' });
    expect(await ml.openDetails()).toBe(out);
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    expect(send(deps)).toHaveLength(1);
  });

  it('openDetails during a post in flight resolves with that post', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    const p = ml.openDetails();
    expect(send(deps)).toHaveLength(1);
    const out = synced();
    resolvers[0]!(out);
    expect(await p).toBe(out);
  });

  it('openDetails is null when the bar is not a send', async () => {
    const { ml } = make();
    expect(await ml.openDetails()).toBeNull();
    ml.logTry(climb);
    expect(await ml.openDetails()).toBeNull();
  });

  it('a second logSend posts the first at once', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    ml.logSend({ ...climb, id: 'c2' }, false);
    expect(send(deps)).toHaveLength(1);
    expect(send(deps)[0]![0]).toMatchObject({ climbId: 'c1' });
    expect(state.bar).toMatchObject({ kind: 'send', climb: { id: 'c2' }, phase: 'held' });
    expect([...state.localSent].sort()).toEqual(['c1', 'c2']);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(send(deps)).toHaveLength(2);
  });

  it('hands a synced send to the server list once it has it, so a send deleted later reads unsent again', async () => {
    const { ml } = make();
    ml.logSend(climb, false);
    ml.confirm(new Set());
    expect(state.localSent.has('c1')).toBe(true); // held for Undo
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    await resolveNext();
    ml.confirm(new Set());
    expect(state.localSent.has('c1')).toBe(true); // the server list has not caught up yet
    ml.confirm(new Set(['c1']));
    expect(state.localSent.has('c1')).toBe(false); // the server list now says sent, and is the truth from here
  });

  it('forgets the ticks made on this phone when another player (or nobody) is signed in', async () => {
    const { ml } = make();
    ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    await resolveNext();
    expect(state.localSent.has('c1')).toBe(true);
    ml.forgetLocal();
    expect(state.localSent.size).toBe(0);
  });

  it('a failed post puts the chip back and shows failed', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    await resolveNext({ status: 'failed' });
    expect(state.localSent.has('c1')).toBe(false);
    expect(state.bar).toMatchObject({ kind: 'send', phase: 'failed' });
    expect(stored).toEqual([]);
    expect(deps.onSettled).toHaveBeenCalledWith('w1', 'failed');
    await vi.advanceTimersByTimeAsync(NOTICE_MS);
    expect(state.bar).toBeNull();
  });

  it('a rejected log is a failed post', async () => {
    const { ml, deps } = make({ log: vi.fn(() => Promise.reject(new Error('boom'))) });
    ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(state.bar).toMatchObject({ phase: 'failed' });
    expect(deps.onOutcome).toHaveBeenCalledWith(climb, { status: 'failed' });
  });

  it('a synced answer shows saved, XP and the wall line with the game on, and hides after RESULT_MS', async () => {
    const { deps, ml } = make({ gameOn: true });
    ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    await resolveNext(synced(25));
    expect(state.bar).toMatchObject({ phase: 'saved', xp: 25 });
    expect(deps.invalidate).toHaveBeenCalledTimes(1);
    expect(deps.onSettled).toHaveBeenCalledWith('w1', 'synced');
    expect(deps.onOutcome).toHaveBeenCalledTimes(1);
    expect(state.localSent.has('c1')).toBe(true);
    await vi.advanceTimersByTimeAsync(RESULT_MS - 1);
    expect(state.bar).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(state.bar).toBeNull();
  });

  it('a result with a server notice stays up for NOTICE_MS, not RESULT_MS', async () => {
    const { ml } = make();
    ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    await resolveNext({ status: 'synced', accepted: [{ clientId: 'x', xp: 5, reason: 'unverified' }] as never, rejected: [] });
    expect(state.bar).toMatchObject({ phase: 'saved', notice: expect.stringContaining('Unverified location') });
    expect(state.bar).toMatchObject({ short: 'No territory · location not confirmed' });
    await vi.advanceTimersByTimeAsync(RESULT_MS);
    expect(state.bar).not.toBeNull();
    await vi.advanceTimersByTimeAsync(NOTICE_MS - RESULT_MS - 1);
    expect(state.bar).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(state.bar).toBeNull();
  });

  it('a failed post with its notice also stays up for NOTICE_MS', async () => {
    const { ml } = make();
    ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    await resolveNext({ status: 'failed' });
    expect(state.bar).toMatchObject({ phase: 'failed', notice: expect.stringContaining('Not saved') });
    await vi.advanceTimersByTimeAsync(RESULT_MS);
    expect(state.bar).not.toBeNull();
    await vi.advanceTimersByTimeAsync(NOTICE_MS - RESULT_MS);
    expect(state.bar).toBeNull();
  });

  it('a queued answer says it syncs later', async () => {
    const { ml } = make();
    ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    await resolveNext({ status: 'queued' });
    expect(state.bar).toMatchObject({ phase: 'queued', line: 'Saved on this phone. It syncs when you are back online.' });
  });

  it('an old send answering does not touch the bar of a newer one', async () => {
    const { ml } = make();
    ml.logSend(climb, false);
    ml.logSend({ ...climb, id: 'c2' }, false);
    await resolveNext({ status: 'failed' });
    expect(state.bar).toMatchObject({ climb: { id: 'c2' }, phase: 'held' });
    expect(state.localSent.has('c1')).toBe(false);
  });

  it('dismiss hides the bar and still posts a held send', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    ml.dismiss();
    expect(state.bar).toBeNull();
    expect(send(deps)).toHaveLength(1);
  });

  it('flush posts a held send once, even with the timer and a second flush racing', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    ml.flush();
    ml.flush();
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    expect(send(deps)).toHaveLength(1);
  });

  it('keeps a send held in gym A when gym B logs one: both are stored, B posts under B, A posts once on return', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    deps.gym = 'memorial';
    ml.logSend({ ...climb, id: 'c2', wallId: 'w2' }, false);
    expect(stored.map((r) => [r.gym, r.climbId])).toEqual([['sst', 'c1'], ['memorial', 'c2']]);
    expect(send(deps)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(send(deps)).toHaveLength(1);
    expect(send(deps)[0]![0]).toMatchObject({ climbId: 'c2' });
    await resolveNext(synced());
    expect(stored.map((r) => r.gym)).toEqual(['sst']);
    deps.gym = 'sst';
    ml.resume('u1', 'sst');
    ml.resume('u1', 'sst');
    expect(send(deps)).toHaveLength(2);
    expect(send(deps)[1]![0]).toMatchObject({ climbId: 'c1' });
  });

  it('openDetails resolves null and the bar closes when the gym changed under a held send', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    deps.gym = 'memorial';
    expect(await ml.openDetails()).toBeNull();
    expect(state.bar).toBeNull();
    expect(send(deps)).toHaveLength(0);
  });

  it('a late try error does not replace a newer bar', () => {
    const { deps, ml } = make();
    ml.logTry(climb);
    ml.logSend({ ...climb, id: 'c2' }, false);
    tryCall(deps)(new TrySentError());
    expect(state.bar).toMatchObject({ kind: 'send', phase: 'held', climb: { id: 'c2' } });
  });

  it('flush leaves the bar timer alone: a bar showing when the tab hides still hides', async () => {
    const { ml } = make();
    ml.logTry(climb);
    expect(state.bar).toMatchObject({ kind: 'try' });
    ml.flush();
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(state.bar).toBeNull();
  });

  it('flush leaves a result bar to hide on its own timer too', async () => {
    const { ml } = make();
    ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    await resolveNext();
    expect(state.bar).toMatchObject({ phase: 'saved' });
    ml.flush();
    await vi.advanceTimersByTimeAsync(RESULT_MS);
    expect(state.bar).toBeNull();
  });

  it('dispose posts a held send once', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    ml.dispose();
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    expect(send(deps)).toHaveLength(1);
  });

  it('dispose stops a try bar timer', async () => {
    const { ml } = make();
    ml.logTry(climb);
    const seen = state;
    ml.dispose();
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
    expect(state).toBe(seen);
  });

  it('flush with nothing held posts nothing', () => {
    const { deps, ml } = make();
    ml.flush();
    expect(send(deps)).toHaveLength(0);
  });

  it('does not post under another gym or user: the record stays for their return', async () => {
    const live = make();
    live.ml.logSend(climb, false);
    live.deps.gym = 'memorial';
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(send(live.deps)).toHaveLength(0);
    expect(stored.map((r) => r.gym)).toEqual(['sst']);
    expect(state.localSent.size).toBe(0);
  });
});

describe('createMapLog: a try while a send is held', () => {
  // Both windows are UNDO_MS and the send's starts first, so the try bar never hides while the send is still held.
  it('the held send still posts at UNDO_MS and nothing stale is left after the try bar hides', async () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    await vi.advanceTimersByTimeAsync(1000);
    ml.logTry({ ...climb, id: 'c2' });
    expect(state.bar).toMatchObject({ kind: 'try' });
    await vi.advanceTimersByTimeAsync(UNDO_MS - 1000);
    expect(send(deps)).toHaveLength(1);
    expect(state.bar).toMatchObject({ kind: 'try' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(state.bar).toBeNull();
    await resolveNext();
    expect(state.bar).toBeNull();
    expect(stored).toEqual([]);
    expect(state.localSent.has('c1')).toBe(true);
    expect(deps.onSettled).toHaveBeenCalledWith('w1', 'synced');
    expect(send(deps)).toHaveLength(1);
  });
});

describe('createMapLog: leftover record', () => {
  const leftover = (over: Partial<HeldSend> = {}): HeldSend => ({ userId: 'u1', gym: 'sst', clientId: 'old', climbId: 'c9', wallId: 'w9', wallName: 'Pearl', grade: 'V2', isFlash: false, tries: 1, tappedAt: T0 - 5000, ...over });

  it('posts a record for this user and gym, once, with no bar', async () => {
    stored = [leftover()];
    const { deps, ml } = make();
    ml.resume('u1', 'sst');
    ml.resume('u1', 'sst');
    expect(send(deps)).toHaveLength(1);
    expect(send(deps)[0]!).toEqual([{ clientId: 'old', climbId: 'c9', isFlash: false, isRepeat: false, tappedAt: T0 - 5000, tries: 1 }]);
    expect(state.bar).toBeNull();
    expect(state.localSent.has('c9')).toBe(true);
    await resolveNext(synced());
    expect(stored).toEqual([]);
    expect(deps.onSettled).toHaveBeenCalledWith('w9', 'synced');
    expect(state.bar).toBeNull();
  });

  it.each([{ userId: 'u2' }, { gym: 'katy' }])('leaves a record for someone else alone: %j', (over) => {
    stored = [leftover(over)];
    const { deps, ml } = make();
    ml.resume('u1', 'sst');
    expect(send(deps)).toHaveLength(0);
    expect(stored).toHaveLength(1);
  });

  it("does not repost this session's own held send when resumed", () => {
    const { deps, ml } = make();
    ml.logSend(climb, false);
    expect(stored[0]?.clientId).toBe('id-1');
    ml.resume('u1', 'sst');
    expect(send(deps)).toHaveLength(0);
  });

  it('the storage key is the one heldSend owns', () => {
    expect(HELD_KEY).toBe('vekt.heldSend');
  });
});

describe('createMapLog: tries and notes', () => {
  it('logTry queues a try and shows the new count, hidden after UNDO_MS', async () => {
    tries.c1 = 2;
    const { deps, ml } = make();
    ml.logTry(climb);
    expect(deps.mutateTry).toHaveBeenCalledWith('c1', 1, expect.any(Function));
    expect(state.bar).toEqual({ kind: 'try', climb, tries: 3 });
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(state.bar).toBeNull();
  });

  it('undo on a try bar takes the try back', () => {
    const { deps, ml } = make();
    ml.logTry(climb);
    ml.undo();
    expect(deps.mutateTry).toHaveBeenLastCalledWith('c1', -1);
    expect(state.bar).toBeNull();
  });

  it.each([['sent', () => sent.add('c1')], ['localSent', null]])('logTry on a climb already %s queues nothing and says so', (_n, prep) => {
    prep?.();
    const { deps, ml } = make();
    if (!prep) ml.logSend(climb, false);
    ml.logTry(climb);
    expect(deps.mutateTry).not.toHaveBeenCalled();
    expect(state.bar).toMatchObject({ kind: 'note', text: 'Already sent. A try only counts before the send.' });
  });

  it('a TrySentError from the queue shows the same note', () => {
    const { deps, ml } = make();
    ml.logTry(climb);
    tryCall(deps)(new TrySentError());
    expect(state.bar).toMatchObject({ kind: 'note', text: 'Already sent. A try only counts before the send.' });
  });

  it('any other try error leaves the bar alone', () => {
    const { deps, ml } = make();
    ml.logTry(climb);
    tryCall(deps)(new Error('x'));
    expect(state.bar).toMatchObject({ kind: 'try' });
  });

  it('signed out shows the sign-in note and stores nothing', () => {
    const { deps, ml } = make({ userId: null, signedIn: false });
    ml.logSend(climb, false);
    expect(state.bar).toMatchObject({ kind: 'note', text: 'Sign in to log climbs', link: { to: '/onboarding', label: 'Sign in' } });
    ml.logTry(climb);
    expect(state.bar).toMatchObject({ kind: 'note', text: 'Sign in to log climbs' });
    expect(stored).toEqual([]);
    expect(deps.mutateTry).not.toHaveBeenCalled();
  });

  it('an unfinished profile shows the finish-profile note', () => {
    const { ml } = make({ userId: null, signedIn: true });
    ml.logSend(climb, false);
    expect(state.bar).toMatchObject({ kind: 'note', text: 'Finish your profile to log climbs', link: { to: '/onboarding', label: 'Finish profile' } });
  });

  it('warm asks for the position only with the game on and a user', () => {
    const a = make({ gameOn: true });
    a.ml.warm();
    expect(a.deps.getFix).toHaveBeenCalledTimes(1);
    const b = make({ gameOn: false });
    b.ml.warm();
    expect(b.deps.getFix).not.toHaveBeenCalled();
    const c = make({ gameOn: true, userId: null });
    c.ml.warm();
    expect(c.deps.getFix).not.toHaveBeenCalled();
  });
});

describe('createMapLog: review fixes', () => {
  const leftover = (over: Partial<HeldSend> = {}): HeldSend => ({ userId: 'u1', gym: 'sst', clientId: 'old', climbId: 'c9', wallId: 'w9', wallName: 'Pearl', grade: 'V2', isFlash: false, tries: 1, tappedAt: T0 - 5000, ...over });

  it('a note bar hides after NOTICE_MS', async () => {
    const { ml } = make({ userId: null, signedIn: false });
    ml.logSend(climb, false);
    expect(state.bar).toMatchObject({ kind: 'note' });
    await vi.advanceTimersByTimeAsync(NOTICE_MS - 1);
    expect(state.bar).toMatchObject({ kind: 'note' });
    await vi.advanceTimersByTimeAsync(1);
    expect(state.bar).toBeNull();
  });

  describe('a held send when the gym or player changes', () => {
    it.each([['gym', { gym: 'memorial' }]])('handOff posts it for its own %s through the log it was given, with no bar', async (_n, change) => {
      const { deps, ml } = make();
      const oldLog = vi.fn((_sends: unknown[]) => new Promise<LogOutcome>((res) => resolvers.push(res)));
      ml.logSend(climb, false);
      Object.assign(deps, change);
      ml.handOff('sst', 'u1', oldLog);
      expect(oldLog).toHaveBeenCalledTimes(1);
      expect(oldLog.mock.calls[0]![0]).toEqual([{ clientId: 'id-1', climbId: 'c1', isFlash: false, isRepeat: false, tappedAt: T0 }]);
      expect(deps.log).not.toHaveBeenCalled();
      expect(state.bar).toBeNull();
      await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
      expect(oldLog).toHaveBeenCalledTimes(1);
      await resolveNext(synced());
      expect(stored).toEqual([]);
      expect(state.bar).toBeNull();
      expect(deps.onOutcome).not.toHaveBeenCalled();
    });

    it('a gym change with the same player posts through the old gym log; a player change posts nothing and keeps the record', async () => {
      const gym = make();
      const oldLog = vi.fn((_sends: unknown[]) => new Promise<LogOutcome>((res) => resolvers.push(res)));
      gym.ml.logSend(climb, false);
      Object.assign(gym.deps, { gym: 'memorial' });
      gym.ml.handOff('sst', 'u1', oldLog);
      expect(oldLog).toHaveBeenCalledTimes(1);

      stored = [];
      const who = make();
      const whoLog = vi.fn((_sends: unknown[]) => new Promise<LogOutcome>((res) => resolvers.push(res)));
      who.ml.logSend(climb, false);
      Object.assign(who.deps, { userId: 'u2' });
      who.ml.handOff('sst', 'u1', whoLog);
      Object.assign(who.deps, { userId: null });
      who.ml.handOff('sst', 'u1', whoLog);
      await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
      who.ml.dispose();
      expect(whoLog).not.toHaveBeenCalled();
      expect(who.deps.log).not.toHaveBeenCalled();
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({ userId: 'u1', gym: 'sst', climbId: 'c1' });
    });

    it('handOff leaves a send held for another gym or player alone', () => {
      const { deps, ml } = make();
      const oldLog = vi.fn();
      ml.logSend(climb, false);
      ml.handOff('memorial', 'u1', oldLog);
      ml.handOff('sst', 'u2', oldLog);
      expect(oldLog).not.toHaveBeenCalled();
      expect(state.bar).toMatchObject({ phase: 'held' });
      expect(deps.log).not.toHaveBeenCalled();
    });
  });

  describe('a leftover send that fails on resume', () => {
    it('stays stored so the next resume retries it', async () => {
      stored = [leftover()];
      const { ml } = make();
      ml.resume('u1', 'sst');
      await resolveNext({ status: 'failed' });
      expect(stored.map((r) => r.clientId)).toEqual(['old']);
      expect(state.localSent.has('c9')).toBe(false);
    });

    it.each([['queued', { status: 'queued' } as LogOutcome], ['synced', synced()]])('a %s answer still clears it', async (_n, outcome) => {
      stored = [leftover()];
      const { ml } = make();
      ml.resume('u1', 'sst');
      await resolveNext(outcome);
      expect(stored).toEqual([]);
    });

    it('a failed send that showed a bar is still cleared', async () => {
      const { ml } = make();
      ml.logSend(climb, false);
      await vi.advanceTimersByTimeAsync(UNDO_MS);
      await resolveNext({ status: 'failed' });
      expect(stored).toEqual([]);
    });
  });

  describe('a late refused try', () => {
    it('is shown once the bar that was up hides', async () => {
      const { deps, ml } = make();
      ml.logTry(climb);
      ml.logSend({ ...climb, id: 'c2' }, false);
      tryCall(deps)(new TrySentError());
      expect(state.bar).toMatchObject({ kind: 'send', phase: 'held' });
      await vi.advanceTimersByTimeAsync(UNDO_MS);
      await resolveNext(synced());
      expect(state.bar).toMatchObject({ kind: 'send', phase: 'saved' });
      await vi.advanceTimersByTimeAsync(RESULT_MS);
      expect(state.bar).toMatchObject({ kind: 'note', text: 'Already sent. A try only counts before the send.' });
      await vi.advanceTimersByTimeAsync(NOTICE_MS);
      expect(state.bar).toBeNull();
    });

    it('is shown at once when no bar is up', () => {
      const { deps, ml } = make();
      ml.logTry(climb);
      ml.undo();
      tryCall(deps)(new TrySentError());
      expect(state.bar).toMatchObject({ kind: 'note' });
    });

    it('is shown after Undo takes a held send away', () => {
      const { deps, ml } = make();
      ml.logTry(climb);
      ml.logSend({ ...climb, id: 'c2' }, false);
      tryCall(deps)(new TrySentError());
      ml.undo();
      expect(state.bar).toMatchObject({ kind: 'note', text: 'Already sent. A try only counts before the send.' });
    });
  });

  describe('after dispose', () => {
    it.each([['failed', false], ['saved', true]])('a send that answers %s after dispose: its record is %s', async (_n, cleared) => {
      const { ml } = make();
      ml.logSend(climb, false);
      await vi.advanceTimersByTimeAsync(UNDO_MS);
      ml.dispose();
      await resolveNext(cleared ? synced() : { status: 'failed' });
      expect(stored).toHaveLength(cleared ? 0 : 1);
    });

    it('a late refused try note does not survive a hand-off to another gym', () => {
      const { deps, ml } = make();
      ml.logTry(climb);
      ml.logSend({ ...climb, id: 'c2' }, false);
      tryCall(deps)(new TrySentError());
      Object.assign(deps, { gym: 'memorial' });
      ml.handOff('sst', 'u1', vi.fn(() => new Promise<LogOutcome>(() => {})));
      expect(state.bar).toBeNull();
    });

    it('an in-flight post publishes nothing and starts no timer, but still clears its record', async () => {
      const { deps, ml } = make();
      ml.logSend(climb, false);
      await vi.advanceTimersByTimeAsync(UNDO_MS);
      const seen = state;
      ml.dispose();
      await resolveNext(synced());
      expect(stored).toEqual([]);
      expect(deps.invalidate).toHaveBeenCalled();
      expect(state).toBe(seen);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('a send held at dispose posts without publishing', async () => {
      const { deps, ml } = make();
      ml.logSend(climb, false);
      const seen = state;
      ml.dispose();
      expect(send(deps)).toHaveLength(1);
      expect(state).toBe(seen);
    });

    it('revive lets the same controller work again (a StrictMode remount)', async () => {
      const { ml } = make();
      ml.dispose();
      ml.revive();
      ml.logTry(climb);
      expect(state.bar).toMatchObject({ kind: 'try' });
      await vi.advanceTimersByTimeAsync(UNDO_MS);
      expect(state.bar).toBeNull();
    });
  });
});
