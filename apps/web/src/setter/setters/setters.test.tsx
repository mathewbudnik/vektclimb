// The Setters page: a card's numbers, and the card as drawn.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterCards, SetterColor } from '@vekt/shared';
import { SetterCard } from './SetterCard';
import { setterCardViews } from './setterCards';

const colour = (id: string, name: string, hex: string): SetterColor => ({ id, name, hex, hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' }) as SetterColor;
const COLORS = [colour('red', 'Red', '#e11d48'), colour('black', 'Black', '#111111')];
type Cell = SetterCards['setters'][number]['cells'][number];
const cell = (kind: Cell['kind'], grade: number | null, colorId: string | null, count: number): Cell => ({ kind, grade, colorId, count });
const one = (cells: Cell[], over: Partial<SetterCards['setters'][number]> = {}) =>
  setterCardViews({ setters: [{ staffId: 'a', name: 'Test Setter', onTeam: true, cells, ...over }] }, COLORS)[0]!;

describe('setterCardViews', () => {
  it('adds up a setter’s climbs and finds the grade and colour they set most', () => {
    const v = one([cell('boulder', 4, 'red', 3), cell('boulder', 4, 'black', 2), cell('boulder', 2, 'black', 4)]);
    expect(v.total).toBe(9);
    expect(v.kinds).toHaveLength(1);
    const k = v.kinds[0]!;
    expect(k.topGrade).toBe(4);
    expect(k.topColour?.name).toBe('Black');
    expect(k.bars.find((b) => b.grade === 4)).toMatchObject({ total: 5, parts: [{ count: 3 }, { count: 2 }] });
    expect(k.bars.map((b) => b.grade)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('takes the easier grade and the gym’s first colour on a tie', () => {
    const k = one([cell('boulder', 5, 'black', 2), cell('boulder', 3, 'red', 2)]).kinds[0]!;
    expect(k.topGrade).toBe(3);
    expect(k.topColour?.name).toBe('Red');
  });

  it('keeps boulders and routes apart, boulders first', () => {
    const v = one([cell('rope', 9, 'red', 2), cell('boulder', 9, 'red', 1)]);
    expect(v.total).toBe(3);
    expect(v.kinds.map((k) => [k.kind, k.total, k.topGrade])).toEqual([['boulder', 1, 9], ['rope', 2, 9]]);
  });

  it('has no most-set grade or colour when no climb carries one, and no kinds with no climbs', () => {
    const k = one([cell('boulder', null, null, 2), cell('boulder', null, 'retired', 1)]).kinds[0]!;
    expect([k.total, k.topGrade, k.topColour]).toEqual([3, null, null]);
    expect(one([])).toMatchObject({ total: 0, kinds: [] });
  });
});

describe('SetterCard', () => {
  it('shows the three figures and the grade chart', () => {
    const html = renderToStaticMarkup(<SetterCard setter={one([cell('boulder', 4, 'red', 3), cell('boulder', 2, 'black', 1)])} />);
    expect(html).toContain('Test Setter');
    expect(html).toMatch(/>4<\/dd><dt[^>]*>Boulders</);
    expect(html).toMatch(/>V4<\/dd><dt[^>]*>Most-set grade</);
    expect(html).toContain('Red</span></dd>');
    expect(html).toContain('Climbs per grade, split by hold colour: V2 1, V4 3');
    expect(html).not.toContain('No longer on the team');
  });

  it('reads route grades as 5.x and says "Route" for one', () => {
    const html = renderToStaticMarkup(<SetterCard setter={one([cell('rope', 9, 'red', 1)])} />);
    expect(html).toMatch(/>1<\/dd><dt[^>]*>Route</);
    expect(html).toMatch(/>5\.[0-9a-d+-]+<\/dd><dt[^>]*>Most-set grade</);
    expect(html).not.toMatch(/>V9</);
  });

  it('shows 0 climbs and no chart for a setter with none, and marks someone who has left', () => {
    const html = renderToStaticMarkup(<SetterCard setter={one([], { onTeam: false })} />);
    expect(html).toMatch(/>0<\/dd><dt[^>]*>Climbs</);
    expect(html).not.toContain('role="img"');
    expect(html).toContain('No longer on the team');
  });
});
