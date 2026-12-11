// newSetDue: when a published wall's new-set push may go (K15). Pure: no D1.
import { describe, expect, it } from 'vitest';
import { canBeReady, localDayOf, newSetDue } from '../src/push/newSetDue';

const H = 3_600_000;
const CHI = 'America/Chicago';
const LA = 'America/Los_Angeles';
// 2026-11-25 is CST (UTC-6) in Chicago.
const chi = (h: number, m = 0) => Date.UTC(2026, 10, 25, h + 6, m);

describe('newSetDue', () => {
  it('goes at the next full hour after the wall was seen done', () => {
    const startedAt = chi(10);
    expect(newSetDue({ startedAt, setDate: null, readyAt: chi(11, 10), timeZone: CHI })).toEqual({ day: '2026-11-25', due: chi(12) });
    expect(newSetDue({ startedAt, setDate: null, readyAt: chi(12), timeZone: CHI })?.due).toBe(chi(12));
  });

  it('falls back to 18:00 gym time with no ready record', () => {
    expect(newSetDue({ startedAt: chi(10), setDate: null, readyAt: null, timeZone: CHI })?.due).toBe(chi(18));
  });

  it('a wall published after 18:00 goes at the next hour', () => {
    expect(newSetDue({ startedAt: chi(19, 20), setDate: null, readyAt: null, timeZone: CHI })?.due).toBe(chi(20));
  });

  it('the fallback wins when the record came later', () => {
    expect(newSetDue({ startedAt: chi(10), setDate: null, readyAt: chi(18, 40), timeZone: CHI })?.due).toBe(chi(18));
  });

  it('an old set put back up gives no push', () => {
    const startedAt = chi(10);
    expect(newSetDue({ startedAt, setDate: startedAt - 8 * 24 * H, readyAt: null, timeZone: CHI })).toBeNull();
    expect(newSetDue({ startedAt, setDate: startedAt - 6 * 24 * H, readyAt: null, timeZone: CHI })).not.toBeNull();
  });

  it('18:00 in Los Angeles is 02:00 UTC the next day', () => {
    const startedAt = Date.UTC(2026, 10, 25, 18); // 10:00 Los Angeles (UTC-8)
    expect(newSetDue({ startedAt, setDate: null, readyAt: null, timeZone: LA })?.due).toBe(Date.UTC(2026, 10, 26, 2));
  });

  it('the publish day is the gym-local date', () => {
    const startedAt = Date.UTC(2026, 10, 26, 7, 30); // 23:30 on the 25th in Los Angeles
    expect(localDayOf(startedAt, LA)).toBe('2026-11-25');
    expect(newSetDue({ startedAt, setDate: null, readyAt: null, timeZone: LA })?.day).toBe('2026-11-25');
  });

  it('still reads 18:00 local on a clock-change day', () => {
    // 2026-11-01: Chicago leaves daylight time at 02:00, so 18:00 is CST (UTC-6).
    const startedAt = Date.UTC(2026, 10, 1, 15); // 09:00 CST
    expect(newSetDue({ startedAt, setDate: null, readyAt: null, timeZone: CHI })?.due).toBe(Date.UTC(2026, 10, 2, 0));
    // 2026-03-08: Chicago enters daylight time, so 18:00 is CDT (UTC-5).
    expect(newSetDue({ startedAt: Date.UTC(2026, 2, 8, 15), setDate: null, readyAt: null, timeZone: CHI })?.due).toBe(Date.UTC(2026, 2, 8, 23));
  });
});

describe('not new', () => {
  it('a set dated after its publish day waits and never falls back to 18:00 today', () => {
    expect(newSetDue({ startedAt: chi(10), setDate: chi(10) + 24 * H, readyAt: null, timeZone: CHI })).toBeNull();
    expect(canBeReady({ startedAt: chi(10), setDate: chi(10) + 24 * H, pending: 0, timeZone: CHI })).toBe(false);
  });
  it('a set put back up (dated 1-7 days earlier) gives no push', () => {
    const f = { startedAt: chi(10), setDate: chi(10) - 3 * 24 * H, readyAt: null, timeZone: CHI };
    expect(newSetDue(f)).not.toBeNull();
    expect(newSetDue({ ...f, putBack: true })).toBeNull();
  });
});

describe('a bad time zone', () => {
  it('falls back to Chicago instead of throwing', () => {
    expect(localDayOf(chi(10), 'Not/AZone')).toBe('2026-11-25');
    expect(newSetDue({ startedAt: chi(10), setDate: null, readyAt: null, timeZone: 'Not/AZone' })?.due).toBe(chi(18));
  });
});

describe('canBeReady', () => {
  const base = { startedAt: chi(10), setDate: chi(9), pending: 0, timeZone: CHI };
  it('needs a wall dated on its publish day with nothing held back', () => {
    expect(canBeReady(base)).toBe(true);
    expect(canBeReady({ ...base, setDate: chi(10) - 24 * H })).toBe(false);
    expect(canBeReady({ ...base, pending: 1 })).toBe(false);
  });
  it('a Plastic set is always ready', () => {
    expect(canBeReady({ ...base, setDate: null })).toBe(true);
  });
});
