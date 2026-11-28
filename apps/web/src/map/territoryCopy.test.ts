import type { CrewMapDTO, LayerStateDTO, Territory } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { areaLine, areaRow, areaSentence, bandPhrase, clockTime, contestedLine, countsText, dayOfMonth, daysLeft, daysLeftText, everythingOpen, gymSentence, isTied, monthName, newThisWeek, podiumRows, countsTowardLine, crewGymLine, crewSectionRow, sectionContributions, sectionLine, sectionStandings, tiedNote, type Who } from './territoryCopy';

const DAY = 86_400_000;
const END = Date.UTC(2026, 11, 1);
const sides = { cA: { name: 'Ana', crew: true }, cB: { name: 'Low Tide', crew: true }, me: { name: 'Mat', crew: false } };
const MY_CREW: Who = { sides: { ...sides, cMine: { name: 'Mine', crew: true } }, mine: 'cMine' };
const SOLO: Who = { sides, mine: 'me' };
const OUT: Who = { sides, mine: null };
const text = (p: { t: string }[]) => p.map((x) => x.t).join('');
const gym = (counts: Record<string, number>, holder: string | null): Territory['gym'] => ({ holder, counts, endsAt: END });
const area = (counts: Record<string, number>, holder: string | null, open: number): Territory['areas'][number] => ({ regionId: 'r', name: 'Middle island', holder, counts, open });
const NOW = Date.UTC(2026, 10, 22, 5); // Nov 22: 8 calendar days to the end

describe('month copy', () => {
  it('counts calendar days to the month end, and says Last day on the last one', () => {
    expect(daysLeft(END, NOW)).toBe(8);
    expect(daysLeftText(END, NOW)).toBe('8 days left.');
    expect(daysLeftText(END, END - 1 * DAY - 1000)).toBe('1 day left.');
    expect(daysLeftText(END, END - 3_600_000)).toBe('Last day.');
    expect(daysLeftText(END, END - DAY + 1000)).toBe('Last day.');
  });
  it('names the month in the gym zone', () => {
    expect(monthName(END, 'Europe/London')).toBe('November');
    expect(monthName(Date.UTC(2026, 10, 30, 15), 'Asia/Tokyo')).toBe('November');
  });
});

describe('days left are calendar days in the gym zone', () => {
  // Chicago DST began Mar 8 2026 at 2 am; the month's last day is Mar 14 (endsAt is Mar 15 00:00 CDT).
  const endsAt = Date.UTC(2026, 2, 15, 5);
  const chi = 'America/Chicago';
  it('the day before, the day of and the day after the change', () => {
    expect(daysLeft(endsAt, Date.UTC(2026, 2, 8, 5, 30), chi)).toBe(7); // Mar 7, 11:30 pm CST (6 days 23.5 h of clock time)
    expect(daysLeft(endsAt, Date.UTC(2026, 2, 8, 17), chi)).toBe(6); // Mar 8, noon CDT
    expect(daysLeft(endsAt, Date.UTC(2026, 2, 9, 17), chi)).toBe(5);
    expect(daysLeftText(endsAt, Date.UTC(2026, 2, 14, 15), chi)).toBe('Last day.');
  });
  it('the zone decides the date', () => {
    const end = Date.UTC(2026, 11, 1, 6); // Dec 1 00:00 CST
    expect(daysLeftText(end, Date.UTC(2026, 11, 1, 4), chi)).toBe('Last day.'); // Nov 30, 10 pm in Chicago
    expect(daysLeft(Date.UTC(2026, 11, 1), Date.UTC(2026, 10, 30, 23), 'UTC')).toBe(0);
  });
  it('an unknown or missing zone counts in UTC', () => {
    expect(daysLeft(END, NOW, 'Nowhere/Land')).toBe(8);
    expect(daysLeft(END, NOW)).toBe(8);
  });
});

describe('a viewer in a crew that holds nothing', () => {
  const quiet: Who = { sides, mine: 'cQuiet', crewed: true }; // no sides entry: the crew holds no wall
  it('is still "your crew", never "you"', () => {
    expect(text(gymSentence(gym({ cA: 4 }, 'cA'), quiet, NOW))).toBe('Ana holds the gym with 4 walls. Five more walls takes it. 8 days left.');
    expect(text(areaSentence(area({ cA: 2 }, 'cA', 1), quiet))).not.toMatch(/\bYou\b/);
    expect(areaLine(area({ cA: 2 }, 'cA', 1), quiet, false)).toBe('Middle island: your crew holds 0 of 3 walls. This one would make 1.');
  });
});

describe('the tie note names who it stays with', () => {
  it('a crew is "the crew"; a person is named', () => {
    expect(tiedNote('cA', { sides: { cA: { name: 'Ana', crew: true } }, mine: null })).toBe('Tied, so it stays with the crew that held it first');
    const people: Who = { sides: { p: { name: 'Ana', crew: false } }, mine: null };
    expect(tiedNote('p', people)).toBe('Tied, so it stays with Ana, who held it first');
    expect(tiedNote('ghost', OUT)).toBe('Tied, so it stays with Someone, who held it first');
    expect(tiedNote('me', SOLO)).toBe('Tied, so it stays with you, who held it first');
    expect(tiedNote('cMine', MY_CREW)).toBe('Tied, so it stays with the crew that held it first');
  });
});

describe('gymSentence', () => {
  it('matches the brief: another crew holds it, with your count and what takes it', () => {
    expect(text(gymSentence(gym({ cA: 11, cMine: 8 }, 'cA'), MY_CREW, NOW))).toBe("Ana holds the gym with 11 walls to your crew's 8. Four more walls takes it. 8 days left.");
  });
  it('says you hold it, naming the runner-up', () => {
    expect(text(gymSentence(gym({ cMine: 11, cA: 8 }, 'cMine'), MY_CREW, NOW))).toBe("Your crew holds the gym with 11 walls to Ana's 8. 8 days left.");
  });
  it('a crewless player is "you"', () => {
    expect(text(gymSentence(gym({ cA: 5, me: 4 }, 'cA'), SOLO, NOW))).toBe("Ana holds the gym with 5 walls to your 4. Two more walls takes it. 8 days left.");
    expect(text(gymSentence(gym({ me: 5, cA: 4 }, 'me'), SOLO, NOW))).toBe("You hold the gym with 5 walls to Ana's 4. 8 days left.");
  });
  it('a tie stays with the holder, so one more takes it', () => {
    expect(text(gymSentence(gym({ cA: 6, cMine: 6 }, 'cA'), MY_CREW, NOW))).toContain("to your crew's 6. One more wall takes it.");
  });
  it('signed out is names only', () => {
    const s = text(gymSentence(gym({ cA: 11, cB: 8 }, 'cA'), OUT, NOW));
    expect(s).toBe("Ana holds the gym with 11 walls to Low Tide's 8. 8 days left.");
    expect(s).not.toMatch(/you/i);
  });
  it('nobody holds it', () => {
    expect(text(gymSentence(gym({}, null), OUT, END - 1000))).toBe('Nobody holds the gym yet. One wall takes it. Last day.');
  });
  it('a missing name is Someone, and the holder carries its ink', () => {
    const p = gymSentence(gym({ ghost: 2 }, 'ghost'), MY_CREW, NOW);
    expect(text(p)).toMatch(/^Someone holds the gym with 2 walls\./);
    expect(p[0]).toEqual({ t: 'Someone', ink: 'v' });
  });
  it('uses words for twelve and digits after', () => {
    expect(text(gymSentence(gym({ cA: 15, cMine: 3 }, 'cA'), MY_CREW, NOW))).toContain('13 more walls takes it.');
    expect(text(gymSentence(gym({ cA: 14, cMine: 3 }, 'cA'), MY_CREW, NOW))).toContain('Twelve more walls takes it.');
  });
});

describe('area rows and sentences', () => {
  it('a row: holder and counts', () => {
    const a = area({ cMine: 3, cA: 2 }, 'cMine', 2);
    expect(areaRow(a, MY_CREW)).toMatchObject({ name: 'Middle island section', holder: 'Your crew', ink: 'c', counts: '3 yours, 2 theirs, 2 open', tied: null });
    expect(areaRow(area({ cA: 2 }, 'cA', 1), MY_CREW)).toMatchObject({ holder: 'Ana', ink: 'v', counts: '2 theirs, 1 open' });
  });
  it('an open area', () => {
    expect(areaRow(area({}, null, 4), MY_CREW)).toMatchObject({ holder: 'Open', ink: 'k', counts: '4 open', tied: null });
  });
  it('flags a tie', () => {
    expect(isTied(area({ cA: 2, cB: 2 }, 'cA', 0))).toBe(true);
    expect(areaRow(area({ cA: 2, cB: 2 }, 'cA', 0), OUT).tied).toBe('Tied, so it stays with the crew that held it first');
    expect(areaRow(area({ me: 2, cB: 2 }, 'me', 0), OUT).tied).toBe('Tied, so it stays with Mat, who held it first');
  });
  it('signed out has no "yours"', () => {
    expect(countsText(area({ cA: 3, cB: 2 }, 'cA', 2), OUT)).toBe('5 held, 2 open');
  });
  it('the area sentence, as in the brief', () => {
    expect(text(areaSentence(area({ cMine: 3, cA: 2 }, 'cMine', 2), MY_CREW))).toBe('Your crew holds it with 3 of 7 walls. Ana has 2, and two are open.');
  });
  it('lists a second rival and the open count only when there is one', () => {
    expect(text(areaSentence(area({ cA: 3, cB: 2, cMine: 1 }, 'cA', 0), MY_CREW))).toBe('Ana holds it with 3 of 6 walls. Low Tide has 2, your crew has 1.');
    expect(text(areaSentence(area({ cMine: 3 }, 'cMine', 4), MY_CREW))).toBe('Your crew holds it with 3 of 7 walls. Four are open.');
  });
  it('nobody holds it', () => {
    expect(text(areaSentence(area({}, null, 7), OUT))).toBe('Nobody holds it yet. All seven walls are open.');
  });
});

describe('podiumRows', () => {
  const ranked = (ids: string[]) => ({ ...area({}, null, 0), ranked: ids });
  it('names the first three sides with their Monday XP and marks the viewer', () => {
    expect(podiumRows(ranked(['cA', 'cMine', 'cB', 'me']), MY_CREW)).toEqual([
      { place: '1st', name: 'Ana', xp: 30, mine: false },
      { place: '2nd', name: 'Your crew', xp: 20, mine: true },
      { place: '3rd', name: 'Low Tide', xp: 10, mine: false },
    ]);
  });
  it('is empty when ranked is empty or missing', () => {
    expect(podiumRows(ranked([]), MY_CREW)).toEqual([]);
    expect(podiumRows(area({ cA: 1 }, 'cA', 0), MY_CREW)).toEqual([]);
  });
});

describe('areaLine on the wall sheet', () => {
  it('says what this wall would make it', () => {
    expect(areaLine(area({ cMine: 2, cA: 1 }, 'cMine', 2), MY_CREW, false)).toBe('Middle island: your crew holds 2 of 5 walls. This one would make 3.');
  });
  it('a wall you already hold', () => {
    expect(areaLine(area({ cMine: 2 }, 'cMine', 3), MY_CREW, true)).toBe('Middle island: your crew holds 2 of 5 walls. This one is one of them.');
  });
  it('crewless', () => {
    expect(areaLine(area({ me: 1 }, 'me', 4), SOLO, false)).toBe('Middle island: you hold 1 of 5 walls. This one would make 2.');
  });
  it('signed out names the holder, never "you"', () => {
    expect(areaLine(area({ cA: 2 }, 'cA', 3), OUT, false)).toBe('Middle island: Ana holds 2 of 5 walls.');
    expect(areaLine(area({}, null, 5), OUT, false)).toBe('Middle island: nobody holds any of its 5 walls.');
  });
  it('uses the readable area name', () => {
    expect(areaLine({ ...area({}, null, 3), name: 'Zone 6 / Zone 7 / Zone 8' }, OUT, false)).toContain('Zones 6–8:');
  });
});

describe('contestedLine', () => {
  const l = (standings: [string, string, number][]) =>
    ({ standings: standings.map(([userId, displayName, live]) => ({ userId, displayName, live })) }) as LayerStateDTO;
  it('names the top two in sends', () => {
    expect(contestedLine(l([['a', 'Ana', 500], ['me', 'Mat', 300]]), 'me', 100)).toBe('Contested: Ana 5, you 3');
    expect(contestedLine(l([['me', 'Mat', 500], ['a', 'Ana', 400]]), 'me', 100)).toBe('Contested: You 5, Ana 4');
    expect(contestedLine(l([['a', 'Ana', 500], ['b', '', 300]]), null, 100)).toBe('Contested: Ana 5, Someone 3');
  });
  it('shows a private crewmate\'s real name through nameFor', () => {
    const nameFor = (id: string, shown: string) => (id === 'ana' ? 'Ana' : shown);
    expect(contestedLine(l([['ana', 'A climber', 500], ['bo', 'A climber', 300]]), 'me', 100, nameFor)).toBe('Contested: Ana 5, A climber 3');
  });
});

describe('first day and the week of new sets', () => {
  it('names a tier\'s grades in words', () => {
    expect(bandPhrase({ min: 3, max: 4 })).toBe('V3 or V4');
    expect(bandPhrase({ min: 0, max: 2 })).toBe('V0 to V2');
    expect(bandPhrase({ min: 8, max: null })).toBe('V8 or harder');
    expect(bandPhrase({ min: 5, max: 5 })).toBe('V5');
  });
  it('counts the day of the month in the gym zone, UTC when it is missing or unknown', () => {
    const t = Date.UTC(2026, 11, 1, 0, 30); // 00:30 UTC on 1 Dec
    expect(dayOfMonth(t, 'UTC')).toBe(1);
    expect(dayOfMonth(t, 'America/New_York')).toBe(30); // still 30 Nov there
    expect(dayOfMonth(t, 'Pacific/Auckland')).toBe(1);
    expect(dayOfMonth(t)).toBe(1);
    expect(dayOfMonth(t, 'Not/AZone')).toBe(1);
  });
  it('knows when nothing is held', () => {
    const open = { tier: 'CORE', areas: [{ regionId: 'a', name: 'A', holder: null, counts: {}, open: 2 }], gym: { holder: null, counts: {}, endsAt: 0 } } as Territory;
    expect(everythingOpen(open)).toBe(true);
    expect(everythingOpen({ ...open, gym: { ...open.gym, holder: 'x' } })).toBe(false);
    expect(everythingOpen({ ...open, areas: [{ ...open.areas[0]!, holder: 'x' }] })).toBe(false);
  });
  const NOW = Date.UTC(2026, 11, 1, 12);
  const DAY = 86_400_000;
  const wall = (id: string, setStartedAt: number | null) => ({ id, name: id, setId: `s-${id}`, setStartedAt });
  const climbs = (id: string, n: number, setId = `s-${id}`) => Array.from({ length: n }, () => ({ wallId: id, setId }));
  it('takes the three walls with the most climbs set in the last 7 days', () => {
    const walls = [wall('a', NOW - DAY), wall('b', NOW - 3 * DAY), wall('c', NOW - 6 * DAY), wall('d', NOW - 2 * DAY), wall('old', NOW - 8 * DAY)];
    const all = [...climbs('a', 2), ...climbs('b', 5), ...climbs('c', 3), ...climbs('d', 1), ...climbs('old', 9)];
    expect(newThisWeek(walls, all, NOW).map((x) => [x.wall.id, x.n])).toEqual([['b', 5], ['c', 3], ['a', 2]]);
  });
  it('shows fewer than three when fewer walls have new climbs, and none when none do', () => {
    expect(newThisWeek([wall('a', NOW - DAY), wall('b', NOW - 9 * DAY)], [...climbs('a', 2), ...climbs('b', 4)], NOW)).toHaveLength(1);
    expect(newThisWeek([wall('b', NOW - 9 * DAY), wall('n', null)], [...climbs('b', 4), ...climbs('n', 4)], NOW)).toEqual([]);
  });
  it('ignores climbs of an earlier set and sets that start in the future', () => {
    expect(newThisWeek([wall('a', NOW - DAY)], climbs('a', 3, 'older'), NOW)).toEqual([]);
    expect(newThisWeek([wall('a', NOW + DAY)], climbs('a', 3), NOW)).toEqual([]);
  });
  it('writes a time of day in lowercase', () => {
    expect(clockTime(Date.UTC(2026, 11, 1, 20, 14))).toMatch(/^\d{1,2}:14 (am|pm)$|^\d{2}:14$/);
    expect(clockTime(Date.now())).not.toMatch(/[AP]M/);
  });
});

describe('the section sheet on the Crew Map', () => {
  type Section = CrewMapDTO['sections'][number];
  const section = (o: Partial<Section> = {}): Section => ({ regionId: 'r', name: 'Zone 6 / Zone 7', holder: 'cA', contested: false, challenger: null, standings: [], contributions: [], ...o });

  it('standings: name, raw, adjusted and sections held, your crew as "Your crew"', () => {
    const s = section({
      standings: [
        { side: 'cA', raw: 412.5, repeat: 0, adjusted: 206.3, held: 2 },
        { side: 'cMine', raw: 300, repeat: 0, adjusted: 150, held: 1 },
        { side: 'cB', raw: 90, repeat: 0, adjusted: 90, held: 0 },
      ],
    });
    expect(sectionStandings(s, MY_CREW)).toEqual([
      { side: 'cA', name: 'Ana', raw: '412.5', adjusted: '206.3', held: '2 sections', mine: false },
      { side: 'cMine', name: 'Your crew', raw: '300', adjusted: '150', held: '1 section', mine: true },
      { side: 'cB', name: 'Low Tide', raw: '90', adjusted: '90', held: '0 sections', mine: false },
    ]);
  });

  it('contributions are your own side only, most points first', () => {
    const s = section({
      contributions: [
        { userId: 'u1', side: 'cA', displayName: 'Xi', points: 500 },
        { userId: 'u2', side: 'cMine', displayName: 'Pal', points: 120 },
        { userId: 'me', side: 'cMine', displayName: 'Mat', points: 340 },
      ],
    });
    expect(sectionContributions(s, 'cMine', 'me', (_id, shown) => shown)).toEqual([
      { userId: 'me', name: 'You', points: 340 },
      { userId: 'u2', name: 'Pal', points: 120 },
    ]);
    expect(sectionContributions(s, null, null, (_id, shown) => shown)).toEqual([]);
  });

  it('the line under the name says who holds it and who is close', () => {
    expect(text(sectionLine(section(), MY_CREW))).toBe('Ana holds it.');
    expect(text(sectionLine(section({ holder: 'cMine' }), MY_CREW))).toBe('Your crew holds it.');
    expect(text(sectionLine(section({ contested: true, challenger: 'cMine' }), MY_CREW))).toBe('Ana holds it. Your crew is within one send of taking it.');
    expect(text(sectionLine(section({ holder: null }), MY_CREW))).toBe('Nobody holds it yet.');
  });
});

describe('the crew wall sheet line', () => {
  it('crew wall sheet adds Counts toward the Zones 6–12 section.', () => {
    expect(countsTowardLine('Zone 6 / Zone 9 / Zone 12')).toBe('Counts toward the Zones 6–12 section.');
    expect(countsTowardLine('Arch / Zone 1 / Zone 2')).toBe('Counts toward the Arch section.');
  });
});

describe('the Crew Map gym sheet copy', () => {
  type Section = CrewMapDTO['sections'][number];
  const sec = (o: Partial<Section>): Section => ({ regionId: 'r', name: 'Zone 6 / Zone 7', holder: null, contested: false, challenger: null, standings: [], contributions: [], ...o });
  const inks: Who = { sides: { cA: { name: 'Ana', crew: true, ink: 'orange' }, cMine: { name: 'Mine', crew: true, ink: null } }, mine: 'cMine', crewed: true };

  it('a rival crew prints in its own ink, never red; your crew is indigo', () => {
    const rival = sectionLine(sec({ holder: 'cA' }), inks)[0]!;
    expect(rival.hex).toBeDefined();
    expect(rival.hex!.toUpperCase()).not.toBe('#F15060');
    expect(rival.ink).toBeUndefined();
    expect(sectionLine(sec({ holder: 'cMine' }), inks)[0]).toMatchObject({ t: 'Your crew', ink: 'c' });
  });

  it('the gym line says who holds the gym this month', () => {
    const gym = { holder: 'cA', counts: { cA: 3 }, endsAt: END };
    expect(text(crewGymLine(gym, inks, NOW))).toBe('Ana holds the gym in November. 8 days left.');
    expect(text(crewGymLine({ ...gym, holder: 'cMine' }, inks, NOW))).toBe('Your crew holds the gym in November. 8 days left.');
    expect(text(crewGymLine({ ...gym, holder: null }, inks, NOW))).toBe('Nobody holds the gym yet. 8 days left.');
  });

  it('a section row: holder name in its ink, or Open, with Contested noted', () => {
    expect(crewSectionRow(sec({ holder: 'cA', contested: true, challenger: 'cMine' }), inks)).toMatchObject({ name: 'Zones 6–7 section', holder: 'Ana', contested: true });
    expect(crewSectionRow(sec({ holder: 'cA' }), inks).hex).toBeDefined();
    expect(crewSectionRow(sec({ holder: 'cMine' }), inks)).toMatchObject({ holder: 'Your crew', hex: '#6F00FF' });
    expect(crewSectionRow(sec({}), inks)).toMatchObject({ holder: 'Open', hex: null, contested: false });
  });
});
