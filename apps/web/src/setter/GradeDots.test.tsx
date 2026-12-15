import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GradeDots, PILL_W, SpotPills, spotOnWall } from './GradeDots';
import { holdLook } from '../map/holdLook';

const SIZE = 20;

/** Each pill's centre and size, read from its rect. */
const pills = (html: string) =>
  [...html.matchAll(/data-dot="(\w)"[^>]*>.*?<rect data-pill="true" x="([-\d.e]+)" y="([-\d.e]+)" width="([-\d.e]+)" height="([-\d.e]+)"/g)].map((m) => ({
    id: m[1]!,
    x: Number(m[2]) + Number(m[4]) / 2,
    y: Number(m[3]) + Number(m[5]) / 2,
    w: Number(m[4]),
    h: Number(m[5]),
  }));

describe('SpotPills', () => {
  const climbs = [
    { id: 'a', hex: '#7f0f7e', hex2: null, label: 'V4', x: 40, y: 70 },
    { id: 'b', hex: '#fffd38', hex2: '#000000', label: 'V10', x: 41, y: 72 },
    { id: 'c', hex: '#000000', hex2: null, label: '5.10a', x: 140, y: 20 },
  ];

  it('draws nothing for no climbs', () => {
    expect(renderToStaticMarkup(<svg><SpotPills dots={[]} size={SIZE} /></svg>)).toBe('<svg></svg>');
  });

  it('puts each pill exactly on its spot, close ones overlapping as on Plastic, as a squircle pill', () => {
    const html = renderToStaticMarkup(<svg><SpotPills dots={climbs} size={SIZE} /></svg>);
    expect(pills(html)).toEqual(climbs.map((c) => ({ id: c.id, x: c.x, y: c.y, w: SIZE * PILL_W, h: SIZE })));
    expect(html).toMatch(/rx="[\d.]+"/);
  });

  it('writes the grade in the ink that reads on its colour, and drops "5." from a route grade', () => {
    const html = renderToStaticMarkup(<svg><SpotPills dots={climbs} size={SIZE} /></svg>);
    // The map's ink for each hold colour (owner 2026-12-15: setter marks match the map).
    expect(html).toContain(`fill="${holdLook('#7f0f7e').color}"`);
    expect(html).toMatch(new RegExp(`fill="${holdLook('#fffd38').color}"[^>]*>V10<`));
    expect(html).toContain('>10a<');
    expect(html).not.toContain('data-faded');
  });

  it('keeps the picked climb bright and on top, and fades the rest', () => {
    const html = renderToStaticMarkup(<svg><SpotPills dots={climbs} size={SIZE} selectedId="a" onSelect={() => {}} /></svg>);
    expect(html.match(/data-faded/g)).toHaveLength(2);
    expect(html).toContain('data-selected');
    expect(pills(html).map((p) => p.id)).toEqual(['b', 'c', 'a']);
  });

  it('carries its wall and climb for the map-first map, which answers the tap itself', () => {
    const html = renderToStaticMarkup(<svg><SpotPills dots={climbs} size={SIZE} chipWall="w1" /></svg>);
    expect(html).toContain(`data-chip-wall="w1" data-climb-id="${climbs[0]!.id}" pointer-events="auto"`);
  });

  it('takes no taps without onSelect, so a tap reaches the drawing under it', () => {
    expect(renderToStaticMarkup(<svg><SpotPills dots={climbs} size={SIZE} /></svg>)).toContain('<g data-wall-dots="true" pointer-events="none">');
    expect(renderToStaticMarkup(<svg><SpotPills dots={climbs} size={SIZE} onSelect={() => {}} /></svg>)).toContain('<g data-wall-dots="true">');
  });
});

describe('spotOnWall', () => {
  const arch = [
    { kind: 'block' as const, poly: [[0, 0], [10, 0], [10, 10], [0, 10]] as [number, number][] },
    { kind: 'rib' as const, line: [[10, 5], [60, 5], [110, 5]] as [number, number][] },
  ];

  it('keeps a plain wall’s climb on the floor at its spot, as Plastic places it', () => {
    expect(spotOnWall([12, 34], null, 40)).toEqual([12, 34, 0]);
  });

  it('keeps a climb on an Arch foot on the floor at its spot', () => {
    expect(spotOnWall([4, 12], arch, 40)).toEqual([4, 12, 0]);
  });

  it('lifts a climb under an Arch rib up onto the rib, the roof', () => {
    const [x, y, z] = spotOnWall([60, 9], arch, 40);
    expect([x, y]).toEqual([60, 5]);
    expect(z).toBeGreaterThan(20);
  });
});

describe('GradeDots (a plain row)', () => {
  const row = [
    { id: 'a', hex: '#7f0f7e', hex2: null, label: 'V4' },
    { id: 'b', hex: '#fffd38', hex2: '#000000', label: 'V10' },
  ];

  it('draws one dot per climb, all bright with no focus', () => {
    const html = renderToStaticMarkup(<GradeDots dots={row} />);
    expect(html.match(/data-dot=/g)).toHaveLength(2);
    expect(html).not.toContain('data-faded');
    expect(html).not.toContain('<button');
  });

  it('keeps the focused climb bright, fades the rest, and offers taps with onPick', () => {
    const html = renderToStaticMarkup(<GradeDots dots={row} focusId="b" onPick={() => {}} />);
    expect(html).toMatch(/data-dot="a" data-faded="true"/);
    expect(html).not.toMatch(/data-dot="b" data-faded/);
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain('aria-pressed="true"');
  });
});
