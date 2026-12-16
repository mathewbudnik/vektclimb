import { describe, expect, it } from 'vitest';
import type { SetterColor, SetterReportClimbs } from '@vekt/shared';
import { colourStacks, filterClimbs, gradeCounts, paintOf, rangeOf, sortClimbs, stiffnessLabel, topStyles } from './reports';

type Row = SetterReportClimbs['climbs'][number];
const row = (id: string, over: Partial<Row> = {}): Row => ({
  id,
  wallName: 'Wall',
  colorId: null,
  colorName: null,
  hex: null,
  hex2: null,
  grade: 3,
  consensus: null,
  stiffness: null,
  sends: 0,
  tries: 0,
  ageDays: 0,
  setters: [],
  ...over,
});
const ids = (rows: Row[]) => rows.map((r) => r.id);

describe('stiffnessLabel', () => {
  it('says which way the climbers voted', () => {
    expect(stiffnessLabel(1)).toBe('+1 harder than set');
    expect(stiffnessLabel(3)).toBe('+3 harder than set');
    expect(stiffnessLabel(-1)).toBe('−1 easier than set');
    expect(stiffnessLabel(0)).toBe('as set');
  });
  it('is blank when there is no consensus', () => {
    expect(stiffnessLabel(null)).toBe('');
  });
});

describe('sortClimbs', () => {
  const rows = [row('a', { sends: 5, tries: 1, stiffness: 1, ageDays: 10, grade: 4 }), row('b', { sends: 0, tries: 9, stiffness: -2, ageDays: 40, grade: null }), row('c', { sends: 2, tries: 0, stiffness: null, ageDays: 3, grade: 2 })];
  it('sorts numbers both ways', () => {
    expect(ids(sortClimbs(rows, 'sends', 'desc'))).toEqual(['a', 'c', 'b']);
    expect(ids(sortClimbs(rows, 'sends', 'asc'))).toEqual(['b', 'c', 'a']);
    expect(ids(sortClimbs(rows, 'tries', 'desc'))).toEqual(['b', 'a', 'c']);
    expect(ids(sortClimbs(rows, 'age', 'desc'))).toEqual(['b', 'a', 'c']);
  });
  it('keeps climbs with no stiffness or grade last in either direction', () => {
    expect(ids(sortClimbs(rows, 'stiffness', 'desc'))).toEqual(['a', 'b', 'c']);
    expect(ids(sortClimbs(rows, 'stiffness', 'asc'))).toEqual(['b', 'a', 'c']);
    expect(ids(sortClimbs(rows, 'grade', 'asc'))).toEqual(['c', 'a', 'b']);
    expect(ids(sortClimbs(rows, 'grade', 'desc'))).toEqual(['a', 'c', 'b']);
  });
  it('keeps the given order for ties and does not change its input', () => {
    const tied = [row('x', { sends: 1 }), row('y', { sends: 1 }), row('z', { sends: 1 })];
    expect(ids(sortClimbs(tied, 'sends', 'desc'))).toEqual(['x', 'y', 'z']);
    expect(ids(sortClimbs(tied, 'sends', 'asc'))).toEqual(['x', 'y', 'z']);
    expect(ids(rows)).toEqual(['a', 'b', 'c']);
  });
});

describe('filterClimbs', () => {
  const rows = [row('none'), row('hard', { sends: 1, stiffness: 2 }), row('easy', { tries: 3, stiffness: -1 }), row('even', { sends: 4, stiffness: 0 })];
  it('filters by quick filter', () => {
    expect(ids(filterClimbs(rows, 'untried'))).toEqual(['none']);
    expect(ids(filterClimbs(rows, 'harder'))).toEqual(['hard']);
    expect(ids(filterClimbs(rows, 'easier'))).toEqual(['easy']);
    expect(ids(filterClimbs(rows, null))).toHaveLength(4);
  });
});

describe('rangeOf', () => {
  it('counts 8 weeks as 56 days ending today', () => {
    expect(rangeOf('8w', '2026-12-07')).toEqual({ from: '2026-10-13', to: '2026-12-07' });
  });
  it('goes back 3 months, clamping the day', () => {
    expect(rangeOf('3m', '2026-12-07')).toEqual({ from: '2026-09-07', to: '2026-12-07' });
    expect(rangeOf('3m', '2026-05-31')).toEqual({ from: '2026-02-28', to: '2026-05-31' });
  });
  it('starts the year on 1 January', () => {
    expect(rangeOf('year', '2026-12-07')).toEqual({ from: '2026-01-01', to: '2026-12-07' });
  });
});

describe('topStyles', () => {
  it('ranks by count then name, keeps three, and drops zeros', () => {
    expect(topStyles({ 'holds-crimp': 4, 'movement-dyno': 4, 'holds-sloper': 9, 'holds-pinch': 1, 'holds-jug': 0 })).toEqual([
      ['holds-sloper', 9],
      ['holds-crimp', 4],
      ['movement-dyno', 4],
    ]);
  });
});

describe('paintOf', () => {
  const tiger: SetterColor = { id: 't', name: 'Tiger', hex: '#ff8800', hex2: '#000000', gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' };
  it('uses the gym colour by id, so a two-tone hold keeps its second colour', () => {
    expect(paintOf([tiger], { colorId: 't', name: 'Tiger', hex: '#ff8800', hex2: '#000000' })).toBe(tiger);
  });
  it('does not match by name: a row with no colour id wears its own hex and second hex', () => {
    expect(paintOf([tiger], { colorId: null, name: 'Tiger', hex: '#ff8800', hex2: '#111111' })).toEqual({ name: 'Tiger', hex: '#ff8800', hex2: '#111111' });
  });
  it('falls back to the row’s own name and hex, or nothing for no colour', () => {
    expect(paintOf([tiger], { colorId: 'gone', name: 'Retired', hex: '#123456' })).toEqual({ name: 'Retired', hex: '#123456', hex2: null });
    expect(paintOf([tiger], { colorId: null, name: null, hex: null })).toBeUndefined();
  });
});

describe('colourStacks', () => {
  const col = (id: string, name: string, hex: string, sort: number): SetterColor => ({ id, name, hex, hex2: null, gradeStart: null, gradeEnd: null, sort, family: 'warm' });
  const gymColours = [col('blu', 'Blue', '#0000ff', 1), col('yel', 'Yellow', '#ffff00', 0)];
  const row = (grade: number | null, colorId: string | null, hex: string, colorName: string | null = null) => ({ grade, colorId, colorName, hex, hex2: null });

  it('counts each grade’s climbs by colour, in the gym’s colour order, unknown colours last', () => {
    const out = colourStacks([row(3, 'blu', '#0000ff'), row(3, null, '#ff8800'), row(3, 'yel', '#ffff00'), row(3, 'blu', '#0000ff'), row(null, 'yel', '#ffff00')], gymColours);
    expect(out['3']!.map((s) => [s.name, s.count])).toEqual([['Yellow', 1], ['Blue', 2], ['#ff8800', 1]]);
    expect(out.none!.map((s) => s.key)).toEqual(['yel']);
  });
});

describe('gradeCounts', () => {
  it('counts climbs per grade, "none" for no grade', () => {
    expect(gradeCounts([{ grade: 3 }, { grade: 3 }, { grade: null }, { grade: 0 }])).toEqual({ '3': 2, none: 1, '0': 1 });
  });
});
