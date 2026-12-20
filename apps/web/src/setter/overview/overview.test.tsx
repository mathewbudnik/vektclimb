// The Gym overview: the stats' numbers, the charts, the wall card and the page.
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterColor, SetterDue, SetterFloor } from '@vekt/shared';
import { GymOverview } from './GymOverview';
import { gymStats } from './stats';
import { ColourChart, GradeChart } from './StatsCharts';
import { WallCard } from './WallCard';
import { markPaint } from '../Swatch';
import { WallThumb } from '../WallThumb';

const colour = (id: string, name: string, hex: string, hex2: string | null = null): SetterColor => ({ id, name, hex, hex2, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' }) as SetterColor;
const COLORS = [colour('red', 'Red', '#e11d48'), colour('black', 'Black', '#111111'), colour('duo', 'Pink and white', '#ff66aa', '#ffffff')];

type FloorWall = SetterFloor['walls'][number];
const fw = (id: string, climbs: [string | null, number | null][], polyline: [number, number][] = [[0, 0], [40, 10], [80, 0]]): FloorWall => ({
  id, name: id, polyline, zone: null, labelAt: [0, 0], parts: null, setDate: 1, pending: false,
  climbs: climbs.map(([colorId, grade], i) => ({ id: `${id}-${i}`, colorId, grade, pin: null })),
});
const floorOf = (...walls: FloorWall[]): SetterFloor => ({ floorLines: [], pads: [], walls });

type DueWall = SetterDue['walls'][number];
const dw = (over: Partial<DueWall> = {}): DueWall => ({
  id: 'w1', name: 'Hummingbird 11', setDate: Date.UTC(2026, 9, 1, 12), ageDays: 68, rotationWeeks: 8, ownRotation: null, stretchSize: 4, daysLeft: -12, climbs: 17, pendingDate: null, ...over,
});

const boulder = () => 'boulder' as const;

async function render(el: ReactNode): Promise<string> {
  const root = createRootRoute({ component: () => <>{el}</> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ['/'] }) });
  await router.load();
  return renderToStaticMarkup(<RouterProvider router={router} />);
}

describe('gymStats', () => {
  it('counts each grade by colour, in the gym’s colour order, and reaches V10 on a small gym', () => {
    const [s] = gymStats(floorOf(fw('a', [['black', 2], ['red', 2], ['red', 2], ['red', 0]]), fw('b', [['black', 4]])), COLORS, boulder);
    expect(s!.total).toBe(5);
    expect(s!.bars.map((b) => b.grade)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(s!.bars[2]).toMatchObject({ total: 3, parts: [{ paint: { key: 'red' }, count: 2 }, { paint: { key: 'black' }, count: 1 }] });
    expect(s!.colours.map((c) => [c.paint.name, c.count])).toEqual([['Red', 3], ['Black', 2]]);
  });
  it('gives climbs with no grade their own bar, and no or retired colours a bar called Other', () => {
    const [s] = gymStats(floorOf(fw('a', [[null, 3], ['gone', null], ['red', 12]])), COLORS, boulder);
    expect(s!.bars.at(-1)).toMatchObject({ grade: null, total: 1, parts: [{ paint: { key: 'other', hex: null }, count: 1 }] });
    expect(s!.bars.at(-2)!.grade).toBe(12);
    expect(s!.colours.at(-1)).toMatchObject({ paint: { name: 'Other' }, count: 2 });
    expect(s!.bars.reduce((n, b) => n + b.total, 0)).toBe(s!.total);
  });
  it('counts routes apart from boulders, from the easiest route grade up', () => {
    const stats = gymStats(floorOf(fw('b', [['red', 5]]), fw('r', [['red', 5], ['black', 8]])), COLORS, (id) => (id === 'r' ? 'rope' : 'boulder'));
    expect(stats.map((s) => [s.kind, s.total])).toEqual([['boulder', 1], ['rope', 2]]);
    expect(stats[1]!.bars.map((b) => b.grade)).toEqual([5, 6, 7, 8]);
  });
  it('leaves out a kind with nothing up', () => {
    expect(gymStats(floorOf(fw('a', [])), COLORS, boulder)).toEqual([]);
  });
});

describe('the charts', () => {
  it('the grade chart names each grade with its count and paints a block per colour', () => {
    const [s] = gymStats(floorOf(fw('a', [['red', 2], ['duo', 2], [null, null]])), COLORS, boulder);
    const html = renderToStaticMarkup(<GradeChart bars={s!.bars} kind="boulder" />);
    expect(html).toContain('Climbs per grade, split by hold colour: V2 2, V? 1');
    expect(html).toContain('title="V2 Red: 1"');
    expect(html).toContain(`linear-gradient(135deg, ${markPaint('#ff66aa')} 50%, ${markPaint('#ffffff')} 50%)`);
    expect(html).toContain('data-colour="other"');
  });
  it('a route chart writes 5.x grades', () => {
    const [s] = gymStats(floorOf(fw('r', [['red', 7], ['red', 0]])), COLORS, () => 'rope');
    const html = renderToStaticMarkup(<GradeChart bars={s!.bars} kind="rope" />);
    expect(html).toContain('5.Intro 1, 5.10a 1');
    expect(html).toContain('>10a<');
    expect(html).not.toContain('V7');
  });
  it('draws a previous set at 30 % behind the bars, and over them when stacked', () => {
    const [now] = gymStats(floorOf(fw('a', [['red', 3]])), COLORS, boulder);
    const [old] = gymStats(floorOf(fw('b', [['black', 3], ['black', 12]])), COLORS, boulder);
    const behind = renderToStaticMarkup(<GradeChart bars={now!.bars} ghost={old!.bars} kind="boulder" />);
    expect(behind).toContain('data-ghost="behind"');
    expect(behind).toContain('opacity:0.3');
    expect(behind).toContain('>V12<'); // a grade only the previous set has still gets its column
    const stacked = renderToStaticMarkup(<GradeChart bars={now!.bars} ghost={old!.bars} stackGhost kind="boulder" />);
    expect(stacked).toContain('data-ghost="stacked"');
    expect(stacked).not.toContain('data-ghost="behind"');
    expect(stacked).toContain('V3 2'); // the stacked total is the column's count
  });
  it('marks each target with Plastic’s verdict, and leaves the chart as it was without targets', () => {
    const [s] = gymStats(floorOf(fw('a', [['red', 3], ['red', 3], ['red', 4]])), COLORS, boulder);
    const html = renderToStaticMarkup(<GradeChart bars={s!.bars} kind="boulder" targets={{ 3: 2, 4: 3, 5: 1 }} />);
    expect(html).toContain('title="V3 on target (2 of 2)"');
    expect(html).toContain('title="V4 off target (1 of 3)"');
    expect(html).toContain('title="V5 off target (0 of 1)"');
    expect(renderToStaticMarkup(<GradeChart bars={s!.bars} kind="boulder" />)).not.toContain('target (');
  });
  it('the colour chart shows a count under each colour’s name', () => {
    const [s] = gymStats(floorOf(fw('a', [['red', 2], ['red', 3], ['black', 2]])), COLORS, boulder);
    const html = renderToStaticMarkup(<ColourChart colours={s!.colours} />);
    expect(html).toContain('title="Red: 2"');
    expect(html).toContain('title="Black: 1"');
  });
});

describe('WallCard', () => {
  it('shows the VEKT name, the count, the set date, the outline and the age in its colour, and opens the wall', async () => {
    const html = await render(<ul><WallCard slug="sst" wall={dw()} polyline={[[0, 0], [40, 10], [80, 0]]} /></ul>);
    expect(html).toContain('Hummingbird 11');
    expect(html).toContain('17 climbs');
    expect(html).toContain('Set 1 Oct 2026');
    expect(html).toContain('href="/setter/sst/wall/w1"');
    expect(html).toContain('data-outline');
    expect(html).toContain('data-age="red"');
    expect(html).toContain('9+ weeks old');
  });
  it('states the age as a fact: no due, overdue or days-left wording', async () => {
    const html = await render(<ul><WallCard slug="sst" wall={dw()} polyline={[]} /><WallCard slug="sst" wall={dw({ id: 'w2', ageDays: 30, daysLeft: 26 })} polyline={[]} /></ul>);
    expect(html).not.toMatch(/\bdue\b|overdue|days? left|late/i);
    expect(html).toContain('data-age="orange"');
  });
  it('a fresh set is grey, and a wall with nothing up says so', async () => {
    const html = await render(<ul><WallCard slug="sst" wall={dw({ ageDays: 3 })} polyline={[]} /><WallCard slug="sst" wall={dw({ id: 'w2', setDate: null, ageDays: null, climbs: 0 })} polyline={[]} /></ul>);
    expect(html).toContain('3 days old');
    expect(html).toContain('Nothing up');
    expect(html).toContain('0 climbs');
    expect(html).not.toContain('data-age="red"');
  });
  it('admins get the wall’s settings button, outside the link; a planned set links to its day', async () => {
    const html = await render(<ul><WallCard slug="sst" wall={dw({ pendingDate: Date.UTC(2026, 11, 12, 12) })} polyline={[]} onEdit={() => undefined} /></ul>);
    expect(html).toContain('aria-label="Edit Hummingbird 11 settings"');
    expect(html).toContain('Planned 12 Dec 2026');
    expect(html).toContain('/setter/sst/day/2026-12-12');
    expect(html).not.toMatch(/<a [^>]*>(?:(?!<\/a>).)*<button/);
  });
  it('draws no outline for a wall without a line, and a straight wall still gets a box', () => {
    expect(renderToStaticMarkup(<WallThumb polyline={[[1, 1]]} />)).toBe('');
    const thumb = renderToStaticMarkup(<WallThumb polyline={[[0, 5], [50, 5]]} />);
    expect(thumb).toContain('data-wall-thumb');
    expect(thumb.match(/<polygon/g)!.length).toBeGreaterThanOrEqual(4);
  });
});

describe('GymOverview', () => {
  const floor = floorOf(fw('w1', [['red', 2], ['black', 3]]), fw('w2', [['red', 4]]));
  const walls = [dw({ climbs: 2 }), dw({ id: 'w2', name: 'Comp Wall 17', climbs: 1, ageDays: 5 })];
  it('shows the stats, then a card per wall in the order given', async () => {
    const html = await render(<GymOverview slug="sst" walls={walls} floor={floor} colors={COLORS} kindOf={boulder} />);
    expect(html.indexOf('Stats')).toBeLessThan(html.indexOf('Walls'));
    expect(html.replace(/<!-- -->/g, '')).toContain('3 climbs');
    expect(html.indexOf('Hummingbird 11')).toBeLessThan(html.indexOf('Comp Wall 17'));
    expect(html.match(/data-outline/g)).toHaveLength(2);
    expect(html).toContain('Boulders');
  });
  it('names the kinds when the gym has boulders and routes', async () => {
    const html = await render(<GymOverview slug="katy" walls={walls} floor={floor} colors={COLORS} kindOf={(id) => (id === 'w2' ? 'rope' : 'boulder')} />);
    expect(html).toContain('Boulders');
    expect(html).toContain('Routes');
    expect(html).toContain('5.7 1');
  });
  it('shows the cards while the stats load, and says when nothing is up', async () => {
    expect(await render(<GymOverview slug="sst" walls={walls} floor={undefined} colors={COLORS} kindOf={boulder} />)).toContain('Loading the stats…');
    const empty = walls.map((w) => ({ ...w, climbs: 0 }));
    expect(await render(<GymOverview slug="sst" walls={empty} floor={floorOf()} colors={COLORS} kindOf={boulder} />)).toContain('No climbs are up.');
  });
  it('does not say nothing is up when the cards count climbs the map’s read lacks (a gym still on Plastic)', async () => {
    const html = await render(<GymOverview slug="sst" walls={walls} floor={floorOf()} colors={COLORS} kindOf={boulder} />);
    expect(html).not.toContain('No climbs are up.');
    expect(html).toContain('The charts count climbs set in VEKT, and none of those are up.');
  });
});
