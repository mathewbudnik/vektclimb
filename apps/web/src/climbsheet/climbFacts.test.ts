import { describe, expect, it } from 'vitest';
import type { GymPayload } from '@vekt/shared';
import { shownGym } from '../map/model';
import fixture from '../../e2e/fixtures/sst-gym.json';
import { climbStats, colourName, gradeRange, gradeText, otherClimbs, sendsText, setAgo, youStatus } from './climbFacts';

describe('the rating rule (owner 2026-12-14)', () => {
  const stats = (crowd: Parameters<typeof climbStats>[0]['crowd']) => climbStats({ weekSends: 6, you: 'Not yet', crowd });

  it('hides the whole Rating cell, label too, while fewer than 3 people have rated (the server sends null)', () => {
    expect(stats(null).map((s) => s.key)).toEqual(['week', 'you']);
    expect(stats(undefined).map((s) => s.label)).toEqual(['This week', 'You']);
  });

  it('never shows an average from 2 ratings, whatever the answer carries', () => {
    expect(stats({ average: 5, count: 2 }).some((s) => s.key === 'rating')).toBe(false);
  });

  it('shows the average and the count from 3 ratings, for anyone', () => {
    expect(stats({ average: 4, count: 3 }).at(-1)).toEqual({ key: 'rating', label: 'Rating', value: '4.0', rating: { value: 4, count: 3 } });
    expect(stats({ average: 4.2, count: 18 }).at(-1)?.rating).toEqual({ value: 4.2, count: 18 });
  });
});

describe('climbStats', () => {
  it('says this week in sends, and a dash before the counts arrive', () => {
    expect(climbStats({ weekSends: 1, you: 'Sent', crowd: null })[0]?.value).toBe('1 send');
    expect(climbStats({ weekSends: 0, you: 'Sent', crowd: null })[0]?.value).toBe('0 sends');
    expect(climbStats({ weekSends: null, you: 'Sent', crowd: null })[0]?.value).toBe('–');
    expect(sendsText(14)).toBe('14 sends');
  });
});

describe('youStatus', () => {
  it('puts a flash over a send over a project', () => {
    expect(youStatus({ sent: false, flashed: false, project: false })).toBe('Not yet');
    expect(youStatus({ sent: false, flashed: false, project: true })).toBe('Projecting');
    expect(youStatus({ sent: true, flashed: false, project: true })).toBe('Sent');
    expect(youStatus({ sent: true, flashed: true, project: false })).toBe('Flashed');
  });
});

describe('header words', () => {
  it("names the hold colour by the map's families", () => {
    expect(colourName('#376bfb')).toBe('Blue');
    expect(colourName('#389867')).toBe('Green');
    expect(colourName('#000000')).toBe('Black');
    expect(colourName('#808080')).toBe('Gray');
  });

  it('writes a hidden V grade with its number, as the marks do, and leaves ropes alone', () => {
    expect(gradeText('V?', 1)).toBe('V1');
    expect(gradeText('V?', null)).toBe('V?');
    expect(gradeText('V7', 7)).toBe('V7');
    expect(gradeText('5.10a', 10)).toBe('5.10a');
  });

  it('says how long ago the wall was set, in calendar days on the phone', () => {
    const at = (month: number, day: number, hour: number, min = 0) => new Date(2026, month, day, hour, min).getTime();
    const now = at(11, 15, 0, 14); // 14 minutes past midnight, Tuesday 15 December
    expect(setAgo(at(11, 15, 0, 5), now)).toBe('set today');
    expect(setAgo(at(11, 14, 21), now)).toBe('set 1 day ago'); // last night, three hours back
    expect(setAgo(at(11, 3, 10), at(11, 15, 9))).toBe('set 12 days ago'); // less than 12 whole days, 12 dates
    expect(setAgo(at(9, 18, 20, 33), now)).toBe('set 58 days ago'); // 18 October, as the zone card shows it; clocks went back on the way
    expect(setAgo(null, now)).toBeNull();
  });

  it("writes a zone's grade range with the V once, as the zone card does", () => {
    expect(gradeRange('V1', 'V7')).toBe('V1–7');
    expect(gradeRange('V0', 'V10')).toBe('V0–10');
    expect(gradeRange('V3', 'V3')).toBe('V3');
    expect(gradeRange('5.9', '5.11a')).toBe('5.9–5.11a');
  });
});

describe('otherClimbs', () => {
  it("lists the wall's other graded climbs left to right", () => {
    const payload = shownGym('sst', fixture as unknown as GymPayload);
    const list = otherClimbs(payload, 'sst-w4487', 'sst-c2253625');
    expect(list.length).toBeGreaterThan(2);
    expect(list.some((c) => c.id === 'sst-c2253625')).toBe(false);
    expect(list.every((c) => c.wallId === 'sst-w4487' && c.gradeNumeric !== null && !c.isFeature)).toBe(true);
    expect(list.map((c) => c.spatialIndex)).toEqual([...list.map((c) => c.spatialIndex)].sort((a, b) => a - b));
  });
});
