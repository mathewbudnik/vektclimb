import { describe, expect, it } from 'vitest';
import { CHIP, FOCUS_RING } from './chipStyle';

const tokens = (c: string) => c.split(/\s+/);
const colourOf = (c: string, prefix: string) => tokens(c).filter((t) => t.startsWith(prefix)).map((t) => t.slice(prefix.length));

describe('pressed chips keep a visible focus ring', () => {
  it('the plain ring is an inset outline in the text colour', () => {
    expect(FOCUS_RING).toContain('focus-visible:outline-offset-[-2px]');
    expect(FOCUS_RING).toContain('focus-visible:outline-fg');
  });
  it('a pressed chip is filled with fg, so its focus outline is bg and an outer ring is fg', () => {
    expect(colourOf(CHIP, 'aria-pressed:bg-')).toEqual(['fg']);
    const outline = colourOf(CHIP, 'aria-pressed:focus-visible:outline-').filter((c) => !/^\d|^offset|^solid|^hidden/.test(c));
    expect(outline).toEqual(['bg']);
    expect(outline[0]).not.toBe(colourOf(CHIP, 'aria-pressed:bg-')[0]);
    expect(colourOf(CHIP, 'aria-pressed:focus-visible:ring-').filter((c) => c !== '2')).toEqual(['fg']);
  });
  it('is 44 px', () => {
    expect(CHIP).toContain('min-h-11');
    expect(CHIP).toContain('min-w-11');
  });
});
