// The Plastic-style colour marks (round 4, track K): a filled circle with the grade inside, and a list row's colour bar.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ColorBar, GradeDot, inkOn } from './Swatch';

const paint = (name: string, hex: string, hex2: string | null = null) => ({ name, hex, hex2 });
// Silver Street's own values (round 4 notes, 6)
const YELLOW = '#fffd38', PURPLE = '#7f0f7e', ORANGE = '#fd9827', BLUE = '#376bfb', BLACK = '#000000';

describe('inkOn', () => {
  it('is dark on yellow and light on purple, by contrast, not by name', () => {
    expect(inkOn(YELLOW)).toBe('#121214');
    expect(inkOn(PURPLE)).toBe('#ffffff');
    expect(inkOn('#ffe674')).toBe('#121214'); // Memorial's yellow, whatever it is called
    expect(inkOn('#e6e6e6')).toBe('#121214'); // a white hold
    expect([inkOn(ORANGE), inkOn(BLUE), inkOn(BLACK)]).toEqual(['#121214', '#ffffff', '#ffffff']);
  });
  it('on a two-colour hold is light only when both halves carry it', () => {
    expect(inkOn(PURPLE, BLUE)).toBe('#ffffff');
    expect(inkOn(PURPLE, YELLOW)).toBe('#121214');
  });
  it('reads a short hex and falls back to dark on anything else', () => {
    expect(inkOn('#000')).toBe('#ffffff');
    expect(inkOn('not a colour')).toBe('#121214');
  });
});

describe('GradeDot', () => {
  const html = (el: React.ReactElement) => renderToStaticMarkup(el);
  it('fills the circle with the hold colour and writes the grade inside in the ink that reads on it', () => {
    const yellow = html(<GradeDot color={paint('Yellow', YELLOW)} grade={5} />);
    expect(yellow).toContain('>V5<');
    expect(yellow).toContain(`background:${YELLOW}`);
    expect(yellow).toContain('color:#121214');
    expect(html(<GradeDot color={paint('Purple', PURPLE)} grade={2} />)).toContain('color:#ffffff');
  });
  it('two colours split the circle', () => {
    expect(html(<GradeDot color={paint('Blue and yellow', BLUE, YELLOW)} grade={3} />)).toContain(`linear-gradient(135deg, ${BLUE} 50%, ${YELLOW} 50%)`);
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
  it('is the hold colour, split for two colours, and empty without one', () => {
    const html = (c: Parameters<typeof ColorBar>[0]['color']) => renderToStaticMarkup(<ColorBar color={c} />);
    expect(html(paint('Orange', ORANGE))).toContain(`background:${ORANGE}`);
    expect(html(paint('Two', BLUE, YELLOW))).toContain(`linear-gradient(180deg, ${BLUE} 50%, ${YELLOW} 50%)`);
    expect(html(undefined)).toContain('background:transparent');
  });
});
