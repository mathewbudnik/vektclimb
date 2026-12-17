import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { distributionOf, planDay, plasticWallIdOf, setNameOf, wallPointOf, type DayInput, type PlasticLookup } from '../src/plastic/dayPlan';
import { placeOnLayer } from '../src/plastic/place';

// The live 2026-12-15 day and the Plastic ids read that night (tools/plastic-day; no per-colour grade lists).
const read = <T>(name: string): T => JSON.parse(readFileSync(join(__dirname, '../../../tools/plastic-day', name), 'utf8')) as T;
const lookup = read<PlasticLookup>('sst-lookup-2026-12-15.json');
const day = read<DayInput>('sst-day-2026-12-15.json');

describe('wallPointOf', () => {
  it('undoes placeOnLayer for every Silver Street wall', () => {
    for (const w of lookup.walls) {
      for (const p of [[0, 0], [250, 150], [480, 40], [37.5, 290]] as [number, number][]) {
        const back = wallPointOf(placeOnLayer(p, w.placement), w.placement);
        // placeOnLayer rounds to 0.1 on the layer; walls are drawn at ~0.3 scale, so allow 0.5 in the wall frame.
        expect(Math.abs(back[0] - p[0])).toBeLessThan(0.5);
        expect(Math.abs(back[1] - p[1])).toBeLessThan(0.5);
      }
    }
  });
});

describe('naming', () => {
  it('maps seeded VEKT walls to Plastic ids only', () => {
    expect(plasticWallIdOf('sst', 'sst-w4494')).toBe('4494');
    expect(plasticWallIdOf('sst', 'memorial-w4494')).toBeNull();
    expect(plasticWallIdOf('sst', '6f0c-made-in-vekt')).toBeNull();
  });
  it("names the set the way Plastic's reset form does", () => {
    expect(setNameOf('2026-12-15')).toBe('Dec 15 Set');
    expect(setNameOf('2026-01-03')).toBe('Jan 3 Set');
  });
});

describe('planDay on the live 2026-12-15 day', () => {
  const plans = planDay(day, lookup);
  const h8 = plans.find((p) => p.vektWallName === 'Hummingbird 8')!;
  const h7 = plans.find((p) => p.vektWallName === 'Hummingbird 7')!;

  it('sends only the climbs the crew has taken, left to right', () => {
    expect(h8.plasticWallId).toBe('4494');
    expect(h8.plasticWallName).toBe('Zone 8');
    expect(h8.climbs.map((c) => `${c.colour} ${c.grade}`)).toEqual(['Green V0', 'Pink V11', 'Black V4', 'Purple V8']);
    expect(h8.skipped).toHaveLength(8);
    expect(h8.skipped.every((s) => s.reason === 'not taken yet (no spot, no setter)')).toBe(true);
    expect(h7.climbs).toHaveLength(0);
  });

  it("uses Plastic's own ids and puts every dot inside the wall's drawing", () => {
    expect(h8.climbs[0]).toMatchObject({ circuitId: '422', gradeId: '2' }); // Green, v0
    expect(h8.climbs[1]).toMatchObject({ circuitId: '419', gradeId: '13' }); // Pink, v11
    for (const c of h8.climbs) {
      const [x, y] = c.location!.split(',').map(Number) as [number, number];
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(500);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(300);
    }
  });

  it('builds the count grid for the new set (an old lookup: counts above zero only)', () => {
    expect(distributionOf(h8, lookup.circuits)).toEqual([
      { id: '422', grades: [{ id: '2', count: 1 }] },
      { id: '419', grades: [{ id: '13', count: 1 }] },
      { id: '418', grades: [{ id: '6', count: 1 }] },
      { id: '420', grades: [{ id: '10', count: 1 }] },
    ]);
  });

  it('with includeBank, plans every planned climb too', () => {
    const all = planDay(day, lookup, { includeBank: true });
    expect(all.find((p) => p.vektWallName === 'Hummingbird 7')!.climbs).toHaveLength(15);
    expect(all.find((p) => p.vektWallName === 'Hummingbird 8')!.climbs.filter((c) => c.location === null)).toHaveLength(8);
  });
});

describe('planDay refuses rather than guesses', () => {
  const base: DayInput = {
    date: '2026-12-15',
    colors: [
      { id: 'teal', name: 'Teal', hex: '#00ffee', hex2: null },
      { id: 'red', name: 'Red', hex: '#FC0D1B', hex2: null },
    ],
    walls: [
      {
        id: 'sst-w4494',
        name: 'Hummingbird 8',
        set: {
          id: 's1',
          status: 'pending',
          climbs: [
            { id: 'a', colorId: 'teal', grade: 3, status: 1, pin: [560, 330], stretch: 0, pos: 0, setters: 1, stripped: false },
            { id: 'b', colorId: 'red', grade: null, status: 1, pin: [560, 330], stretch: 0, pos: 1, setters: 1, stripped: false },
            { id: 'c', colorId: 'red', grade: 17, status: 1, pin: [560, 330], stretch: 0, pos: 2, setters: 1, stripped: false },
            { id: 'd', colorId: 'red', grade: 3, status: 1, pin: [900, 10], stretch: 0, pos: 3, setters: 1, stripped: false },
            { id: 'e', colorId: 'red', grade: 3, status: 1, pin: null, stretch: null, pos: null, setters: 0, stripped: true },
          ],
        },
      },
      { id: 'sst-made-here', name: 'New wall', set: { id: 's2', status: 'pending', climbs: [] } },
      { id: 'sst-w4493', name: 'Hummingbird 7', set: { id: 's3', status: 'current', climbs: [] } },
    ],
  };
  const plans = planDay(base, lookup);

  it('lists unmatched colours and grades as not sent', () => {
    const p = plans[0]!;
    expect(p.skipped).toEqual([
      { setterClimbId: 'a', reason: 'colour Teal has no Plastic colour' },
      { setterClimbId: 'b', reason: 'no grade' },
      { setterClimbId: 'c', reason: 'grade V17 is not a Plastic grade' },
    ]);
    // Hex case doesn't matter; a dot off the wall's drawing is left for placing by hand; stripped climbs are ignored.
    expect(p.climbs).toEqual([{ setterClimbId: 'd', colour: 'Red', circuitId: '417', grade: 'V3', gradeId: '5', location: null }]);
  });

  it("sends no grade as Plastic's v? only when asked", () => {
    const p = planDay(base, lookup, { ungradedAsUnknown: true })[0]!;
    expect(p.climbs[0]).toMatchObject({ setterClimbId: 'b', grade: 'V?', gradeId: '16' });
  });

  it("skips a grade the Plastic colour doesn't allow, and sends every colour's full grid like the reset form", () => {
    const red = { ...lookup.circuits.find((c) => c.id === '417')!, grades: [{ id: '2', name: 'v0' }, { id: '5', name: 'v3' }] };
    const black = { ...lookup.circuits.find((c) => c.id === '418')!, grades: [{ id: '2', name: 'v0' }] };
    const withGrades: PlasticLookup = { ...lookup, circuits: [red, black] };
    const one = { ...base, walls: [{ ...base.walls[0]!, set: { ...base.walls[0]!.set!, climbs: [
      { id: 'x', colorId: 'red', grade: 3, status: 1, pin: null, stretch: 0, pos: 0, setters: 1, stripped: false },
      { id: 'y', colorId: 'red', grade: 5, status: 1, pin: null, stretch: 0, pos: 1, setters: 1, stripped: false },
    ] } }] };
    const p = planDay(one, withGrades)[0]!;
    expect(p.skipped).toEqual([{ setterClimbId: 'y', reason: "Plastic's Red has no V5" }]);
    expect(distributionOf(p, withGrades.circuits)).toEqual([
      { id: '417', grades: [{ id: '2', count: 0 }, { id: '5', count: 1 }] },
      { id: '418', grades: [{ id: '2', count: 0 }] },
    ]);
  });

  it('refuses walls with no Plastic twin, and plans a set already published in VEKT that day', () => {
    expect(plans).toHaveLength(3);
    expect(plans[1]!.refused).toBe('made in VEKT, no Plastic wall');
    expect(plans[2]).toMatchObject({ vektWallId: 'sst-w4493', plasticWallId: '4493', climbs: [] });
  });
});
