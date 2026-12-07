import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WallDrawing, fitBox } from './WallDrawing';

describe('WallDrawing', () => {
  it('draws one dot per placed climb in its hold colour', () => {
    const html = renderToStaticMarkup(
      <WallDrawing
        polyline={[[0, 0], [100, 0]]}
        zone={null}
        pads={[]}
        climbs={[
          { id: 'a', pin: [10, 20], hex: '#7f0f7e', hex2: null, label: 'V4' },
          { id: 'b', pin: [50, 5], hex: '#fffd38', hex2: '#000000', label: 'V?' },
          { id: 'c', pin: null, hex: '#000000', hex2: null, label: 'V1' },
        ]}
      />,
    );
    expect(html.match(/data-climb=/g)).toHaveLength(2);
    expect(html).toContain('fill="#7f0f7e"');
    expect(html).toContain('stroke="#000000"');
    expect(html).toContain('>V4<');
  });

  it('fits the wall plus a 40-unit margin', () => {
    expect(fitBox([[0, 0], [100, 20]])).toEqual([-40, -40, 180, 100]);
  });
});
