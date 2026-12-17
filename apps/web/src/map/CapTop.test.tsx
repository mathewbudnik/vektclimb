import type { Face } from '@vekt/geometry';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CapTop } from './IsoWall';
import type { WallTop } from './wallTops';

// A thin wall's cap 100 long and 4 wide (about 2.5 px at the phone's opening zoom), its right end shared with the next zone.
const thin: Face = { key: '0.c', cap: true, shade: 0, depth: 0, pts: [[0, 0], [100, 0], [100, 4], [0, 4]] };
// A low island's cap (Pearl), seen from above.
const island: Face = { key: '0.c', cap: true, shade: 0, depth: 0, pts: [[0, 0], [60, 0], [60, 40], [0, 40]] };
const top = (thin: boolean): WallTop => ({ colour: '#7FC8B8', family: 'turquoise', parts: [{ kind: 'block', thin, shared: [1], n: 4 }] });
const markup = (f: Face, t: WallTop, k: number) => renderToStaticMarkup(createElement('svg', null, createElement(CapTop, { f, top: t, wallId: 'w', k, mode: 'base' })));
const points = (html: string) => [...html.matchAll(/points="([^"]+)"/g)].flatMap((m) => m[1]!.trim().split(/\s+/).map((p) => p.split(',').map(Number)));

// Owner 2026-12-16, zooming out on a phone: the coloured tops "shrink and grow", "come off the sides of the walls" and "don't
// really follow the walls". A top drawn partly in screen px (a fixed-px stroke) shrinks with the map mid-pinch and grows back
// when the zoom settles, and where it is wider than the wall it hangs over the wall's sides.
describe('a coloured wall top', () => {
  it('on a thin wall is the cap itself at every zoom: no stroke, nothing outside the cap', () => {
    for (const k of [0.6, 1, 3]) {
      const html = markup(thin, top(true), k);
      expect(html, `k ${k}`).not.toMatch(/stroke-width="(?!0")[\d.]+"/);
      expect(html, `k ${k}`).not.toContain('non-scaling-stroke');
      for (const [x, y] of points(html)) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(100);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(4);
      }
    }
  });

  it("on an island is a band of the same map width at every zoom, so it scales with the map like the walls' tops", () => {
    const width = (k: number) => {
      const html = markup(island, top(false), k);
      expect(html).not.toContain('non-scaling-stroke');
      return html.match(/stroke-width="([\d.]+)"/)![1];
    };
    expect(width(0.6)).toBe(width(3));
  });
});
