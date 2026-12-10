import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { card, holdMap, PHOTO } from './browseFixtures';
import { thumbBox } from './cardThumb';
import { ProblemThumb } from './ProblemThumb';

const html = (over: Partial<Parameters<typeof ProblemThumb>[0]> = {}) => renderToStaticMarkup(<ProblemThumb card={card()} holds={holdMap()} photo={PHOTO} url="blob:abc" {...over} />);

describe('ProblemThumb', () => {
  it('is an svg whose viewBox is the thumb box, with one photo image', () => {
    const h = html();
    const box = thumbBox([...holdMap().values()].slice(0, 6), PHOTO)!;
    const vb = h.match(/viewBox="([^"]+)"/)?.[1] ?? '';
    expect(vb).toBe(`${box.x} ${box.y} ${box.width} ${box.height}`);
    expect(h.match(/<image /g)).toHaveLength(1);
    expect(h).toContain('href="blob:abc"');
    expect(h).toContain('width="72"');
    expect(h).toContain('height="96"');
  });
  it('is hidden from assistive technology', () => {
    expect(html().match(/^<[^>]*>/)?.[0]).toContain('aria-hidden="true"');
  });
  it('draws a mark for each hold of the problem', () => {
    const h = html();
    for (const r of ['start', 'hand', 'foot', 'finish']) expect(h).toContain(`data-role="${r}"`);
    expect(h.match(/data-hold="/g)).toHaveLength(6);
  });
  it('skips a hold that is not in the set, and keeps the box to the rest', () => {
    const h = html({ card: card({ holds: 'sh0,hh1,hmissing' }) });
    expect(h.match(/data-hold="/g)).toHaveLength(2);
    expect(h).not.toContain('data-hold="missing"');
  });
  it('is a grey box with the grade when there is no photo yet, no marks, or no hold of the set', () => {
    for (const h of [html({ url: null }), html({ card: card({ holds: '' }) }), html({ card: card({ holds: 'sx,hy' }) }), html({ holds: new Map() })]) {
      expect(h).not.toContain('<svg');
      expect(h).toContain('aria-hidden="true"');
      expect(h).toContain('V4');
    }
    expect(html({ url: null, card: card({ grade: null }) })).toContain('V?');
  });
  it('dims the wall outside the holds', () => {
    expect(html()).toContain('data-dim');
  });
});
