import type { Dna, DnaSkill } from '@vekt/shared';
import { describe, expect, test } from 'vitest';
import { axisTop, dnaHeading, drawnLinks, heightOf, skillDetail, strandCords } from './model';

const skill = (over: Partial<DnaSkill>): DnaSkill => ({ id: 'holds-crimp', strand: 'holds', level: null, tip: null, sends: 0, next: null, ...over });
const dna = (over: Partial<Dna>): Dna => ({ state: 'named', cap: 5, taggedSends: 12, style: 'Overhang crimper', top: [], skills: [], links: [], halves: [], ...over });

describe('DNA drawing rules', () => {
  test('heights match dna.py on a V8 axis and stay inside the helix on a taller one', () => {
    expect(heightOf(0, 8)).toBeCloseTo(0.06);
    expect(heightOf(4, 8)).toBeCloseTo(0.06 + (4 / 9) * 0.88);
    expect(heightOf(12, 12)).toBeLessThan(1);
  });

  test('the axis runs to V8 or the hardest grade if higher', () => {
    expect(axisTop(dna({ skills: [skill({ level: 4, tip: 5 })] }))).toBe(8);
    expect(axisTop(dna({ skills: [skill({ level: 9, tip: 11 })] }))).toBe(11);
  });

  test('every strand has six cords in skill order, filled with empty tallies', () => {
    const cords = strandCords(dna({ skills: [skill({ level: 4, tip: 5, sends: 4 })] }), 'holds');
    expect(cords.map((c) => c.id)).toEqual(['holds-jug', 'holds-sidepull', 'holds-crimp', 'holds-pinch', 'holds-sloper', 'holds-pocket']);
    expect(cords[2]!.level).toBe(4);
    expect(cords[0]!.sends).toBe(0);
  });

  test('at most twelve links are drawn, hardest first as given', () => {
    const links = Array.from({ length: 15 }, (_, i) => ({ a: 'terrain-slab' as const, b: 'holds-jug' as const, grade: 15 - i }));
    expect(drawnLinks(links)).toHaveLength(12);
    expect(drawnLinks(links)[0]!.grade).toBe(15);
  });

  test('the tapped bar says the best send and the next step in plain words', () => {
    expect(skillDetail(skill({ level: 4, tip: 5, sends: 6, next: { count: 2, of: 3, grade: 5 } }))).toBe(
      'Best send V5. 2 of 3 V5 sends to reach Crimp V5. 6 climbs.',
    );
    expect(skillDetail(skill({ tip: 2, sends: 2, next: { count: 2, of: 3, grade: 2 } }))).toBe('Best send V2. 2 of 3 sends to V2. 2 climbs.');
    expect(skillDetail(skill({}))).toBe('No tagged sends yet.');
  });

  test('the heading names the style, or says how far it is', () => {
    expect(dnaHeading(dna({}))).toEqual({ title: 'Overhang crimper', note: null });
    expect(dnaHeading(dna({ state: 'forming', style: null, taggedSends: 4 }))).toEqual({ title: 'Still forming', note: '4 of 10 tagged sends' });
    expect(dnaHeading(dna({ state: 'no_cap', cap: null }))).toEqual({ title: 'No DNA yet', note: 'Check in and send one climb to start your DNA.' });
  });
});
