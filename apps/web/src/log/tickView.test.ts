import type { LogAccepted } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { tickView } from './tickView';

const a = (over: Partial<LogAccepted> = {}): LogAccepted => ({
  clientId: 'c',
  ascentId: 'a',
  points: 100,
  kind: 'at',
  countsForTerritory: true,
  xp: 10,
  ...over,
});
const synced = (accepted: LogAccepted[]) => tickView({ status: 'synced', accepted, rejected: [] }, false);

describe('tickView', () => {
  it('waits, then says counts once synced (no number)', () => {
    expect(tickView(undefined, false)).toEqual({ kind: 'saving' });
    expect(tickView(undefined, true)).toEqual({ kind: 'queued' });
    expect(tickView({ status: 'queued' }, false)).toEqual({ kind: 'queued' });
  });

  it('all counting: the server points and XP', () => {
    expect(synced([a(), a({ points: 120, kind: 'flash' })])).toEqual({ kind: 'synced', climbs: 2, points: 220, xp: 20, note: null });
  });

  it('none counting outside hours: no points, no XP tile, the reason', () => {
    const none = a({ points: 0, countsForTerritory: false, reason: 'outside_hours' });
    expect(synced([none, none])).toEqual({
      kind: 'synced',
      climbs: 2,
      points: null,
      xp: null,
      note: 'Saved to your history. The gym’s closed, so these don’t count for territory.',
    });
  });

  it('held earns nothing yet', () => {
    const v = synced([a({ reason: 'held' })]);
    expect(v).toMatchObject({ points: null, xp: null });
  });

  it('a mix names how many did not count', () => {
    const v = synced([a(), a({ points: 0, countsForTerritory: false, reason: 'unverified' })]);
    expect(v).toMatchObject({ points: 100, xp: 20, note: '1 of 2 didn’t count for territory: your phone didn’t confirm you’re at the gym.' });
  });

  it('no XP shown when the server did not say', () => {
    expect(synced([a({ xp: undefined })])).toMatchObject({ points: 100, xp: null });
  });
});
