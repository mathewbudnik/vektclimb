// progressOf: pyramid, personal bests, week run. Pure; no database.
import { describe, expect, it } from 'vitest';
import { progressOf, type ProgressRow } from '../src/progress';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 26, 18); // Thu 26 Nov 12:00 Chicago; this week's Monday is 2026-11-23
const TZ = 'America/Chicago';
const MONDAY = Date.UTC(2026, 10, 23, 18);
let seq = 0;

const row = (at: number, grade: number | null, o: Partial<ProgressRow> = {}): ProgressRow => {
  const n = ++seq;
  return { id: `a${String(n).padStart(3, '0')}`, at, climbId: `c${n}`, flash: false, repeat: false, grade, slug: 'sst', tz: TZ, ...o };
};
const weeksBack = (k: number, h = 0) => MONDAY - k * 7 * DAY + h * HOUR;

describe('progressOf', () => {
  it('is all empty with no rows', () => {
    const p = progressOf([], NOW, TZ);
    const none = { sends: 0, flashes: 0, hardest: null, rows: [] };
    expect(p.pyramid).toEqual({ d30: none, d90: none, all: none });
    expect(p.bests).toEqual({ hardestSend: null, hardestFlash: null, sessionSends: null, weekRun: null });
    expect(p.currentRun).toBe(0);
  });

  describe('pyramid', () => {
    it('lists every grade from the hardest down to V0, splits flashes, ignores repeats and ungraded', () => {
      const p = progressOf(
        [row(NOW - HOUR, 3, { flash: true }), row(NOW - 2 * HOUR, 3), row(NOW - 3 * HOUR, 1), row(NOW - 4 * HOUR, 5, { repeat: true }), row(NOW - 5 * HOUR, null)],
        NOW, TZ,
      );
      expect(p.pyramid.all).toEqual({
        sends: 3, flashes: 1, hardest: 3,
        rows: [{ grade: 3, sends: 2, flashes: 1 }, { grade: 2, sends: 0, flashes: 0 }, { grade: 1, sends: 1, flashes: 0 }, { grade: 0, sends: 0, flashes: 0 }],
      });
    });
    it('d30 leaves out a 40-day-old send, d90 and all keep it', () => {
      const p = progressOf([row(NOW - 40 * DAY, 6), row(NOW - DAY, 2)], NOW, TZ);
      expect(p.pyramid.d30.hardest).toBe(2);
      expect(p.pyramid.d90.hardest).toBe(6);
      expect(p.pyramid.all.sends).toBe(2);
    });
    it('adds imported climbs to the pyramid windows only, never to bests or runs', () => {
      const imported = [{ at: NOW - 40 * DAY, grade: 8, flash: false }, { at: NOW - DAY, grade: 4, flash: true }];
      const rows = [row(NOW - HOUR, 3)];
      const p = progressOf(rows, NOW, TZ, imported);
      expect(p.pyramid.all).toMatchObject({ sends: 3, flashes: 1, hardest: 8 });
      expect(p.pyramid.d30).toMatchObject({ sends: 2, hardest: 4 });
      expect(p.pyramid.d90.sends).toBe(3);
      const without = progressOf(rows, NOW, TZ);
      expect(p.bests.hardestSend?.value).toBe(3);
      expect({ ...p, pyramid: null }).toEqual({ ...without, pyramid: null });
    });
    it('counts a climb once even if two non-repeat rows exist', () => {
      const p = progressOf([row(NOW - 2 * HOUR, 2, { climbId: 'same' }), row(NOW - HOUR, 2, { climbId: 'same' })], NOW, TZ);
      expect(p.pyramid.all.sends).toBe(1);
    });
  });

  describe('hardest send and flash', () => {
    it('the holder is the first to reach the hardest grade; ties never take it', () => {
      const a = row(NOW - 3 * DAY, 2);
      const b = row(NOW - 2 * DAY, 5);
      const c = row(NOW - DAY, 5);
      const { hardestSend } = progressOf([c, a, b], NOW, TZ).bests;
      expect(hardestSend).toMatchObject({ value: 5, previous: 2, ascentId: b.id, at: b.at, gym: 'sst', day: '2026-11-24' });
    });
    it('hardest flash looks only at flashes, previous null for the first', () => {
      const f = row(NOW - DAY, 3, { flash: true });
      const { hardestFlash, hardestSend } = progressOf([row(NOW - 2 * DAY, 6), f], NOW, TZ).bests;
      expect(hardestFlash).toMatchObject({ value: 3, previous: null, ascentId: f.id });
      expect(hardestSend?.value).toBe(6);
    });
    it('ungraded and repeat sends are not bests', () => {
      const { hardestSend } = progressOf([row(NOW - DAY, null), row(NOW - HOUR, 7, { repeat: true })], NOW, TZ).bests;
      expect(hardestSend).toBeNull();
    });
  });

  describe('most sends in a session', () => {
    const session = (day: number, n: number, o: Partial<ProgressRow> = {}) => Array.from({ length: n }, (_, i) => row(day + i * HOUR, 1, o));
    it('a bigger session beats a smaller one; the ascent is the one that first passed the old best', () => {
      const s1 = session(NOW - 5 * DAY, 2);
      const s2 = session(NOW - 3 * DAY, 3);
      const { sessionSends } = progressOf([...s1, ...s2], NOW, TZ).bests;
      expect(sessionSends).toMatchObject({ value: 3, previous: 2, ascentId: s2[2]!.id, day: '2026-11-23' });
    });
    it('a later session of the same size does not take it', () => {
      const s1 = session(NOW - 5 * DAY, 2);
      const s2 = session(NOW - 3 * DAY, 3);
      const s3 = session(NOW - DAY, 3);
      const { sessionSends } = progressOf([...s1, ...s2, ...s3], NOW, TZ).bests;
      expect(sessionSends?.ascentId).toBe(s2[2]!.id);
      expect(sessionSends?.previous).toBe(2);
    });
    it('the first session has no previous and its first ascent', () => {
      const s = session(NOW - DAY, 2);
      expect(progressOf(s, NOW, TZ).bests.sessionSends).toMatchObject({ value: 2, previous: null, ascentId: s[0]!.id });
    });
    it('the same local day at two gyms is two sessions', () => {
      const rows = [...session(NOW - 5 * HOUR, 2), ...session(NOW - 3 * HOUR, 2, { slug: 'memorial' })];
      expect(progressOf(rows, NOW, TZ).bests.sessionSends?.value).toBe(2);
    });
    it('23:30 and 00:30 Chicago are two days', () => {
      const late = row(Date.UTC(2026, 10, 25, 5, 30), 1); // 23:30 on the 24th
      const early = row(Date.UTC(2026, 10, 25, 6, 30), 1); // 00:30 on the 25th
      expect(progressOf([late, early], NOW, TZ).bests.sessionSends?.value).toBe(1);
    });
  });

  describe('week run', () => {
    it('finds the longest run of consecutive Mondays', () => {
      const rows = [7, 6, 5, 3, 2].map((k) => row(weeksBack(k), 1));
      const { weekRun } = progressOf(rows, NOW, TZ).bests;
      expect(weekRun).toMatchObject({ value: 3, previous: null, from: '2026-10-05', to: '2026-10-19', ascentId: rows[0]!.id, day: '2026-10-05' });
    });
    it('a longer later run beats an earlier one; the ascent is the first of the week that passed it', () => {
      const early = [9, 8].map((k) => row(weeksBack(k), 1));
      const late = [4, 3, 2].map((k) => [row(weeksBack(k), 1), row(weeksBack(k, 1), 1)]);
      const { weekRun } = progressOf([...early, ...late.flat()], NOW, TZ).bests;
      expect(weekRun).toMatchObject({ value: 3, previous: 2, ascentId: late[2]![0]!.id });
    });
    it('currentRun counts through last week when this week is empty', () => {
      expect(progressOf([2, 1].map((k) => row(weeksBack(k), 1)), NOW, TZ).currentRun).toBe(2);
    });
    it('currentRun includes this week, and is 0 after a missed week', () => {
      expect(progressOf([1, 0].map((k) => row(weeksBack(k), 1)), NOW, TZ).currentRun).toBe(2);
      expect(progressOf([3, 2].map((k) => row(weeksBack(k), 1)), NOW, TZ).currentRun).toBe(0);
    });
  });
});
