import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SprayHold } from '@vekt/shared';
import { HeatNumbers, HoldUseLegend, HoldUseReadout, HoldUseSummary, heatStyleOf, holdTapProps, holdUseStyle, holdUseTotals, countsOf } from './HoldUse';

const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

describe('holdUseStyle', () => {
  it('is one style name per bin, so the overlay and the legend agree', () => {
    expect(([0, 1, 2, 3, 4] as const).map(holdUseStyle)).toEqual(['heat-0', 'heat-1', 'heat-2', 'heat-3', 'heat-4']);
  });
});

describe('countsOf and totals', () => {
  const use = { photoId: 'p', problems: 5, holds: [['h1', 1, 2, 0, 0], ['h2', 0, 0, 3, 1]] as [string, number, number, number, number][] };
  it('maps the tuples by hold id', () => {
    const m = countsOf(use);
    expect(m.get('h1')).toEqual([1, 2, 0, 0]);
    expect(m.get('h9')).toBeUndefined();
  });
  it('counts unused holds against the photo\'s holds, and finds the most used', () => {
    expect(holdUseTotals(countsOf(use), ['h1', 'h2', 'h3', 'h4'])).toEqual({ holds: 4, unused: 2, max: 4 });
    expect(holdUseTotals(new Map(), [])).toEqual({ holds: 0, unused: 0, max: 0 });
  });
});

describe('HoldUseLegend', () => {
  const h = renderToStaticMarkup(<HoldUseLegend />);
  it('is a list of five entries, each swatch with its words, under a title', () => {
    expect(h).toContain('Problems using each hold');
    expect(h.match(/<li/g)).toHaveLength(5);
    expect(text(h)).toBe('Problems using each hold None 1–2 3–5 6–10 11 or more');
    expect(h.match(/aria-hidden="true"/g)!.length).toBeGreaterThanOrEqual(5);
  });
});

describe('HoldUseReadout', () => {
  const use = new Map<string, [number, number, number, number]>([['h1', [3, 7, 1, 1]]]);
  it('names a used hold by its roles, in a status region', () => {
    const h = renderToStaticMarkup(<HoldUseReadout hold="h1" use={use} onShow={() => {}} />);
    expect(h).toContain('role="status"');
    expect(text(h)).toContain('In 12 problems: 3 start, 7 hand, 1 foot, 1 finish.');
    expect(text(h)).toContain('Show these problems');
    expect(h).toMatch(/<button[^>]*class="[^"]*min-h-11/);
  });
  it('says an unused hold is in no problem and offers no link', () => {
    const h = renderToStaticMarkup(<HoldUseReadout hold="h9" use={use} onShow={() => {}} />);
    expect(text(h)).toContain('Not in any published problem.');
    expect(text(h)).not.toContain('Show these problems');
  });
  it('with no hold tapped, the region is there and empty', () => {
    const h = renderToStaticMarkup(<HoldUseReadout hold={null} use={use} onShow={() => {}} />);
    expect(h).toContain('role="status"');
    expect(text(h)).toBe('');
  });
  it('without onShow there is no link', () => {
    expect(text(renderToStaticMarkup(<HoldUseReadout hold="h1" use={use} />))).not.toContain('Show these problems');
  });
});

describe('HoldUseSummary', () => {
  it('is a screen-reader line', () => {
    const h = renderToStaticMarkup(<HoldUseSummary holds={300} unused={12} max={41} />);
    expect(h).toContain('sr-only');
    expect(text(h)).toBe('300 holds. 12 are not in any published problem. The most used is in 41 problems.');
  });
});

const sq = (id: string, x: number): SprayHold => ({ id, points: [[x, 0.2], [x + 0.1, 0.2], [x + 0.1, 0.3], [x, 0.3]] });
const photo = { width: 1000, height: 1000 };

describe('heatStyleOf', () => {
  it('styles each hold by its total, and a hold with no tuple as 0', () => {
    const counts = countsOf({ holds: [['a', 1, 0, 0, 0], ['b', 3, 3, 0, 0], ['c', 5, 5, 1, 0]] });
    const f = heatStyleOf(counts);
    expect([f('a'), f('b'), f('c'), f('z')]).toEqual(['heat-1', 'heat-3', 'heat-4', 'heat-0']);
  });
});

describe('HeatNumbers', () => {
  const holds = [sq('a', 0.1), sq('b', 0.5)];
  const counts = countsOf({ holds: [['a', 2, 1, 0, 0]] });
  it('with many used holds shows nothing until the photo is zoomed in to 2x', () => {
    const many = Array.from({ length: 13 }, (_, i) => sq(`m${i}`, 0.01 + i * 0.07));
    const c13 = countsOf({ holds: many.map((h) => [h.id, 1, 0, 0, 0] as [string, number, number, number, number]) });
    expect(renderToStaticMarkup(<HeatNumbers holds={many} counts={c13} photo={photo} k={1.9} />)).toBe('');
    expect(renderToStaticMarkup(<HeatNumbers holds={many} counts={c13} photo={photo} k={2} />).match(/data-hold-number/g)).toHaveLength(13);
  });
  it('with 12 or fewer used holds shows every number at any zoom', () => {
    expect(renderToStaticMarkup(<HeatNumbers holds={holds} counts={counts} photo={photo} k={1} />)).toContain('data-hold-number="a"');
  });
  it('then prints the number on each used hold only', () => {
    const h = renderToStaticMarkup(<HeatNumbers holds={holds} counts={counts} photo={photo} k={2} />);
    expect(h).toContain('data-hold-number="a"');
    expect(h).not.toContain('data-hold-number="b"');
    expect(text(h)).toBe('3');
    expect(h).toContain('aria-hidden="true"');
  });
});

describe('holdTapProps (the tap path of the setter\'s hold step)', () => {
  const holds = [sq('a', 0.1), sq('b', 0.5)];
  const picked: string[] = [];
  const t = holdTapProps(holds, photo, (id) => picked.push(id));
  it('findTarget is the hold under the finger, else empty', () => {
    expect(t.findTarget([0.15, 0.25], 1)).toEqual({ kind: 'hold', id: 'a', selected: false });
    expect(t.findTarget([0.9, 0.9], 1)).toEqual({ kind: 'empty' });
  });
  it('a tap on a hold picks it; a tap on the photo and a drag do not', () => {
    t.onIntent({ kind: 'tap', target: { kind: 'hold', id: 'b', selected: false } });
    t.onIntent({ kind: 'tap', target: { kind: 'empty' } });
    t.onIntent({ kind: 'pan' });
    expect(picked).toEqual(['b']);
  });
  it('Enter picks the hold at the middle of the screen, other keys are left alone', () => {
    picked.length = 0;
    const ctx = { view: { x: 0, y: 0, k: 1 }, k: 1, centre: [0.55, 0.25] as [number, number] };
    expect(t.onKey({ key: 'Enter', repeat: false } as never, ctx)).toBe(true);
    expect(picked).toEqual(['b']);
    expect(t.onKey({ key: 'a' } as never, ctx)).toBe(false);
  });
});
