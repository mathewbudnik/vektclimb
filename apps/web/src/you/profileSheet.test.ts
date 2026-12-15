import type { PlayerSession, Progress, Pyramid } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import {
  climberSessionRow,
  fistBumps,
  gradeLabel,
  hardestGrade,
  levelShare,
  longDay,
  monthDay,
  mySessionRow,
  nextStep,
  sendsThisMonth,
  sessionSub,
  shortDay,
  squircleLook,
  statRows,
  timeOfDay,
  xpToNextLabel,
} from './profileSheet';

const pyr = (over: Partial<Pyramid> = {}): Pyramid => ({ sends: 0, flashes: 0, hardest: null, rows: [], ...over });

describe('level and XP', () => {
  it('reads the share of the level from the level and the XP still missing', () => {
    // Level 7 runs 3,600 to 4,900 XP: 480 to go is 820 of 1,300 done.
    expect(levelShare(7, 480)).toBeCloseTo(820 / 1300);
    expect(levelShare(1, 100)).toBe(0);
    expect(levelShare(3, 0)).toBe(1);
  });

  it('keeps the bar inside 0 to 1 when the numbers disagree', () => {
    expect(levelShare(7, 5000)).toBe(0);
    expect(levelShare(7, -20)).toBe(1);
  });

  it('says what is left to the next level', () => {
    expect(xpToNextLabel(7, 480)).toBe('480 XP to level 8');
    expect(xpToNextLabel(12, 1250)).toBe('1,250 XP to level 13');
    expect(xpToNextLabel(7, 0)).toBeNull();
  });
});

describe('numbers', () => {
  it('counts sends in the month today falls in', () => {
    const sessions = [
      { day: '2026-12-14', sends: 6 },
      { day: '2026-12-01', sends: 3 },
      { day: '2026-11-30', sends: 9 },
    ];
    expect(sendsThisMonth(sessions, '2026-12-15')).toBe(9);
    expect(sendsThisMonth(sessions, '2026-11-02')).toBe(9);
    expect(sendsThisMonth([], '2026-12-15')).toBe(0);
  });

  it('labels a grade or a dash', () => {
    expect(gradeLabel(7)).toBe('V7');
    expect(gradeLabel(0)).toBe('V0');
    expect(gradeLabel(null)).toBe('–');
  });
});

describe('session rows', () => {
  const mine: PlayerSession = {
    gym: 'sst',
    day: '2026-12-10',
    start: 0,
    end: 0,
    sends: 4,
    flashes: 1,
    scored: 4,
    xp: 0,
    walls: [],
    climbs: [
      { ascentId: 'a', at: 0, grade: 'V3', hold: 'Red', wall: 'Pearl', flash: false, scored: true, reason: null },
      { ascentId: 'b', at: 0, grade: 'V10', hold: 'Blue', wall: 'Pearl', flash: true, scored: true, reason: null },
      { ascentId: 'c', at: 0, grade: 'V5', hold: 'Blue', wall: 'Pearl', flash: false, scored: true, reason: null },
    ],
    tries: 6,
  };

  it('takes the hardest grade by number, not by text', () => {
    expect(hardestGrade(['V3', 'V10', 'V5'])).toBe('V10');
    expect(hardestGrade(['VB', 'Spray'])).toBeNull();
    expect(hardestGrade([])).toBeNull();
  });

  it('builds my row with the session id the session sheet opens', () => {
    expect(mySessionRow('u-me', mine)).toEqual({ id: 'u-me:sst:2026-12-10', day: '2026-12-10', gym: 'sst', sends: 4, flashes: 1, tries: 6, hardest: 'V10' });
  });

  it("builds another climber's row from the climber page", () => {
    expect(climberSessionRow({ id: 'u-lena:sst:2026-12-01', gym: 'sst', day: '2026-12-01', sends: 2, flashes: 0, hardest: 'V5' })).toEqual({
      id: 'u-lena:sst:2026-12-01',
      day: '2026-12-01',
      gym: 'sst',
      sends: 2,
      flashes: 0,
      tries: 0,
      hardest: 'V5',
    });
  });

  it('writes the gym and what was sent under the day', () => {
    const row = mySessionRow('u-me', mine);
    expect(sessionSub(row)).toBe('Silver Street · 4 sends, 1 flash');
    expect(sessionSub({ ...row, sends: 1, flashes: 0 })).toBe('Silver Street · 1 send');
    expect(sessionSub({ ...row, sends: 3, flashes: 3 })).toBe('Silver Street · 3 sends, 3 flashes');
    expect(sessionSub({ ...row, sends: 0, flashes: 0, tries: 6 })).toBe('Silver Street · 6 tries');
    expect(sessionSub({ ...row, gym: 'memorial', sends: 0, flashes: 0, tries: 0 })).toBe('Memorial City · 0 sends');
  });
});

describe('dates and times', () => {
  it('reads a gym day as that calendar day', () => {
    expect(shortDay('2026-12-10')).toBe('Thu, Dec 10');
    expect(longDay('2026-12-10')).toBe('Thursday, Dec 10');
    expect(monthDay('2026-01-01')).toBe('Jan 1');
  });

  it('gives the start time in the gym timezone', () => {
    // 00:12 UTC on Dec 2 is 6:12 PM on Dec 1 in Houston.
    expect(timeOfDay(Date.UTC(2026, 11, 2, 0, 12), 'America/Chicago')).toBe('6:12 PM');
  });

  it('counts fist bumps', () => {
    expect(fistBumps(0)).toBe('0 fist bumps');
    expect(fistBumps(1)).toBe('1 fist bump');
    expect(fistBumps(12)).toBe('12 fist bumps');
  });
});

describe('grade squircle', () => {
  it("fills with the hold colour's family and picks a readable text colour", () => {
    const yellow = squircleLook('#FFFD38');
    expect(yellow.background).toMatch(/^oklch|^rgb|^#/);
    expect(yellow.color).toBe('#16141C');
    expect(squircleLook('#7F0F7E').color).toBe('#F4F3F7');
  });

  it('gives a black hold a light edge so it shows on the dark sheet', () => {
    expect(squircleLook('#000000').boxShadow).toMatch(/^inset 0 0 0 1px /);
    expect(squircleLook('#7F0F7E').boxShadow).toBeUndefined();
  });

  it('falls back to quiet glass with no colour to read', () => {
    for (const hex of [null, undefined, '', 'transparent', '#FFF']) expect(squircleLook(hex)).toEqual({ background: 'rgb(255 255 255 / 0.14)', color: '#F2F2F3' });
  });
});

describe('stats rows', () => {
  const best = (value: number, day: string) => ({ value, previous: null, ascentId: 'x', at: 0, gym: 'sst' as const, day });
  const progress = (over: Partial<Progress> = {}): Progress => ({
    pyramid: { d30: pyr(), d90: pyr(), all: pyr({ sends: 1240, flashes: 310, hardest: 7 }) },
    bests: { hardestSend: best(7, '2026-11-03'), hardestFlash: best(5, '2026-10-21'), sessionSends: best(18, '2026-09-12'), weekRun: { ...best(9, '2026-08-01'), from: '2026-08-03', to: '2026-09-28' } },
    currentRun: 4,
    wallsSent: [],
    ...over,
  });

  it('lists all-time sends and flashes, then each best with where it was set', () => {
    expect(statRows(progress())).toEqual([
      { key: 'sends', title: 'Sends', value: '1,240' },
      { key: 'flashes', title: 'Flashes', value: '310' },
      { key: 'hardestSend', title: 'Hardest send', value: 'V7', sub: 'First sent Nov 3 · Silver Street' },
      { key: 'hardestFlash', title: 'Hardest flash', value: 'V5', sub: 'First flashed Oct 21 · Silver Street' },
      { key: 'sessionSends', title: 'Most sends in a session', value: '18', sub: 'Sep 12 · Silver Street' },
      { key: 'weekRun', title: 'Longest run of weeks climbing', value: '9 weeks', sub: 'Aug 3 to Sep 28 · this run: 4 weeks' },
    ]);
  });

  it('leaves out bests not set yet, and the current run once it is the longest', () => {
    const rows = statRows(progress({ bests: { hardestSend: null, hardestFlash: null, sessionSends: null, weekRun: { ...best(4, '2026-12-01'), from: '2026-11-09', to: '2026-11-30' } }, currentRun: 4 }));
    expect(rows.map((r) => r.key)).toEqual(['sends', 'flashes', 'weekRun']);
    expect(rows[2]?.sub).toBe('Nov 9 to Nov 30');
  });
});

describe('next step', () => {
  it("is the grade path's lit step", () => {
    const p = pyr({ sends: 9, flashes: 2, hardest: 6, rows: [{ grade: 6, sends: 2, flashes: 0 }, { grade: 5, sends: 3, flashes: 1 }, { grade: 4, sends: 4, flashes: 1 }] });
    expect(nextStep(p)).toEqual({ grade: 'V5', what: '3 of 5 sends' });
  });

  it('is a first send one grade up once both top grades have 5', () => {
    const p = pyr({ sends: 10, flashes: 0, hardest: 3, rows: [{ grade: 3, sends: 5, flashes: 0 }, { grade: 2, sends: 5, flashes: 0 }] });
    expect(nextStep(p)).toEqual({ grade: 'V4', what: 'First send' });
  });

  it('is nothing with no sends', () => {
    expect(nextStep(pyr())).toBeNull();
  });
});
