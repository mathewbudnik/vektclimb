import type { Pt, SprayRole } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Legend, ProblemLayer } from './ProblemLayer';

const photo = { width: 2048, height: 1536 };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sq = (x: number, y: number): Pt[] => [[x, y], [x + 0.08, y], [x + 0.08, y + 0.08], [x, y + 0.08]];
const mk = (n: number, role: SprayRole, removed = false) => ({ id: id(n), role, points: sq(0.05 + n * 0.1, 0.2), removed });
const render = (over: Partial<Parameters<typeof ProblemLayer>[0]> = {}) =>
  renderToStaticMarkup(<ProblemLayer holds={[mk(1, 'start'), mk(2, 'hand'), mk(3, 'foot'), mk(4, 'finish')]} photo={photo} k={0.5} dim={false} chosen={null} {...over} />);
const count = (h: string, needle: string) => h.split(needle).length - 1;

describe('ProblemLayer', () => {
  it('is one aria-hidden SVG in photo pixels with a mark per hold and its role on it', () => {
    const h = render();
    expect(h).toContain('viewBox="0 0 2048 1536"');
    expect(h).toContain('aria-hidden="true"');
    for (const r of ['start', 'hand', 'foot', 'finish']) expect(h).toContain(`data-role="${r}"`);
    expect(count(h, 'data-hold="')).toBe(4);
    expect(h).toContain('vector-effect="non-scaling-stroke"');
  });
  it('a single start hold gets two tails and an S badge; a finish gets a double outline and a T', () => {
    const h = render();
    expect(count(h, 'data-tail')).toBe(2);
    expect(count(h, 'data-badge="S"')).toBe(1);
    expect(count(h, 'data-badge="T"')).toBe(1);
    expect(count(h, 'data-finish-ring')).toBe(1);
  });
  it('two start holds get one tail each', () => {
    const h = render({ holds: [mk(1, 'start'), mk(2, 'start'), mk(3, 'finish')] });
    expect(count(h, 'data-tail')).toBe(2);
    expect(count(h, 'data-badge="S"')).toBe(2);
  });
  it('a foot is filled and a hand is not', () => {
    const h = render();
    const foot = h.match(/<g[^>]*data-role="foot"[^>]*>.*?<\/g>/)![0];
    const hand = h.match(/<g[^>]*data-role="hand"[^>]*>.*?<\/g>/)![0];
    expect(foot).toContain('fill-opacity="0.45"');
    expect(hand).not.toContain('fill-opacity');
  });
  it('a removed hold is dashed and marked', () => {
    const h = render({ holds: [mk(1, 'start'), mk(2, 'hand', true), mk(3, 'finish')] });
    expect(count(h, 'data-removed="true"')).toBe(1);
    expect(count(h, 'data-removed="false"')).toBe(2);
    expect(h.match(/<g[^>]*data-removed="true"[^>]*>.*?<\/g>/)![0]).toContain('stroke-dasharray');
  });
  it('hides a badge on a hold that is small on screen', () => {
    expect(render({ k: 0.05 })).not.toContain('data-badge');
  });
  it('dims with one mask hole per problem hold, and not when off', () => {
    const on = render({ dim: true });
    expect(count(on, 'data-dim-hole')).toBe(4);
    expect(on).toContain('data-dim');
    const off = render({ dim: false });
    expect(off).not.toContain('data-dim');
  });
  it('draws the unpicked holds faint when allHolds is given, and not the picked ones twice', () => {
    const all = [mk(1, 'start'), mk(2, 'hand'), mk(5, 'hand'), mk(6, 'hand')].map((h) => ({ id: h.id, points: h.points }));
    const h = render({ holds: [mk(1, 'start'), mk(2, 'hand')], allHolds: all });
    expect(count(h, 'data-faint')).toBe(2);
    expect(count(h, 'data-hold="')).toBe(4);
    expect(render()).not.toContain('data-faint');
  });
  it('the chosen hold is drawn in the selected style', () => {
    const all = [mk(1, 'start'), mk(5, 'hand')].map((h) => ({ id: h.id, points: h.points }));
    const h = render({ holds: [mk(1, 'start')], allHolds: all, chosen: id(5) });
    expect(h).toContain(`data-chosen="${id(5)}"`);
  });
});

describe('ProblemLayer marks', () => {
  it('a hand outline is three strokes: a light halo, a dark halo, then the ink', () => {
    const h = render({ holds: [mk(2, 'hand')] });
    const g = h.match(/<g[^>]*data-role="hand"[^>]*>.*?<\/g>/)![0];
    const strokes = [...g.matchAll(/<polygon[^>]*stroke="([^"]+)"/g)].map((m) => m[1]);
    expect(strokes).toEqual(['#ffffff', '#000000', '#ffffff']);
    const widths = [...g.matchAll(/<polygon[^>]*stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(widths[0]).toBeGreaterThan(widths[1]!);
    expect(widths[1]).toBeGreaterThan(widths[2]!);
  });
  it('a start tail has the same three strokes', () => {
    const h = render({ holds: [mk(1, 'start'), mk(3, 'finish')] });
    const tail = h.match(/<g data-tail="true">.*?<\/g>/)![0];
    expect([...tail.matchAll(/<line[^>]*stroke="([^"]+)"/g)].map((m) => m[1])).toEqual(['#ffffff', '#000000', '#b7f7c8']);
  });
  it('unused holds in the picker are 1.5 px, 70% white over a dark halo', () => {
    const all = [mk(5, 'hand')].map((h) => ({ id: h.id, points: h.points }));
    const g = render({ holds: [mk(1, 'start')], allHolds: all }).match(/<g[^>]*data-faint="true"[^>]*>.*?<\/g>/)![0];
    const polys = [...g.matchAll(/<polygon[^>]*>/g)].map((m) => m[0]);
    expect(polys).toHaveLength(2);
    expect(polys[0]).toContain('stroke="#000000"');
    expect(polys[0]).toContain('stroke-width="3.5"');
    expect(polys[1]).toContain('stroke="#ffffff"');
    expect(polys[1]).toContain('stroke-opacity="0.7"');
    expect(polys[1]).toContain('stroke-width="1.5"');
  });
  it('role strokes are 2.5 px and tails 3.5 px', () => {
    const h = render({ holds: [mk(1, 'start'), mk(2, 'hand'), mk(3, 'finish')] });
    const hand = h.match(/<g[^>]*data-role="hand"[^>]*>.*?<\/g>/)![0];
    expect([...hand.matchAll(/<polygon[^>]*stroke-width="([\d.]+)"/g)].map((m) => m[1])).toEqual(['6.5', '4.5', '2.5']);
    expect(h.match(/<g data-tail="true">.*?<\/g>/)![0]).toContain('stroke-width="3.5"');
  });
  it('dims at the ruled 45%', () => {
    expect(render({ holds: [mk(2, 'hand')], dim: true }).match(/<rect[^>]*data-dim[^>]*>/)![0]).toContain('fill-opacity="0.45"');
  });
  it('a chosen hold that already has a role is drawn in the selected style too', () => {
    const h = render({ chosen: id(2) });
    expect(count(h, 'data-chosen-ring')).toBe(1);
    expect(h.match(/<g[^>]*data-role="hand"[^>]*>.*?<\/g>/)![0]).toContain('data-chosen-ring');
    expect(render()).not.toContain('data-chosen-ring');
  });
});

describe('Legend', () => {
  it('draws the four marks with their words', () => {
    const h = renderToStaticMarkup(<Legend />);
    for (const w of ['Start', 'Hand', 'Foot', 'Finish']) expect(h).toContain(w);
    expect(count(h, '<svg')).toBe(4);
    expect(h).toContain('aria-hidden="true"');
  });
});

describe('hold numbers', () => {
  const holds = [{ ...mk(1, 'start'), n: 1 }, { ...mk(2, 'hand'), n: 2 }, mk(3, 'finish')];
  it('draws each number after every outline, and none for a hold without one', () => {
    const h = render({ holds });
    expect([...h.matchAll(/<text data-number="(\d+)"[^>]*>(\d+)</g)].map((m) => m[2])).toEqual(['1', '2']);
    expect(h.indexOf('data-number="1"')).toBeGreaterThan(h.lastIndexOf('data-role='));
    expect(render()).not.toContain('data-number');
  });
});
