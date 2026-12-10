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

describe('Legend', () => {
  it('draws the four marks with their words', () => {
    const h = renderToStaticMarkup(<Legend />);
    for (const w of ['Start', 'Hand', 'Foot', 'Finish']) expect(h).toContain(w);
    expect(count(h, '<svg')).toBe(4);
    expect(h).toContain('aria-hidden="true"');
  });
});
