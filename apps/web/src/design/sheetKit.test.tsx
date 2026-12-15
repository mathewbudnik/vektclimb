// The kit's row API (integration of the glass swarm, 2026-12-15): SheetRows takes a className, SheetRow takes a leading
// node, a node as its second line and attrs spread onto the row. Rows that use none of these render as before.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SheetRow, SheetRows } from './sheetKit';

const GROUP = 'mx-4 mt-5 overflow-hidden rounded-[14px] bg-white/[0.06] [&amp;&gt;*+*]:border-t [&amp;&gt;*+*]:border-white/[0.08]';

describe('SheetRows', () => {
  it('keeps its own classes when given none', () => {
    expect(renderToStaticMarkup(<SheetRows>x</SheetRows>)).toBe(`<div class="${GROUP}">x</div>`);
  });

  it('adds a className after its own', () => {
    expect(renderToStaticMarkup(<SheetRows className="mt-0! mx-0!">x</SheetRows>)).toBe(`<div class="${GROUP} mt-0! mx-0!">x</div>`);
  });
});

describe('SheetRow leading', () => {
  it('draws the leading node before the title, in a box that does not shrink', () => {
    const html = renderToStaticMarkup(<SheetRow title="Comp Wall" leading={<i data-chip>V4</i>} />);
    expect(html).toContain('<span class="flex shrink-0 items-center"><i data-chip="true">V4</i></span>');
    expect(html.indexOf('data-chip')).toBeLessThan(html.indexOf('Comp Wall'));
  });

  it('draws nothing extra without one, or with a condition that is false', () => {
    const plain = renderToStaticMarkup(<SheetRow title="A" />);
    expect(plain).not.toContain('shrink-0');
    expect(renderToStaticMarkup(<SheetRow title="A" leading={null} />)).toBe(plain);
    const shown = false;
    expect(renderToStaticMarkup(<SheetRow title="A" leading={shown && <i>V4</i>} />)).toBe(plain);
  });
});

describe('SheetRow sub', () => {
  it('takes a node as its second line', () => {
    const html = renderToStaticMarkup(<SheetRow title="Blue V3" sub={<span data-line>Set 3 Dec · 4 tries</span>} />);
    expect(html).toContain('min-h-[60px]');
    expect(html).toContain('<span class="block text-[13px] text-[#9A99A2]"><span data-line="true">Set 3 Dec · 4 tries</span></span>');
  });

  it('still takes a string', () => {
    const html = renderToStaticMarkup(<SheetRow title="Thermal" sub="Where climbers went this week" />);
    expect(html).toContain('<span class="block text-[13px] text-[#9A99A2]">Where climbers went this week</span>');
  });
});

describe('SheetRow attrs', () => {
  it('spreads data-* and aria-* onto the row', () => {
    const html = renderToStaticMarkup(<SheetRow title="Warm-ups" data="list-l1" attrs={{ 'data-list-choice': 'l1', 'aria-label': 'Warm-ups, 3 climbs', 'data-sent': true }} />);
    expect(html).toMatch(/^<button type="button" data-row="list-l1" data-list-choice="l1" aria-label="Warm-ups, 3 climbs" data-sent="true" class="vekt-glass-row /);
  });

  it('may replace aria-pressed for a checkbox row', () => {
    const html = renderToStaticMarkup(<SheetRow title="Warm-ups" checked attrs={{ role: 'checkbox', 'aria-checked': true, 'aria-pressed': undefined }} />);
    expect(html).toContain('role="checkbox"');
    expect(html).toContain('aria-checked="true"');
    expect(html).not.toContain('aria-pressed');
  });

  it('never replaces the row’s class', () => {
    const html = renderToStaticMarkup(<SheetRow title="A" attrs={{ className: 'plain' }} />);
    expect(html).toContain('class="vekt-glass-row ');
    expect(html).not.toContain('class="plain"');
  });
});
