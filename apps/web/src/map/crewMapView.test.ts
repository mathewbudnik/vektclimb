import type { CrewMapDTO, LayerStateDTO, TerritoryState } from '@vekt/shared';
import { defaultInk, inkHex } from '@vekt/shared';
import { describe, expect, test } from 'vitest';
import { badgeAriaLabel, badgeLine, crewHeader, crewLegend, individualHeader, sectionBadge, sectionInk } from './crewMapView';

type Sides = TerritoryState['sides'];
const sides: Sides = {
  c1: { name: 'Granite', crew: true, ink: 'orange' },
  c2: { name: 'Low Tide', crew: true, ink: 'teal' },
  c3: { name: 'Dyno Club', crew: true, ink: null },
};
type Section = CrewMapDTO['sections'][number];
const section = (o: Partial<Section> & { regionId: string }): Section => ({ name: 'Arch', holder: null, contested: false, challenger: null, standings: [], contributions: [], ...o });
const open = section({ regionId: 'r0' });
const fight = section({ regionId: 'r1', holder: 'c1', contested: true, challenger: 'c2' });
const map: CrewMapDTO = {
  sections: [
    section({ regionId: 'r1', holder: 'c2' }),
    section({ regionId: 'r2', holder: 'c2' }),
    section({ regionId: 'r3', holder: 'c2', contested: true, challenger: 'c1' }),
    section({ regionId: 'r4', holder: 'c1' }),
    section({ regionId: 'r5' }),
    section({ regionId: 'r6' }),
  ],
  gym: { holder: 'c2', counts: { c2: 3, c1: 1 }, endsAt: 0 },
};
const layer = (o: Partial<LayerStateDTO>) => ({ tier: 'CORE', contested: false, holder: null, ...o }) as LayerStateDTO;
const mine = { userId: 'me', displayName: 'Mat' };
const theirs = { userId: 'x', displayName: 'Xi' };

test("your crew's section is indigo whatever its picked ink", () => expect(sectionInk('c2', 'c2', sides)).toBe('#6F00FF'));
test('another crew uses its picked ink, or its default from the id', () => {
  expect(sectionInk('c2', 'c1', { c2: { name: 'Low Tide', crew: true, ink: 'teal' } })).toBe('#00838A');
  expect(sectionInk('c3', 'c1', sides)).toBe(inkHex(defaultInk('c3')));
});
test('an open section has no ink', () => expect(sectionInk(null, 'c1', sides)).toBeNull());
test('an open section has no initials and a dashed badge', () => expect(sectionBadge(open, 'c1', sides)).toMatchObject({ initials: null, line: 'Open', ink: null }));
test('a held section carries the holder initials and "holds"', () => expect(sectionBadge(section({ regionId: 'r', holder: 'c2' }), 'c1', sides)).toMatchObject({ initials: 'LT', line: 'holds', ink: '#00838A', challengerInk: null }));
test('a contested section names both inks', () => expect(sectionBadge(fight, 'c1', sides)).toMatchObject({ line: 'Contested', ink: '#6F00FF', challengerInk: '#00838A' }));
test('header: "Low Tide holds 3 of 6 sections"', () => expect(crewHeader(map, 'c2', sides)).toBe('Low Tide holds 3 of 6 sections'));
test('header names the gym leader when your side holds none', () => expect(crewHeader(map, 'c3', sides)).toBe('Low Tide holds 3 of 6 sections'));
test('header when nothing is held', () => {
  const none: CrewMapDTO = { sections: [open], gym: { holder: null, counts: {}, endsAt: 0 } };
  expect(crewHeader(none, 'c1', sides)).toBe('Nobody holds a section yet');
  expect(crewHeader(none, null, sides)).toBe('No crew holds a section yet');
});
test('legend lists the crews on the map, yours first then by sections held', () => {
  expect(crewLegend(map, sides, 'c1')).toEqual([
    { side: 'c1', name: 'Granite', ink: '#6F00FF', held: 1 },
    { side: 'c2', name: 'Low Tide', ink: '#00838A', held: 3 },
  ]);
  expect(crewLegend(map, sides, 'c3').map((l) => l.side)).toEqual(['c3', 'c2', 'c1']);
});
test('individual header counts your held and contested walls on this band', () => {
  const layers = [
    layer({ tier: 'CORE', holder: mine }),
    layer({ tier: 'CORE', holder: mine }),
    layer({ tier: 'CORE', holder: mine, contested: true }),
    layer({ tier: 'CORE', holder: mine, contested: true }),
    layer({ tier: 'CORE', holder: theirs }),
    layer({ tier: 'BASE', holder: mine }),
  ];
  expect(individualHeader(layers, 'me', 'CORE')).toBe('4 held · 2 contested');
});
test('individual header drops "· 0 contested"', () => {
  expect(individualHeader([layer({ holder: mine })], 'me', 'CORE')).toBe('1 held');
  expect(individualHeader([], 'me', 'CORE')).toBe('0 held');
});
test('no crew word "zone" in any crew map copy', () => expect(JSON.stringify([crewHeader(map, null, sides), sectionBadge(fight, null, sides)])).not.toMatch(/zone(?!s? \d)/i));
test('the line under a badge name', () => {
  expect(badgeLine(sectionBadge(section({ regionId: 'r', holder: 'c2' }), 'c1', sides))).toBe('Low Tide holds');
  expect(badgeLine(sectionBadge(fight, 'c1', sides))).toBe('Granite holds, contested');
  expect(badgeLine(sectionBadge(open, 'c1', sides))).toBe('Open');
});
test('a badge reads aloud as a section and its state', () => {
  expect(badgeAriaLabel(sectionBadge({ ...fight, name: 'Arch' }, 'c1', sides))).toBe('Arch section, contested, Granite and Low Tide');
  expect(badgeAriaLabel(sectionBadge(section({ regionId: 'r', name: 'Zones 6–12', holder: 'c1' }), 'c2', sides))).toBe('Zones 6–12 section, Granite holds');
  expect(badgeAriaLabel(sectionBadge(section({ regionId: 'r', name: 'Zones 4–5' }), 'c2', sides))).toBe('Zones 4–5 section, open');
});
test('a contested badge carries the holder\'s share, an uncontested one carries 1', () => {
  const std = (side: string, adjusted: number) => ({ side, raw: adjusted, repeat: 0, adjusted, held: 1 });
  const hot = section({ regionId: 'r1', holder: 'c1', contested: true, challenger: 'c2', standings: [std('c1', 300), std('c2', 100)] });
  expect(sectionBadge(hot, 'c1', sides).share).toBe(0.75);
  expect(sectionBadge(section({ regionId: 'r', holder: 'c2' }), 'c1', sides).share).toBe(1);
});
