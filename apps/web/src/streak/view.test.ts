import { readStreak, type CalendarSend } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { holdLook } from '../map/holdLook';
import { ApiError } from '../session';
import { byWall, dayLabel, gradeText, joined, pauseFailed, PLAIN, ringParts, sayMonth, weekLook } from './view';

const RED = '#e02020';
const BLUE = '#2060e0';
const send = (grade: string, hold: string | null, wall = 'Pearl'): CalendarSend => ({ id: `${grade}-${wall}`, grade, hold, wall });

describe('ringParts', () => {
  it('gives each send its own part, in order, up to eight', () => {
    expect(ringParts([send('V5', RED), send('V4', BLUE), send('V3', RED)])).toEqual([
      { color: holdLook(RED).background, n: 1 },
      { color: holdLook(BLUE).background, n: 1 },
      { color: holdLook(RED).background, n: 1 },
    ]);
  });
  it('joins parts by color past eight sends', () => {
    const many = [...Array.from({ length: 7 }, () => send('V5', RED)), ...Array.from({ length: 5 }, () => send('V2', BLUE))];
    expect(ringParts(many)).toEqual([
      { color: holdLook(RED).background, n: 7 },
      { color: holdLook(BLUE).background, n: 5 },
    ]);
  });
  it('draws no hold color gray, and black holds light enough to see', () => {
    expect(ringParts([send('V5', null)])).toEqual([{ color: PLAIN, n: 1 }]);
    expect(ringParts([send('V5', '#101010')])[0]!.color).toBe('#7D7B85');
  });
});

describe('weeks', () => {
  it('tells a missed week from this open one and from the weeks ahead', () => {
    expect(weekLook('empty', '2026-12-21', '2026-12-30')).toBe('missed');
    expect(weekLook('empty', '2026-12-28', '2026-12-30')).toBe('open');
    expect(weekLook('empty', '2027-01-04', '2026-12-30')).toBe('none');
    expect(weekLook('before', '2026-11-02', '2026-12-30')).toBe('none');
  });
  it('joins two held weeks and nothing else', () => {
    expect(joined('counted', 'saved')).toBe(true);
    expect(joined('paused', 'counted')).toBe(true);
    expect(joined('counted', 'open')).toBe(false);
    expect(joined('counted', 'missed')).toBe(false);
    expect(joined('missed', 'open')).toBe(false);
    expect(joined('open', 'none')).toBe(false);
    expect(joined(undefined, 'counted')).toBe(false);
  });
});

it('labels a day by what is known of it', () => {
  expect(dayLabel('2026-12-26', undefined)).toBe('Sat, Dec 26, climbed');
  expect(dayLabel('2026-12-26', [])).toBe('Sat, Dec 26, tries only');
  expect(dayLabel('2026-12-26', [send('V5', RED)])).toBe('Sat, Dec 26, 1 send, hardest V5');
  expect(dayLabel('2026-12-26', [send('', RED)])).toBe('Sat, Dec 26, 1 send');
  expect(gradeText(send('', RED))).toBe('V?');
});

it('says why a pause was refused', () => {
  expect(pauseFailed(new ApiError(409, 'already_paused'))).toBe('Your streak is already paused.');
  expect(pauseFailed(new ApiError(409, 'no_streak'))).toBe('There is no streak to pause.');
  expect(pauseFailed(new TypeError('offline'))).toContain('Check your connection');
});

it('groups sends by wall, the hardest first', () => {
  expect(byWall([send('V5', RED, 'Pearl'), send('V4', RED, 'Arch'), send('V3', RED, 'Pearl')]).map((w) => [w.wall, w.sends.map((s) => s.grade)])).toEqual([
    ['Pearl', ['V5', 'V3']],
    ['Arch', ['V4']],
  ]);
});

it('says the best run after a streak has ended', () => {
  const s = readStreak({ today: '2026-12-30', days: ['2026-10-06', '2026-10-13'], paused: [] });
  expect(sayMonth('2026-12', '2026-12-30', s)).toBe('Your best is 2 weeks.');
});

it('says a second miss cannot be saved while the last save is under four weeks old', () => {
  const days = ['2026-11-10', '2026-11-17', '2026-12-01', '2026-12-08']; // nothing in the week of Nov 23
  expect(sayMonth('2026-12', '2026-12-15', readStreak({ today: '2026-12-15', days, paused: [] }))).toBe(
    'Climb by Sun, Dec 20 to make it 5 weeks. A missed week was saved on Tue, Dec 1, so a miss before Mon, Dec 21 ends the streak.',
  );
  expect(sayMonth('2026-12', '2026-12-22', readStreak({ today: '2026-12-22', days: [...days, '2026-12-15'], paused: [] }))).toContain('Miss a week and the next one can save it');
});
