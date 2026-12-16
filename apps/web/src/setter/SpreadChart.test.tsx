import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SpreadChart } from './SpreadChart';

describe('SpreadChart', () => {
  it('with diff, says beside each count how far it is off its target, and nothing when it is on', () => {
    const html = renderToStaticMarkup(<SpreadChart planned={{ '2': 13, '3': 3, '4': 5 }} expected={{ '2': 9, '3': 6, '4': 5 }} diff />);
    expect(html).toMatch(/>13<span[^>]*>\+4</);
    expect(html).toMatch(/>3<span[^>]*>−3</);
    expect(html).not.toMatch(/>5<span/);
  });
  it('without diff, draws the counts alone', () => {
    expect(renderToStaticMarkup(<SpreadChart planned={{ '2': 13 }} expected={{ '2': 9 }} />)).not.toContain('+4');
  });
  it('with segments, each column is a button that names its numbers', () => {
    const html = renderToStaticMarkup(<SpreadChart planned={{ '3': 2 }} expected={{ '3': 4 }} segments={{ '3': [{ key: 'r', name: 'Red', hex: '#f00', hex2: null, count: 2 }] }} />);
    expect(html).toContain('aria-label="V3: 2 up, target 4"');
    expect(html).toContain('role="group"');
  });
});
