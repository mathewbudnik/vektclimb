import type { PlayerSession } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { EMPTY_LEDGER, dueWorkouts, heartWindow, syncIdOf, windowOf, type Ledger } from './rules';

const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = Date.UTC(2026, 11, 6, 22);
const USER = 'u1';

const session = (o: Partial<PlayerSession> = {}): PlayerSession => ({
  gym: 'sst', day: '2026-12-06', start: NOW - 4 * HOUR, end: NOW - 2 * HOUR, sends: 5, flashes: 1, scored: 5, xp: 0, walls: [], climbs: [], ...o,
});
const on = (o: Partial<Ledger> = {}): Ledger => ({ ...EMPTY_LEDGER, on: true, since: NOW - HOUR, ...o });

describe('windowOf', () => {
  it('widens the sends to the check-in window', () => {
    expect(windowOf({ start: 100, end: 200, seenFrom: 50, seenTo: 300 })).toEqual({ start: 50, end: 300 });
    expect(windowOf({ start: 100, end: 200, seenFrom: 150, seenTo: 180 })).toEqual({ start: 100, end: 200 });
    expect(windowOf({ start: 100, end: 200 })).toEqual({ start: 100, end: 200 });
  });
});

describe('dueWorkouts', () => {
  it('writes a finished session, version 1, with its sync id', () => {
    expect(dueWorkouts([session()], USER, on(), NOW)).toEqual([
      { syncId: 'vekt:u1:sst:2026-12-06', gym: 'sst', start: NOW - 4 * HOUR, end: NOW - 2 * HOUR, version: 1 },
    ]);
    expect(syncIdOf(USER, 'sst', '2026-12-06')).toBe('vekt:u1:sst:2026-12-06');
  });

  it('writes nothing while switched off', () => {
    expect(dueWorkouts([session()], USER, { ...on(), on: false }, NOW)).toEqual([]);
  });

  it('skips a one-send day with no check-in (under 10 minutes)', () => {
    expect(dueWorkouts([session({ start: NOW - 3 * HOUR, end: NOW - 3 * HOUR, sends: 1 })], USER, on(), NOW)).toEqual([]);
    expect(dueWorkouts([session({ start: NOW - 3 * HOUR, end: NOW - 3 * HOUR + 9 * MIN })], USER, on(), NOW)).toEqual([]);
  });

  it('a one-send day with a long check-in is written over the check-in', () => {
    const s = session({ start: NOW - 3 * HOUR, end: NOW - 3 * HOUR, seenFrom: NOW - 4 * HOUR, seenTo: NOW - 2 * HOUR });
    expect(dueWorkouts([s], USER, on(), NOW).map((d) => [d.start, d.end])).toEqual([[NOW - 4 * HOUR, NOW - 2 * HOUR]]);
  });

  it('waits until 60 minutes after the session ends', () => {
    expect(dueWorkouts([session({ end: NOW - 59 * MIN })], USER, on(), NOW)).toEqual([]);
    expect(dueWorkouts([session({ end: NOW - 60 * MIN })], USER, on(), NOW)).toHaveLength(1);
  });

  it('leaves out sessions that ended more than 24 hours before it was turned on', () => {
    const old = session({ day: '2026-12-04', start: NOW - 50 * HOUR, end: NOW - 49 * HOUR });
    const yesterday = session({ day: '2026-12-05', start: NOW - 26 * HOUR, end: NOW - 24 * HOUR });
    expect(dueWorkouts([old, yesterday], USER, on(), NOW).map((d) => d.syncId)).toEqual(['vekt:u1:sst:2026-12-05']);
  });

  it('does not write a session again when its window is unchanged', () => {
    const ledger = on({ written: { 'vekt:u1:sst:2026-12-06': { start: NOW - 4 * HOUR, end: NOW - 2 * HOUR, version: 1 } } });
    expect(dueWorkouts([session()], USER, ledger, NOW)).toEqual([]);
  });

  it('rewrites a session that grew or shrank, with the next version', () => {
    const ledger = on({ written: { 'vekt:u1:sst:2026-12-06': { start: NOW - 4 * HOUR, end: NOW - 3 * HOUR, version: 1 } } });
    expect(dueWorkouts([session()], USER, ledger, NOW)).toEqual([expect.objectContaining({ end: NOW - 2 * HOUR, version: 2 })]);
    const shrunk = session({ end: NOW - 3.5 * HOUR });
    expect(dueWorkouts([shrunk], USER, ledger, NOW)).toEqual([expect.objectContaining({ end: NOW - 3.5 * HOUR, version: 2 })]);
  });
});

describe('heartWindow', () => {
  const detail = { id: 'u1:sst:2026-12-06', startAt: NOW - 3 * HOUR, minutes: null, climbs: [{ at: NOW - 3 * HOUR }, { at: NOW - 2 * HOUR }] };

  it('uses the window written to Health', () => {
    const ledger = on({ written: { 'vekt:u1:sst:2026-12-06': { start: NOW - 5 * HOUR, end: NOW - HOUR, version: 1 } } });
    expect(heartWindow(detail, ledger)).toEqual({ start: NOW - 5 * HOUR, end: NOW - HOUR });
  });

  it('else the page: start, check-in minutes and climb times', () => {
    expect(heartWindow(detail, on())).toEqual({ start: NOW - 3 * HOUR, end: NOW - 2 * HOUR });
    expect(heartWindow({ ...detail, minutes: 150 }, on())).toEqual({ start: NOW - 3 * HOUR, end: NOW - 30 * MIN });
  });

  it('null under 10 minutes', () => {
    expect(heartWindow({ ...detail, climbs: [{ at: NOW - 3 * HOUR }] }, on())).toBeNull();
  });
});
