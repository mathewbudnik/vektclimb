import { describe, expect, it } from 'vitest';
import { DEFAULT_LEAGUE, closeGroup, countdown, dealGroups, moves, rank, weekOf } from '../src';

describe('league', () => {
  it('weekOf starts at gym-local Monday midnight', () => {
    const w = weekOf(Date.UTC(2026, 10, 18, 18), 'America/Chicago'); // Wed 18 Nov, 12:00 CST
    expect(w.start).toBe(Date.UTC(2026, 10, 16, 6)); // Mon 16 Nov 00:00 CST
    expect(w.endsAt).toBe(Date.UTC(2026, 10, 23, 6));
  });

  it('weekOf spans 169 hours across the November DST change', () => {
    const w = weekOf(Date.UTC(2026, 10, 3, 18), 'America/Chicago'); // DST ends Sun 1 Nov 2026
    expect(w.start).toBe(Date.UTC(2026, 10, 2, 6));
    expect((w.endsAt - w.start) / 3_600_000).toBe(168);
    const before = weekOf(Date.UTC(2026, 9, 28, 18), 'America/Chicago');
    expect((before.endsAt - before.start) / 3_600_000).toBe(169);
  });

  it.each([
    [30, 0, 20, 0], [30, 1, 15, 5], [30, 2, 15, 5], [30, 3, 10, 5], [30, 4, 10, 5],
    [30, 5, 7, 5], [30, 6, 6, 5], [30, 7, 5, 5], [30, 8, 0, 5],
    [12, 2, 6, 2], [5, 1, 1, 0], [2, 2, 1, 0], [1, 0, 0, 0],
  ])('moves(%i players, floor %i) = up %i, down %i', (n, floor, up, down) => {
    expect(moves(n, floor, DEFAULT_LEAGUE)).toEqual({ up, down });
  });

  it('nine floors, Bronze to Alphane', () =>
    expect(DEFAULT_LEAGUE.floors).toEqual(['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Spectre', 'Jade', 'Sleepwalker', 'Alphane']));
  it('a full group of 30 drops 5', () => expect(moves(30, 3, DEFAULT_LEAGUE).down).toBe(5));
  it('a group of 12 drops 2', () => expect(moves(12, 3, DEFAULT_LEAGUE).down).toBe(2));
  it('a group of 5 drops nobody', () => expect(moves(5, 3, DEFAULT_LEAGUE).down).toBe(0));
  it('nobody drops out of Bronze', () => expect(moves(30, 0, DEFAULT_LEAGUE).down).toBe(0));

  it('closeGroup promotes nobody with 0 veks', () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ userId: `u${i}`, veks: 0, reachedAt: Infinity }));
    const out = closeGroup(rows, 1, DEFAULT_LEAGUE);
    expect(out.filter((r) => r.result === 'up')).toHaveLength(0);
    expect(out.filter((r) => r.result === 'down')).toHaveLength(1);
  });

  it('closeGroup moves the top up a floor and the bottom down', () => {
    const rows = [60, 50, 40, 30, 20, 10, 5, 0].map((v, i) => ({ userId: `u${i}`, veks: v, reachedAt: i }));
    const out = closeGroup(rows, 1, DEFAULT_LEAGUE);
    expect(out.map((r) => r.result)).toEqual(['up', 'up', 'up', 'up', 'stay', 'stay', 'stay', 'down']);
    expect(out.map((r) => r.nextFloor)).toEqual([2, 2, 2, 2, 1, 1, 1, 0]);
    expect(out[0]).toMatchObject({ userId: 'u0', rank: 1, veks: 60 });
  });

  it('rank breaks ties by who reached the total first', () => {
    const r = rank([{ userId: 'a', veks: 20, reachedAt: 9 }, { userId: 'b', veks: 20, reachedAt: 5 }]);
    expect(r.map((x) => x.userId)).toEqual(['b', 'a']);
  });

  it('dealGroups is stable for a seed and keeps groups within one of each other', () => {
    const ids = Array.from({ length: 61 }, (_, i) => `u${i}`);
    const g = dealGroups(ids, 30, 'sst:2026-11-16');
    expect(g).toEqual(dealGroups(ids, 30, 'sst:2026-11-16'));
    expect(g.map((x) => x.length).sort()).toEqual([20, 20, 21]);
    expect(g.flat().sort()).toEqual([...ids].sort());
  });

  it.each([[50 * 3.6e6, '2 days left'], [30 * 3.6e6, '1 day left'], [10.2 * 3.6e6, '11 hours left'], [3 * 3.6e6, 'Ends tonight']])(
    'countdown(%d) = %s', (ms, s) => expect(countdown(ms)).toBe(s));
});
