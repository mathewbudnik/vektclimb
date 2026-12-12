import type { SprayHold } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HoldLayer } from './HoldLayer';

const photo = { width: 2048, height: 1536 };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sq = (n: number, x: number): SprayHold => ({ id: id(n), points: [[x, 0.1], [x + 0.1, 0.1], [x + 0.1, 0.2], [x, 0.2]] });
const holds = [sq(1, 0.1), sq(2, 0.5)];
const render = (over: Partial<Parameters<typeof HoldLayer>[0]> = {}) => renderToStaticMarkup(<HoldLayer holds={holds} selected={null} point={null} preview={null} photo={photo} k={0.5} {...over} />);

describe('HoldLayer', () => {
  it('is one SVG in photo pixels with two strokes per hold, both non-scaling', () => {
    const h = render();
    expect(h).toContain('viewBox="0 0 2048 1536"');
    expect(h).toContain('aria-hidden="true"');
    expect(h.match(/data-hold="/g)).toHaveLength(2);
    expect(h.match(/<polygon/g)).toHaveLength(4);
    expect(h.match(/vector-effect="non-scaling-stroke"/g)).toHaveLength(4);
    expect(h).toContain('stroke-opacity="0.45"');
    expect(h).toContain('points="204.8,153.6 409.6,153.6 409.6,307.2 204.8,307.2"');
  });
  it('shows handles only for the selected hold: a point and a middle handle per point, each with a 44 px hit circle', () => {
    expect(render()).not.toContain('data-hold-point');
    const h = render({ selected: id(1), point: 2 });
    expect(h.match(/data-hold-point="/g)).toHaveLength(4);
    expect(h.match(/data-hold-mid="/g)).toHaveLength(4);
    // 22 screen px at 0.5 screen px per photo pixel is 44 photo px.
    expect(h).toContain('r="44"');
    expect(h.match(/data-selected="true"/g)).toHaveLength(1);
    expect(h).toContain('data-hold-style="selected"');
  });
  it('the handle size follows the zoom', () => {
    expect(render({ selected: id(1), k: 2 })).toContain('r="11"');
  });
  it('handles on a tiny hold are capped to a quarter of its size, and an unselected hold has none', () => {
    const tiny: SprayHold = { id: id(9), points: [[0.5, 0.5], [0.5 + 12 / 2048, 0.5], [0.5 + 12 / 2048, 0.5 + 12 / 1536], [0.5, 0.5 + 12 / 1536]] };
    const h = render({ holds: [tiny], selected: id(9), k: 0.19 });
    const dots = [...h.matchAll(/<circle[^>]*class="fill-bg stroke-yours"[^>]*>/g)].map((m) => Number(m[0].match(/ r="([\d.]+)"/)![1]));
    expect(dots).toHaveLength(4);
    for (const r of dots) expect(r).toBeLessThanOrEqual(3 + 1e-6);
    expect(render({ holds: [tiny], selected: null })).not.toContain('data-hold-point');
  });
  it('a preview replaces the hold outline and an error preview is marked', () => {
    const moved = sq(1, 0.3).points;
    const h = render({ preview: { id: id(1), points: moved, bad: true } });
    expect(h).toContain('points="614.4,153.6');
    expect(h).toContain('data-hold-style="error"');
    expect(h).toContain('stroke-red');
  });
  it('lets S3 style a hold without other props', () => {
    expect(render({ styleOf: (hid) => (hid === id(2) ? 'start' : 'plain') })).toContain('data-hold-style="start"');
  });
});

describe('dimming the wall', () => {
  const count = (h: string, mark: string) => h.split(mark).length - 1;
  it('is off unless a hold is lit', () => {
    expect(render()).not.toContain('data-dim');
    expect(render({ lit: () => false })).not.toContain('data-dim');
  });
  it('leaves a hole for each lit hold only', () => {
    expect(count(render({ lit: () => true }), 'data-dim-hole')).toBe(2);
    const one = render({ lit: (hid) => hid === id(1) });
    expect(count(one, 'data-dim-hole')).toBe(1);
    expect(one).not.toContain('data-dim-over');
  });
  it('dims a hold that sits on a lit one without being lit', () => {
    const small: SprayHold = { id: id(3), points: [[0.13, 0.13], [0.16, 0.13], [0.16, 0.16], [0.13, 0.16]] };
    const on = render({ holds: [...holds, small], lit: (hid) => hid === id(1) });
    expect(count(on, 'data-dim-over')).toBe(1);
    expect(render({ holds: [...holds, small], lit: (hid) => hid !== id(2) })).not.toContain('data-dim-over');
  });
});

describe('heat styles (S6 hold use)', () => {
  const heat = (n: number) => render({ styleOf: (hid) => (hid === id(1) ? `heat-${n}` : 'plain') });
  it('a used bin has a fill in the text colour at a rising opacity, with the outline still drawn', () => {
    for (const [n, o] of [[1, '0.2'], [2, '0.4'], [3, '0.6'], [4, '0.8']] as const) {
      const h = heat(n);
      expect(h).toContain(`fill-opacity="${o}"`);
      expect(h).toContain(`data-hold-style="heat-${n}"`);
      // Two outline strokes for each hold, plus a light under-layer and the ink fill of the shaded one.
      expect(h.match(/<polygon/g)).toHaveLength(6);
      expect(h).toContain('fill="white"');
    }
  });
  it('bin 0 is a dashed outline with no fill', () => {
    const h = heat(0);
    expect(h).not.toContain('fill-opacity');
    expect(h).toContain('stroke-dasharray="4 3"');
    expect(h.match(/<polygon/g)).toHaveLength(4);
  });
  it('plain holds are as before: no fill, no dash', () => {
    expect(render()).not.toContain('fill-opacity');
    expect(render()).not.toContain('stroke-dasharray');
  });
});
