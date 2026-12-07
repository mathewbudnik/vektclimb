import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_LEDGER, type Ledger } from './rules';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 6, 22);

const { bridge, store } = vi.hoisted(() => ({
  bridge: {
    healthStatus: vi.fn(async () => 'authorized' as string),
    requestHealth: vi.fn(async () => 'authorized' as string),
    saveWorkout: vi.fn(async (_w: unknown) => {}),
    overlappingWorkouts: vi.fn(async (_w: unknown) => [] as { start: number; end: number; syncId?: string }[]),
    deleteWorkout: vi.fn(async (_syncId: string) => {}),
  },
  store: { ledger: null as Ledger | null },
}));
vi.mock('./bridge', () => bridge);
vi.mock('./ledger', () => ({
  readLedger: async () => store.ledger ?? EMPTY_LEDGER,
  writeLedger: async (l: Ledger) => void (store.ledger = l),
}));
vi.mock('../native/platform', () => ({ isNative: () => true, API_BASE: 'https://vektclimb.com' }));

import { setHealthOn, syncHealth } from './sync';

const session = { gym: 'sst', day: '2026-12-06', start: NOW - 4 * HOUR, end: NOW - 2 * HOUR, sends: 4, flashes: 0, scored: 4, xp: 0, walls: [], climbs: [] };
let fetch: ReturnType<typeof vi.fn>;
const answer = (meStatus = 200) =>
  vi.fn(async (url: string) =>
    url === '/api/me'
      ? new Response(JSON.stringify({ id: 'u1' }), { status: meStatus })
      : new Response(JSON.stringify({ sessions: [session], weeks: [] }), { status: 200 }),
  );

beforeEach(() => {
  store.ledger = { ...EMPTY_LEDGER, on: true, since: NOW - HOUR };
  bridge.healthStatus.mockResolvedValue('authorized');
  bridge.requestHealth.mockResolvedValue('authorized');
  bridge.saveWorkout.mockClear();
  bridge.deleteWorkout.mockClear();
  bridge.overlappingWorkouts.mockReset();
  bridge.overlappingWorkouts.mockResolvedValue([]);
  fetch = answer();
  vi.stubGlobal('fetch', fetch);
});

describe('syncHealth', () => {
  it('writes a finished session with the gym name and records it', async () => {
    expect(await syncHealth(NOW)).toBe(1);
    expect(bridge.saveWorkout).toHaveBeenCalledWith(
      expect.objectContaining({ syncId: 'vekt:u1:sst:2026-12-06', version: 1, start: NOW - 4 * HOUR, end: NOW - 2 * HOUR, brand: 'Silver Street' }),
    );
    expect(store.ledger?.written['vekt:u1:sst:2026-12-06']).toEqual({ start: NOW - 4 * HOUR, end: NOW - 2 * HOUR, version: 1 });
    expect(await syncHealth(NOW)).toBe(0);
  });

  it('signed out: writes nothing and does not throw', async () => {
    vi.stubGlobal('fetch', answer(401));
    expect(await syncHealth(NOW)).toBe(0);
    expect(bridge.saveWorkout).not.toHaveBeenCalled();
  });

  it('Health access not allowed: writes nothing and never calls the worker', async () => {
    bridge.healthStatus.mockResolvedValue('denied');
    expect(await syncHealth(NOW)).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('switched off: never calls the worker', async () => {
    store.ledger = { ...EMPTY_LEDGER, on: false };
    expect(await syncHealth(NOW)).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('two runs at once write each session once', async () => {
    const [a, b] = await Promise.all([syncHealth(NOW), syncHealth(NOW)]);
    expect(a + b).toBe(2); // the same shared run answers both
    expect(bridge.saveWorkout).toHaveBeenCalledTimes(1);
  });

  it('a HealthKit error is swallowed', async () => {
    bridge.saveWorkout.mockRejectedValueOnce(new Error('nope'));
    expect(await syncHealth(NOW)).toBe(0);
  });

  it('never sends anything from Health to the worker', async () => {
    await syncHealth(NOW);
    for (const [, init] of fetch.mock.calls as [string, RequestInit | undefined][]) expect(init?.body).toBeUndefined();
  });
});

describe('Watch and other apps win (no double workouts)', () => {
  const ID = 'vekt:u1:sst:2026-12-06';
  const watch = { start: NOW - 4 * HOUR + 60_000, end: NOW - 2 * HOUR - 60_000 };

  it('skips a session that overlaps a climbing workout from another app or the VEKT Watch', async () => {
    bridge.overlappingWorkouts.mockResolvedValue([watch]);
    expect(await syncHealth(NOW)).toBe(0);
    expect(bridge.saveWorkout).not.toHaveBeenCalled();
    expect(store.ledger?.written[ID]).toEqual({ start: NOW - 4 * HOUR, end: NOW - 2 * HOUR, version: 1, skipped: 'watch' });
    expect(await syncHealth(NOW)).toBe(0); // not due again while the window is the same
    expect(bridge.saveWorkout).not.toHaveBeenCalled();
  });

  it("writes over VEKT's own workouts (any account's sync id)", async () => {
    bridge.overlappingWorkouts.mockResolvedValue([{ ...watch, syncId: 'vekt:u2:sst:2026-12-06' }]);
    expect(await syncHealth(NOW)).toBe(1);
  });

  it('retracts its own workout when a Watch workout shows up later', async () => {
    store.ledger = { ...EMPTY_LEDGER, on: true, since: NOW - HOUR, written: { [ID]: { start: NOW - 4 * HOUR, end: NOW - 2 * HOUR, version: 1 } } };
    bridge.overlappingWorkouts.mockResolvedValue([watch, { start: NOW - 4 * HOUR, end: NOW - 2 * HOUR, syncId: ID }]);
    await syncHealth(NOW);
    expect(bridge.deleteWorkout).toHaveBeenCalledWith(ID);
    expect(store.ledger?.written[ID]).toMatchObject({ version: 1, skipped: 'watch' });
    expect(bridge.saveWorkout).not.toHaveBeenCalled();
  });

  it('a failed delete is tried again next run and does not stop new sessions being written', async () => {
    const prev = 'vekt:u1:sst:2026-12-05';
    const yesterday = { start: NOW - 28 * HOUR, end: NOW - 26 * HOUR };
    store.ledger = { ...EMPTY_LEDGER, on: true, since: NOW - 30 * HOUR, written: { [prev]: { ...yesterday, version: 1 } } };
    bridge.overlappingWorkouts.mockImplementation(async (w) => ((w as { start: number }).start === yesterday.start ? [watch] : []));
    bridge.deleteWorkout.mockRejectedValueOnce(new Error('nope'));
    expect(await syncHealth(NOW)).toBe(1);
    expect(store.ledger?.written[prev]?.skipped).toBeUndefined();
    await syncHealth(NOW);
    expect(bridge.deleteWorkout).toHaveBeenCalledTimes(2);
    expect(store.ledger?.written[prev]?.skipped).toBe('watch');
  });

  it('leaves workouts older than 48 hours alone', async () => {
    const old = 'vekt:u1:sst:2026-12-01';
    store.ledger = { ...EMPTY_LEDGER, on: true, since: NOW - HOUR, written: { [old]: { start: NOW - 60 * HOUR, end: NOW - 49 * HOUR, version: 1 } } };
    fetch = answer();
    bridge.overlappingWorkouts.mockResolvedValue([watch]);
    await syncHealth(NOW);
    expect(bridge.deleteWorkout).not.toHaveBeenCalled();
    expect(store.ledger?.written[old]?.skipped).toBeUndefined();
  });
});

describe('setHealthOn', () => {
  it('on: asks HealthKit, keeps the first since, and syncs', async () => {
    store.ledger = { ...EMPTY_LEDGER };
    expect(await setHealthOn(true, NOW)).toBe('authorized');
    expect(bridge.requestHealth).toHaveBeenCalled();
    expect(store.ledger).toMatchObject({ on: true, since: NOW });
    await syncHealth(NOW);
    expect(bridge.saveWorkout).toHaveBeenCalledTimes(1);
    await setHealthOn(false, NOW + HOUR);
    await setHealthOn(true, NOW + 2 * HOUR);
    expect(store.ledger).toMatchObject({ on: true, since: NOW });
  });

  it('denied: stays off', async () => {
    store.ledger = { ...EMPTY_LEDGER };
    bridge.requestHealth.mockResolvedValue('denied');
    expect(await setHealthOn(true, NOW)).toBe('denied');
    expect(store.ledger?.on).toBe(false);
  });
});
