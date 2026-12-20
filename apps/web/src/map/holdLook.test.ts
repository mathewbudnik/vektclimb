import { describe, expect, it } from 'vitest';
import { familyOf, holdLook } from './holdLook';

describe('hold colours on the map', () => {
  it('sorts Silver Street hold colours into families', () => {
    const fam = (h: string) => familyOf(h);
    expect(['#fc28fc', '#fffd38', '#389867', '#7f0f7e', '#fd9827', '#000000', '#376bfb', '#fc0d1b'].map(fam)).toEqual(['pink', 'yellow', 'green', 'purple', 'orange', 'black', 'blue', 'red']);
  });
  it('keeps Memorial City apart: purple is not pink, mint is not green, and its green is neon', () => {
    expect(['#B020F4', '#FF3AE8', '#42DF35', '#aaf0d1', '#E60000', '#35B0DF', '#FFE674', '#262626', '#9E9E9E', '#E6E6E6'].map(familyOf)).toEqual(['purple', 'pink', 'neon', 'mint', 'red', 'blue', 'yellow', 'black', 'grey', 'white']);
    expect(holdLook('#42DF35').background).not.toBe(holdLook('#389867').background);
  });
  it('draws a family at one calm colour whatever the shade it was set in', () => {
    expect(holdLook('#fc0d1b').background).toBe(holdLook('#e8231f').background);
    expect(holdLook('#fc0d1b').background).not.toBe(holdLook('#376bfb').background);
  });
  it('puts dark text on a light mark and light text on a dark one', () => {
    expect(holdLook('#fffd38').color).toBe('#16141C');
    expect(holdLook('#000000').color).toBe('#F4F3F7');
  });
  it('gives a black mark a brighter edge, and the selected one more chroma', () => {
    expect(holdLook('#000000').edge).toBe('rgb(255 255 255 / 0.42)');
    expect(holdLook('#fc0d1b', true).background).not.toBe(holdLook('#fc0d1b').background);
  });
});
