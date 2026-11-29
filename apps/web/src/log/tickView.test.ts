import type { LogAccepted } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { showsBountyClimb, showsTakeLine, tickView } from './tickView';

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

  it('none counting outside hours: no points, the XP the server paid, the reason', () => {
    const none = a({ points: 0, countsForTerritory: false, reason: 'outside_hours' });
    expect(synced([none, none])).toEqual({
      kind: 'synced',
      climbs: 2,
      points: null,
      xp: 20,
      note: 'Saved. The gym’s closed, so these don’t count for territory.',
    });
  });

  it('held earns no points yet, but its XP is paid', () => {
    const v = synced([a({ reason: 'held' })]);
    expect(v).toMatchObject({ points: null, xp: 10 });
  });

  it('unverified: the XP still shows, and the note says how to make the next ones count', () => {
    const v = synced([a({ points: 0, countsForTerritory: false, reason: 'unverified' }), a({ points: 0, countsForTerritory: false, reason: 'unverified' })]);
    expect(v).toMatchObject({
      points: null,
      xp: 20,
      note: 'Saved. Your phone didn’t confirm you’re at the gym, so these don’t count for territory. To take territory, allow location for VEKT and log from inside the gym.',
    });
  });

  it('a repeat pays no XP, so no XP tile', () => {
    expect(synced([a({ points: 0, countsForTerritory: false, xp: 0 })])).toMatchObject({ points: null, xp: null });
  });

  it('a mix names how many did not count', () => {
    const v = synced([a(), a({ points: 0, countsForTerritory: false, reason: 'unverified' })]);
    expect(v).toMatchObject({ points: 100, xp: 20, note: '1 of 2 didn’t count for territory: your phone didn’t confirm you’re at the gym. To take territory, allow location for VEKT and log from inside the gym.' });
  });

  it('no XP shown when the server did not say', () => {
    expect(synced([a({ xp: undefined })])).toMatchObject({ points: 100, xp: null });
  });
});

describe('showsTakeLine', () => {
  it('shows while saving and when the server counted a send', () => {
    expect(showsTakeLine(tickView(undefined, false))).toBe(true);
    expect(showsTakeLine(synced([a()]))).toBe(true);
    expect(showsTakeLine(synced([a(), a({ countsForTerritory: false, reason: 'unverified', points: 0 })]))).toBe(true);
  });
  it('hides when nothing counted: closed hours, unverified, repeat, held', () => {
    for (const reason of ['outside_hours', 'unverified', 'held'] as const) {
      expect(showsTakeLine(synced([a({ countsForTerritory: false, reason, points: 0 })]))).toBe(false);
    }
    expect(showsTakeLine(synced([a({ countsForTerritory: false, points: 0 })]))).toBe(false);
  });
  it('hides while queued (offline, or no answer in time) and when failed', () => {
    expect(showsTakeLine(tickView({ status: 'queued' }, false))).toBe(false);
    expect(showsTakeLine(tickView(undefined, true))).toBe(false);
    expect(showsTakeLine(tickView({ status: 'failed' }, false))).toBe(false);
  });
});

describe('the bounty beat', () => {
  const answer = (accepted: LogAccepted[], bounties?: { bountyId: string; clientId: string; kind: 'full' | 'share'; xp: number; sealed: boolean }[]) =>
    tickView({ status: 'synced', accepted, rejected: [], bounties }, false, ['c']);

  it('carries what the server paid, and nothing before it answers', () => {
    expect(tickView(undefined, false)).not.toHaveProperty('bounties');
    expect(tickView({ status: 'queued' }, false)).not.toHaveProperty('bounties');
    const v = answer([a({ clientId: 'c' })], [{ bountyId: 'b', clientId: 'c', kind: 'full', xp: 50, sealed: false }]);
    expect(v).toMatchObject({ kind: 'synced', bounties: [{ kind: 'full', xp: 50, sealed: false }] });
  });
  it('the XP total includes the bounty XP, so the tile matches "Bounty! +25"', () => {
    const v = answer([a({ clientId: 'c', xp: 10 })], [{ bountyId: 'b', clientId: 'c', kind: 'full', xp: 25, sealed: true }]);
    expect(v).toMatchObject({ xp: 35, bounties: [{ kind: 'full', xp: 25, sealed: true }] });
    expect(answer([a({ clientId: 'c', xp: 10 })])).toMatchObject({ xp: 10 });
  });
  it('an answer without bounties has none', () => {
    expect(answer([a({ clientId: 'c' })])).not.toHaveProperty('bounties');
  });
  it('a sealed full reward keeps its flag so the reveal can count up', () => {
    const v = answer([a({ clientId: 'c' })], [{ bountyId: 'b', clientId: 'c', kind: 'full', xp: 100, sealed: true }]);
    expect(v).toMatchObject({ bounties: [{ kind: 'full', xp: 100, sealed: true }] });
  });
  it('First ascent: a first-ascent-open send the server counted', () => {
    expect(answer([a({ clientId: 'c' })])).toMatchObject({ firstAscent: true });
    expect(answer([a({ clientId: 'other' })])).not.toHaveProperty('firstAscent');
    expect(answer([a({ clientId: 'c', countsForTerritory: false, reason: 'unverified', points: 0 })])).not.toHaveProperty('firstAscent');
    expect(answer([a({ clientId: 'c', reason: 'held' })])).not.toHaveProperty('firstAscent');
  });
  it('"Bounty climb" shows only while there is no answer', () => {
    expect(showsBountyClimb(tickView(undefined, false))).toBe(true);
    expect(showsBountyClimb(tickView(undefined, true))).toBe(true);
    expect(showsBountyClimb(tickView({ status: 'queued' }, false))).toBe(true);
    expect(showsBountyClimb(answer([a()]))).toBe(false);
    expect(showsBountyClimb(tickView({ status: 'failed' }, false))).toBe(false);
  });
});
