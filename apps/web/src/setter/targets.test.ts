import { describe, expect, it } from 'vitest';
import type { SetterDay } from '@vekt/shared';
import { defaultWeeks, expectedOf, labelLift, spreadOf, standingNow, standingOf, targetsFor, targetsOf } from './targets';

describe('targetsOf', () => {
  it('keeps positive weights, clamped to 99', () => {
    expect(targetsOf({ '3': 4, '4': 0, '5': 120, '6': 2.6 })).toEqual({ '3': 4, '5': 99, '6': 3 });
  });
  it('is null when nothing is above zero', () => {
    expect(targetsOf({})).toBeNull();
    expect(targetsOf({ '2': 0 })).toBeNull();
  });
});

describe('targetsFor', () => {
  const gym = { '3': 1 };
  it('uses the wall own spread when it has weight, else the gym', () => {
    expect(targetsFor({ '5': 2 }, gym)).toEqual({ '5': 2 });
    expect(targetsFor(null, gym)).toEqual(gym);
    expect(targetsFor({ '5': 0 }, gym)).toEqual(gym);
    expect(targetsFor(null, null)).toBeNull();
    expect(targetsFor(null, { '1': 0 })).toBeNull();
  });
});

describe('expectedOf', () => {
  it('scales to the graded climbs and ignores no-grade ones', () => {
    expect(expectedOf({ '3': 1, '4': 1 }, { '3': 5, '4': 5, none: 4 })).toEqual({ '3': 5, '4': 5 });
  });
  it('is null with no targets or an empty plan', () => {
    expect(expectedOf(null, { '3': 5 })).toBeNull();
    expect(expectedOf({ '3': 1 }, {})).toBeNull();
    expect(expectedOf({ '3': 1 }, { none: 3 })).toBeNull();
  });
});

describe('labelLift', () => {
  it('leaves the count on its bar when the target tick is inside the bar or there is none', () => {
    expect(labelLift(30, 20)).toBe(0);
    expect(labelLift(30, 30)).toBe(0);
    expect(labelLift(30, null)).toBe(0);
  });
  it('lifts the count clear above a tick that stands over the bar', () => {
    expect(labelLift(10, 25)).toBe(17);
    expect(labelLift(2, 6)).toBe(6);
  });
});

describe('defaultWeeks', () => {
  it('takes whole weeks from 1 to 520', () => {
    expect(defaultWeeks('8')).toBe(8);
    expect(defaultWeeks(' 520 ')).toBe(520);
    expect(defaultWeeks('1')).toBe(1);
  });
  it('refuses anything else', () => {
    for (const bad of ['', '0', '521', '2.5', 'six', '-3']) expect(defaultWeeks(bad)).toBeNull();
  });
});

describe('standingOf', () => {
  const live = (...grades: (number | null)[]) => grades.map((grade, i) => ({ id: `c${i}`, colorId: null, grade }));
  const day = { walls: [{ id: 'a', live: live(3, 3, 4, null) }, { id: 'b', live: live(5) }, { id: 'rope', live: live(6, 7) }] } as unknown as Pick<SetterDay, 'walls'>;
  it('counts the boulder walls’ live climbs by grade and skips no-grade climbs', () => {
    expect(standingOf(day, (id) => (id === 'rope' ? 'rope' : 'boulder'))).toEqual({ '3': 2, '4': 1, '5': 1 });
  });
  it('is empty when nothing is up', () => {
    expect(standingOf({ walls: [] } as unknown as Pick<SetterDay, 'walls'>, () => 'boulder')).toEqual({});
  });
});

describe('spreadOf', () => {
  it('uses the standing counts as weights, capped at 99', () => {
    expect(spreadOf({ '2': 5, '4': 140, '6': 99 })).toEqual({ '2': 5, '4': 99, '6': 99 });
  });
});

describe('standingNow', () => {
  const day = { walls: [{ id: 'a', live: [{ id: 'c', colorId: null, grade: 3 }] }, { id: 'rope', live: [{ id: 'r', colorId: null, grade: 6 }] }] } as unknown as Pick<SetterDay, 'walls'>;
  const ropes = { walls: [{ id: 'rope', kind: 'rope' }] } as never;
  const ok = { runByVekt: true, failed: false, day, ropes: { isPending: false, isError: false, data: ropes } };
  it('counts boulder walls once the ropes read is in', () => {
    expect(standingNow(ok)).toEqual({ '3': 1 });
  });
  it('waits while the ropes read is pending', () => {
    expect(standingNow({ ...ok, ropes: { isPending: true, isError: false, data: undefined } })).toBeNull();
  });
  it('fails when the ropes read errors, so rope climbs never count as boulders', () => {
    expect(standingNow({ ...ok, ropes: { isPending: false, isError: true, data: undefined } })).toBe('failed');
  });
  it('fails when the day read fails, and says plastic for a Plastic-run gym', () => {
    expect(standingNow({ ...ok, failed: true })).toBe('failed');
    expect(standingNow({ ...ok, runByVekt: false })).toBe('plastic');
  });
});
