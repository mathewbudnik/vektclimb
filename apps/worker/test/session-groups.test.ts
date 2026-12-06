// groupSessions: one climber's sends at one gym on one gym-local day (shared by You and the feed).
import { describe, expect, it } from 'vitest';
import { groupSessions, type SendRow } from '../src/sessionGroups';

const NOW = Date.UTC(2026, 10, 30, 12);
// America/Chicago is UTC-6 in late November.
const chicago = (day: number, hour: number, minute = 0) => Date.UTC(2026, 10, day, hour + 6, minute);

let seq = 0;
const row = (o: Partial<SendRow> = {}): SendRow => ({
  id: `a${++seq}`, userId: 'u1', at: chicago(25, 12), flash: 0, counts: 1, holdUntil: null, reason: null,
  label: 'V4', color: '#7f0f7e', grade: 4, wall: 'Wall', wallId: 'w1', slug: 'sst', tz: 'America/Chicago', xp: 0, ...o,
});

describe('groupSessions', () => {
  it('splits 23:50 and 00:10 gym time into two days, not UTC days', () => {
    const out = groupSessions([row({ at: chicago(25, 23, 50) }), row({ at: chicago(26, 0, 10) })], { now: NOW, scoredOnly: false });
    expect(out.map((s) => s.day).sort()).toEqual(['2026-11-25', '2026-11-26']);
  });

  it('scoredOnly drops unscored sends and drops a session left empty', () => {
    const rows = [
      row({ counts: 0, at: chicago(24, 10) }),
      row({ holdUntil: NOW + 1000, at: chicago(24, 11) }),
      row({ at: chicago(25, 10) }),
    ];
    const out = groupSessions(rows, { now: NOW, scoredOnly: true });
    expect(out).toHaveLength(1);
    expect(out[0]?.day).toBe('2026-11-25');
    expect(groupSessions(rows, { now: NOW, scoredOnly: false })).toHaveLength(2);
  });

  it('keeps two users on the same day apart', () => {
    const out = groupSessions([row({ userId: 'u1' }), row({ userId: 'u2' })], { now: NOW, scoredOnly: false });
    expect(out.map((s) => s.userId).sort()).toEqual(['u1', 'u2']);
  });

  it('totals a session and carries the extra climb fields', () => {
    const out = groupSessions(
      [row({ at: chicago(25, 10), flash: 1, xp: 5, wall: 'A', wallId: 'wa' }), row({ at: chicago(25, 11), counts: 0, reason: 'stale', xp: 2, wall: 'B', wallId: 'wb' })],
      { now: NOW, scoredOnly: false },
    );
    expect(out).toHaveLength(1);
    const s = out[0]!;
    expect([s.sends, s.flashes, s.scored, s.xp, s.walls]).toEqual([2, 1, 1, 7, ['A', 'B']]);
    expect(s.climbs[0]).toMatchObject({ gradeNum: 4, color: '#7f0f7e', wallId: 'wa', flash: true, scored: true });
  });
});
