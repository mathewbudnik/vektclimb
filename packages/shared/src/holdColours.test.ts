import { describe, expect, it } from 'vitest';
import { HOLD_PAINT, holdFamily, holdFamilyNamed, holdFill, holdLook, holdName, hexToOklch, type HoldFamily } from './holdColours';

const SST = ['#fc28fc', '#fffd38', '#389867', '#7f0f7e', '#fd9827', '#000000', '#376bfb', '#fc0d1b'];
const MEMORIAL = ['#35b0df', '#ffe674', '#e60000', '#ff3ae8', '#aaf0d1', '#b020f4', '#42df35', '#e6e6e6', '#9e9e9e', '#262626'];

/** WCAG contrast of two hex colours. */
const contrast = (a: string, b: string) => {
  const lum = (h: string) => {
    const n = parseInt(h.slice(1), 16);
    const ch = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
/** Distance in OKLab: above about 0.02 the eye sees two colours. */
const deltaE = (a: string, b: string) => {
  const lab = (h: string) => {
    const [L, C, H] = hexToOklch(h);
    return [L, C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];
  };
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!);
};
const families = Object.keys(HOLD_PAINT) as HoldFamily[];

describe('hold families', () => {
  it("sorts Silver Street's eight colours into their own families", () => {
    expect(SST.map(holdFamily)).toEqual(['pink', 'yellow', 'green', 'purple', 'orange', 'black', 'blue', 'red']);
  });
  it("keeps Memorial's purple apart from its pink, and its mint apart from its green", () => {
    expect(MEMORIAL.map(holdFamily)).toEqual(['blue', 'yellow', 'red', 'pink', 'mint', 'purple', 'green', 'white', 'grey', 'black']);
  });
  it('calls hot pinks pink and crimson red', () => {
    expect(['#ff66aa', '#ff1493', '#ff3399', '#ff0080'].map(holdFamily)).toEqual(['pink', 'pink', 'pink', 'pink']);
    expect(['#dc143c', '#d6004c', '#ff2d55', '#ff0000'].map(holdFamily)).toEqual(['red', 'red', 'red', 'red']);
  });
  it('reads a hex with or without # and in 3 digits; anything else has no family', () => {
    expect(holdFamily('FC0D1B')).toBe('red');
    expect(holdFamily('#000')).toBe('black');
    expect(holdFamily('')).toBeNull();
    expect(holdFamily(null)).toBeNull();
    expect(holdFamily('Red')).toBeNull();
  });
  it('names a colour by its family, and finds the family from that name', () => {
    expect(holdName('#fc28fc')).toBe('Pink');
    expect(holdName('#aaf0d1')).toBe('Mint');
    expect(holdName('#b020f4')).toBe('Purple');
    expect(holdName('not a colour')).toBe('');
    expect(holdFamilyNamed('Pink')).toBe('pink');
    expect(holdFamilyNamed('grey')).toBe('grey');
    expect(holdFamilyNamed('Gold')).toBeNull();
  });
});

describe('hold paint', () => {
  it('paints a family one way whatever shade the gym set it in', () => {
    expect(holdLook('#fc0d1b').background).toBe(holdLook('#e60000').background);
    expect(holdFill('#fc0d1b')).toBe(HOLD_PAINT.red.fill);
    expect(holdFill(null)).toBeNull();
    expect(holdFill('#fc0d1b', '#376bfb')).toBe(`linear-gradient(135deg, ${HOLD_PAINT.red.fill} 50%, ${HOLD_PAINT.blue.fill} 50%)`);
    expect(holdFill('#fc0d1b', '#fc0d1b')).toBe(HOLD_PAINT.red.fill);
  });
  it('sorts every paint back into its own family, so a paint can stand in for a hold named in words', () => {
    for (const f of families) expect(holdFamily(HOLD_PAINT[f].fill), f).toBe(f);
  });
  it('writes a grade on every paint at 4.5:1 or better, plain and vivid', () => {
    for (const f of families) {
      expect(contrast(HOLD_PAINT[f].fill, HOLD_PAINT[f].ink), f).toBeGreaterThanOrEqual(4.5);
      expect(contrast(HOLD_PAINT[f].vivid, HOLD_PAINT[f].ink), `${f} vivid`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('keeps every two families visibly apart', () => {
    for (const a of families) for (const b of families) if (a < b) expect(deltaE(HOLD_PAINT[a].fill, HOLD_PAINT[b].fill), `${a} ${b}`).toBeGreaterThan(0.08);
  });
  it('keeps the pink hold clear of a pink app accent (#FF4FA3)', () => {
    expect(deltaE(HOLD_PAINT.pink.fill, '#FF4FA3')).toBeGreaterThan(0.1);
  });
  it('gives black, which nearly vanishes on the page, a brighter edge', () => {
    expect(contrast(HOLD_PAINT.black.fill, '#121214')).toBeLessThan(3);
    expect(HOLD_PAINT.black.edge).toBe('rgb(255 255 255 / 0.42)');
    expect(HOLD_PAINT.blue.edge).toBe('rgb(255 255 255 / 0.22)');
  });
});
