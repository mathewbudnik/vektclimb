// The Setters page: a card's numbers, and the card as drawn.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterCards, SetterColor, WallKind } from '@vekt/shared';
import { SetterCard } from './SetterCard';
import { anyCredited, setterCardViews } from './setterCards';

const colour = (id: string, name: string, hex: string): SetterColor => ({ id, name, hex, hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' }) as SetterColor;
const COLORS = [colour('red', 'Red', '#e11d48'), colour('black', 'Black', '#111111')];
type Setter = SetterCards['setters'][number];
type Cell = Setter['cells'][number];
const cell = (kind: Cell['kind'], grade: number | null, colorId: string | null, count: number, gems = 0): Cell => ({ kind, grade, colorId, count, gems });
const setter = (cells: Cell[], over: Partial<Setter> = {}): Setter => ({ staffId: 'a', name: 'Test Setter', onTeam: true, cells, ...over });
const one = (cells: Cell[], kind: WallKind = 'boulder', over: Partial<Setter> = {}) => setterCardViews({ setters: [setter(cells, over)] }, COLORS, kind)[0]!;

describe('setterCardViews', () => {
  it('adds up a setter’s climbs and finds the grade and colour they set most', () => {
    const v = one([cell('boulder', 4, 'red', 3), cell('boulder', 4, 'black', 2), cell('boulder', 2, 'black', 4)]);
    expect(v.total).toBe(9);
    const s = v.stats!;
    expect(s.topGrade).toBe(4);
    expect(s.topColour?.name).toBe('Black');
    expect(s.bars.find((b) => b.grade === 4)).toMatchObject({ total: 5, parts: [{ count: 3 }, { count: 2 }] });
    expect(s.bars.map((b) => b.grade)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('takes the easier grade and the gym’s first colour on a tie', () => {
    const s = one([cell('boulder', 5, 'black', 2), cell('boulder', 3, 'red', 2)]).stats!;
    expect(s.topGrade).toBe(3);
    expect(s.topColour?.name).toBe('Red');
  });

  it('counts gems per colour in the gym’s colour order', () => {
    const s = one([cell('boulder', 5, 'black', 4, 2), cell('boulder', 3, 'black', 1, 1), cell('boulder', 3, 'red', 2, 1), cell('rope', 3, 'red', 2, 2)]).stats!;
    expect(s.gems.map((g) => [g.paint.name, g.count])).toEqual([['Red', 1], ['Black', 3]]);
    expect(one([cell('boulder', 5, 'black', 4)]).stats!.gems).toEqual([]);
  });

  it('shows one kind at a time and orders the cards by that kind’s climbs', () => {
    const read = { setters: [setter([cell('boulder', 9, 'red', 5), cell('rope', 9, 'red', 1)], { staffId: 'a' }), setter([cell('rope', 4, 'red', 3)], { staffId: 'b' })] };
    expect(setterCardViews(read, COLORS, 'boulder').map((v) => [v.staffId, v.total])).toEqual([['a', 5], ['b', 0]]);
    expect(setterCardViews(read, COLORS, 'rope').map((v) => [v.staffId, v.total])).toEqual([['b', 3], ['a', 1]]);
    expect(setterCardViews(read, COLORS, 'boulder')[1]!.stats).toBeNull();
  });

  it('has no most-set grade or colour when no climb carries one', () => {
    const v = one([cell('boulder', null, null, 2), cell('boulder', null, 'retired', 1)]);
    expect([v.total, v.stats!.topGrade, v.stats!.topColour]).toEqual([3, null, null]);
  });

  it('knows when nobody is credited on anything', () => {
    expect(anyCredited({ setters: [setter([])] })).toBe(false);
    expect(anyCredited({ setters: [setter([]), setter([cell('rope', 1, null, 1)])] })).toBe(true);
  });
});

describe('SetterCard', () => {
  it('shows the three figures, the grade chart and the gems', () => {
    const html = renderToStaticMarkup(<SetterCard setter={one([cell('boulder', 4, 'red', 3, 2), cell('boulder', 2, 'black', 1)])} />);
    expect(html).toContain('Test Setter');
    expect(html).toMatch(/>4<\/dd><dt[^>]*>Boulders</);
    expect(html).toMatch(/>V4<\/dd><dt[^>]*>Most-set grade</);
    expect(html).toContain('Red</span></dd>');
    expect(html).toContain('Climbs per grade, split by hold colour: V2 1, V4 3');
    expect(html).toContain('data-gems="2"');
    expect(html).toContain('title="Red: 2"');
    expect(html).not.toContain('No longer on the team');
  });

  it('says 0 gems for a setter with climbs and none of them gems', () => {
    expect(renderToStaticMarkup(<SetterCard setter={one([cell('boulder', 4, 'red', 3)])} />)).toMatch(/data-gems="0".*Gems<\/span><span[^>]*>0</);
  });

  it('reads route grades as 5.x and says "Route" for one', () => {
    const html = renderToStaticMarkup(<SetterCard setter={one([cell('rope', 9, 'red', 1)], 'rope')} />);
    expect(html).toMatch(/>1<\/dd><dt[^>]*>Route</);
    expect(html).toMatch(/>5\.[0-9a-d+-]+<\/dd><dt[^>]*>Most-set grade</);
    expect(html).not.toMatch(/>V9</);
  });

  it('shows 0 and no chart for a setter with none of the kind, and marks someone who has left', () => {
    const html = renderToStaticMarkup(<SetterCard setter={one([cell('boulder', 4, 'red', 3)], 'rope', { onTeam: false })} />);
    expect(html).toMatch(/>0<\/dd><dt[^>]*>Routes</);
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain('Gems');
    expect(html).toContain('No longer on the team');
  });
});
