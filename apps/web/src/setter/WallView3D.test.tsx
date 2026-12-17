import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { projector } from '@vekt/geometry';
import { WallView3D } from './WallView3D';

const climbs = [
  { id: 'a', pin: [510, 360] as [number, number], hex: '#7f0f7e', hex2: null, label: 'V4' },
  { id: 'b', pin: [430, 300] as [number, number], hex: '#fffd38', hex2: '#000000', label: 'V?' },
  { id: 'c', pin: null, hex: '#000000', hex2: null, label: 'V1' },
];
const square: [number, number][] = [[450, 250], [550, 250], [550, 350], [450, 350]];

describe('WallView3D', () => {
  it('draws each placed climb as a pill on its own spot on the footprint, with the picked one bright', () => {
    const angle = Math.PI / 2;
    const html = renderToStaticMarkup(<WallView3D polyline={square} zone={null} pads={[]} climbs={climbs} angle={angle} selectedId="a" />);
    // c has no spot yet, so no pill; there are no rows of pills above the wall.
    expect(html.match(/data-dot=/g)).toHaveLength(2);
    expect(html).not.toContain('data-dot="c"');
    expect(html).toContain('>V4<');
    const proj = projector({ angle });
    const centres = [...html.matchAll(/data-dot="(\w)"[^>]*>.*?<rect data-pill="true" x="([-\d.e]+)" y="([-\d.e]+)" width="([-\d.e]+)" height="([-\d.e]+)"/g)].map((m) => ({ id: m[1]!, x: Number(m[2]) + Number(m[4]) / 2, y: Number(m[3]) + Number(m[5]) / 2 }));
    for (const c of centres) {
      const [x, y] = proj(...climbs.find((k) => k.id === c.id)!.pin!, 0);
      expect(c.x).toBeCloseTo(x, 6);
      expect(c.y).toBeCloseTo(y, 6);
    }
    // a is picked: bright with a ring and drawn last; b fades.
    expect(html.match(/data-faded/g)).toHaveLength(1);
    expect(html).toContain('data-selected');
    expect(centres.map((c) => c.id)).toEqual(['b', 'a']);
  });

  it('takes focusClimbId and onPickClimb as the names for the bright climb and a dot tap', () => {
    const html = renderToStaticMarkup(<WallView3D polyline={square} zone={null} pads={[]} climbs={climbs} focusClimbId="b" onPickClimb={() => {}} />);
    expect(html.match(/data-faded/g)).toHaveLength(1);
    expect(html).toMatch(/data-dot="b" opacity="1"/);
    expect(html).toContain('cursor-pointer');
  });

  it('puts a drag handle over the picked climb’s dot only when the drawing takes a pick', () => {
    const on = renderToStaticMarkup(<WallView3D polyline={square} zone={null} pads={[]} climbs={climbs} focusClimbId="a" onPick={() => {}} />);
    expect(on.match(/data-dot-handle/g)).toHaveLength(1);
    expect(renderToStaticMarkup(<WallView3D polyline={square} zone={null} pads={[]} climbs={climbs} focusClimbId="c" onPick={() => {}} />)).not.toContain('data-dot-handle');
    expect(renderToStaticMarkup(<WallView3D polyline={square} zone={null} pads={[]} climbs={climbs} focusClimbId="a" />)).not.toContain('data-dot-handle');
  });

  it('is a camera viewport: it takes every touch, and the drawing sits in one group the camera moves', () => {
    const html = renderToStaticMarkup(<WallView3D polyline={square} zone={null} pads={[]} climbs={climbs} selectedId="a" />);
    // touch-none: a drag pans the wall and a pinch zooms it, instead of scrolling or zooming the page.
    expect(html).toMatch(/<div data-wall-view="true"[^>]*class="[^"]*touch-none[^"]*overflow-hidden/);
    expect(html).toContain('data-stage');
    // No viewBox: the SVG is in screen px and the camera's group carries the zoom, so the pills keep their size on screen.
    expect(html).toMatch(/<svg class="absolute inset-0 block size-full[^"]*" role="img" aria-label="The wall in 3D"/);
    expect(html).not.toMatch(/<svg [^>]*viewBox[^>]*aria-label="The wall in 3D"/);
    const m = html.match(/<g transform="translate\(([-\d.e]+) ([-\d.e]+)\) scale\(([-\d.e]+)\)">/);
    expect(m).not.toBeNull();
    const k = Number(m![3]);
    const pill = html.match(/<rect data-pill="true" x="[-\d.e]+" y="[-\d.e]+" width="[-\d.e]+" height="([-\d.e]+)"/);
    expect(Number(pill![1]) * k).toBeCloseTo(20, 6);
    // The turn buttons stay, and "Whole wall" only shows once the wall has been moved.
    expect(html).toContain('aria-label="Turn the wall left"');
    expect(html).toContain('aria-label="Turn the wall right"');
    expect(html).not.toContain('Whole wall');
  });

  it('draws the Arch pieces: both blocks and both ribs, plus the deck between the ribs', () => {
    const parts = [
      { kind: 'block' as const, poly: [[770, 93], [778, 101], [779, 112], [783, 115], [783, 98], [772, 89]] as [number, number][] },
      { kind: 'rib' as const, line: [[783, 113.2], [823, 109], [852, 110], [900.5, 122.5], [905, 125]] as [number, number][] },
      { kind: 'rib' as const, line: [[783, 99.8], [808, 100.5], [850, 87], [896, 85.8], [899.5, 81.8]] as [number, number][] },
    ];
    const html = renderToStaticMarkup(<WallView3D polyline={square} zone={null} pads={[]} parts={parts} climbs={[]} />);
    expect(html).toContain('data-face="0.c"');
    expect(html).toMatch(/data-face="1\.\d+c"/);
    expect(html).toMatch(/data-face="2\.\d+c"/);
    expect(html).toContain('data-face="d"');
  });
});
