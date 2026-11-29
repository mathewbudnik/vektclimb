import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIVISION_META } from '@vekt/shared';
import { PALETTE, contrast, readableOnDark, type ThemeName } from './palette';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
const THEMES: ThemeName[] = ['light', 'dark'];

/** The text of the `:root[data-theme="<t>"] { ... }` block that sets `--bg`. */
const themeBlock = (t: ThemeName): string => {
  const start = css.indexOf(`[data-theme="${t}"] {`);
  expect(start, `${t} block`).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf('}', start));
};

describe('PALETTE', () => {
  it('locks the canvas and tile values', () => {
    expect(PALETTE.light.bg).toBe('#DDD4FF');
    expect(PALETTE.light.tile).toBe('#EFEAFF');
    expect(PALETTE.dark.bg).toBe('#171326');
    expect(PALETTE.dark.tile).toBe('#211B38');
  });

  for (const t of THEMES) {
    for (const key of ['fg', 'fgMuted', 'yoursText', 'rivalText'] as const) {
      it(`${t} ${key} reads at 4.5:1 on the canvas and the tile`, () => {
        const p = PALETTE[t];
        expect(contrast(p[key], p.bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p[key], p.tile)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it('keeps white on indigo and indigo on the light canvas legible', () => {
    expect(contrast('#FFFFFF', '#6F00FF')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#6F00FF', PALETTE.light.bg)).toBeGreaterThanOrEqual(3);
  });
});

describe('tokens.css', () => {
  for (const t of THEMES) {
    it(`${t} block carries the palette bg and tile`, () => {
      const block = themeBlock(t).toLowerCase();
      expect(block).toContain(PALETTE[t].bg.toLowerCase());
      expect(block).toContain(PALETTE[t].tile.toLowerCase());
    });
  }

  it('has no obsidian token', () => {
    expect(css).not.toContain('--obsidian');
    expect(css).not.toContain('--color-obsidian');
  });

  it('declares the indigo and coral surfaces after the dark block so they win by source order', () => {
    const dark = css.indexOf('[data-theme="dark"] {');
    for (const s of ['indigo', 'coral']) {
      const at = css.indexOf(`[data-surface="${s}"]`);
      expect(at, s).toBeGreaterThan(dark);
    }
  });
});

describe('readableOnDark', () => {
  it.each(DIVISION_META.map((m) => [m.name, m.accentText] as const))('%s label reads on the dark canvas', (_n, hex) => {
    expect(contrast(readableOnDark(hex), PALETTE.dark.bg)).toBeGreaterThanOrEqual(4.5);
  });
  it('leaves an already readable colour alone', () => {
    expect(readableOnDark('#F4F3EE')).toBe('#F4F3EE');
  });
});
