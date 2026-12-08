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
  it('draws one grade chip per placed climb, where the climber map draws its mark (on the floor)', () => {
    const angle = Math.PI / 2;
    const html = renderToStaticMarkup(<WallView3D polyline={square} zone={null} pads={[]} climbs={climbs} angle={angle} selectedId="a" />);
    expect(html.match(/data-climb=/g)).toHaveLength(2);
    expect(html).toContain('>V4<');
    for (const c of climbs.slice(0, 2)) {
      const [x, y] = projector({ angle })(c.pin![0], c.pin![1], 0);
      // The chip is centred on the spot: its text sits at the spot.
      const chip = new RegExp(`data-climb="${c.id}"[^>]*><rect[^>]*>(?:</rect>)?<text x="([-\\d.e]+)" y="([-\\d.e]+)"`).exec(html);
      expect(Number(chip![1])).toBeCloseTo(x, 6);
      expect(Number(chip![2])).toBeCloseTo(y, 6);
    }
    expect(html).toContain('data-selected');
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
