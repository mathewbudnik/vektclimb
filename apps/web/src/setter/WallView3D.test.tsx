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
  it('draws one grade dot per climb above the wall, left to right by spot, with the picked one bright', () => {
    const angle = Math.PI / 2;
    const html = renderToStaticMarkup(<WallView3D polyline={square} zone={null} pads={[]} climbs={climbs} angle={angle} selectedId="a" />);
    // Every climb gets a dot, placed or not.
    expect(html.match(/data-dot=/g)).toHaveLength(3);
    expect(html).toContain('>V4<');
    // The wall's top edge: the highest point of its faces.
    const faceYs = [...html.matchAll(/data-face="[^"]*"><polygon points="([^"]+)"/g)].flatMap((m) => m[1]!.split(' ').map((p) => Number(p.split(',')[1])));
    const top = Math.min(...faceYs);
    const centres = [...html.matchAll(/data-dot="(\w)"[^>]*>.*?<rect data-pill="true" x="([-\d.e]+)" y="([-\d.e]+)" width="([-\d.e]+)" height="([-\d.e]+)"/g)].map((m) => ({ id: m[1]!, x: Number(m[2]) + Number(m[4]) / 2, y: Number(m[3]) + Number(m[5]) / 2, r: Number(m[5]) / 2 }));
    expect(centres).toHaveLength(3);
    for (const c of centres) expect(c.y + c.r).toBeLessThan(top);
    // b's spot is left of a's at this turn; c has no spot and follows the one before it.
    const proj = projector({ angle });
    const order = ['a', 'b'].sort((p, q) => proj(...(climbs.find((c) => c.id === p)!.pin!))[0] - proj(...(climbs.find((c) => c.id === q)!.pin!))[0]);
    const byX = [...centres].sort((p, q) => p.x - q.x).map((c) => c.id).filter((id) => id !== 'c');
    expect(byX).toEqual(order);
    // a is picked: bright with a ring, the others faded, and its spot marked on the floor.
    expect(html.match(/data-faded/g)).toHaveLength(2);
    expect(html).toContain('data-selected');
    const [sx, sy] = proj(510, 360, 0);
    const spot = /data-spot="a" cx="([-\d.e]+)" cy="([-\d.e]+)"/.exec(html);
    expect(Number(spot![1])).toBeCloseTo(sx, 6);
    expect(Number(spot![2])).toBeCloseTo(sy, 6);
  });

  it('takes focusClimbId and onPickClimb as the names for the bright climb and a dot tap', () => {
    const html = renderToStaticMarkup(<WallView3D polyline={square} zone={null} pads={[]} climbs={climbs} focusClimbId="b" onPickClimb={() => {}} />);
    expect(html.match(/data-faded/g)).toHaveLength(2);
    expect(html).toMatch(/data-dot="b" opacity="1"/);
    expect(html).toContain('cursor-pointer');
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
