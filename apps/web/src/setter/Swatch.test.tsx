// The colour marks: the climber map's grade tile (owner 2026-12-15), and a list row's colour bar.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HOLD_PAINT } from '@vekt/shared';
import { ColorBar, GradeDot, Swatch } from './Swatch';
import { holdLook } from '../map/holdLook';

const paint = (name: string, hex: string, hex2: string | null = null) => ({ name, hex, hex2 });
// Silver Street's own values (round 4 notes, 6)
const YELLOW = '#fffd38', PURPLE = '#7f0f7e', ORANGE = '#fd9827', BLUE = '#376bfb', BLACK = '#000000';

describe('Swatch', () => {
  it("is the map's paint for the hold, with black's brighter edge", () => {
    const html = (c: Parameters<typeof Swatch>[0]['color']) => renderToStaticMarkup(<Swatch color={c} />);
    expect(html(paint('Purple', PURPLE))).toContain(`background:${HOLD_PAINT.purple.fill}`);
    expect(html(paint('Black', BLACK))).toContain(`border-color:${HOLD_PAINT.black.edge}`);
    expect(html(undefined)).toContain('background:transparent');
  });
});

describe('GradeDot', () => {
  const html = (el: React.ReactElement) => renderToStaticMarkup(el);
  // Owner 2026-12-15: the setter side's marks match the climber map's (map/holdLook.ts), not Plastic's raw colours.
  it('fills the mark with the map\'s colour for the hold and writes the grade in the map\'s ink', () => {
    const yellow = html(<GradeDot color={paint('Yellow', YELLOW)} grade={5} />);
    expect(yellow).toContain('>V5<');
    expect(yellow).toContain(`background:${holdLook(YELLOW).background}`);
    expect(yellow).toContain(`color:${holdLook(YELLOW).color}`);
    expect(html(<GradeDot color={paint('Purple', PURPLE)} grade={2} />)).toContain(`color:${holdLook(PURPLE).color}`);
  });
  it('two colours: the second takes a corner', () => {
    expect(html(<GradeDot color={paint('Blue and yellow', BLUE, YELLOW)} grade={3} />)).toContain(`linear-gradient(135deg, ${holdLook(BLUE).background} 0 62%, ${holdLook(YELLOW).background} 62%)`);
  });
  it('names the colour for a screen reader, since the circle is the only place it shows', () => {
    expect(html(<GradeDot color={paint('Orange', ORANGE)} grade={5} />)).toContain('Orange V5');
    expect(html(<GradeDot color={undefined} grade={null} />)).toContain('No colour V?');
  });
  it('a route reads short so it fits: 5.10a is 10a', () => {
    const rope = html(<GradeDot color={paint('Blue', BLUE)} grade={7} kind="rope" />);
    expect(rope).not.toContain('>5.');
  });
});

describe('ColorBar', () => {
  it("is the map's paint for the hold, split for two colours, and empty without one", () => {
    const html = (c: Parameters<typeof ColorBar>[0]['color']) => renderToStaticMarkup(<ColorBar color={c} />);
    expect(html(paint('Orange', ORANGE))).toContain(`background:${HOLD_PAINT.orange.fill}`);
    expect(html(paint('Two', BLUE, YELLOW))).toContain(`linear-gradient(180deg, ${HOLD_PAINT.blue.fill} 50%, ${HOLD_PAINT.yellow.fill} 50%)`);
    expect(html(paint('Black', BLACK))).toContain(`inset 0 0 0 1px ${HOLD_PAINT.black.edge}`);
    expect(html(undefined)).toContain('background:transparent');
  });
});
