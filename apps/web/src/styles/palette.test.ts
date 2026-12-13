import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIVISION_META } from '@vekt/shared';
import { ACCENT_INKS, PALETTE, contrast, readableOnDark, type ThemeName } from './palette';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
/** `tile` with `accent` at 10 %, the way a tagline pill is painted. */
const mixWash = (tile: string, accent: string): string => {
  const a = parseInt(tile.slice(1), 16);
  const b = parseInt(accent.slice(1), 16);
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * 0.9 + ((b >> sh) & 255) * 0.1);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};
const THEMES: ThemeName[] = ['light', 'dark'];

/** The text of the `:root[data-theme="<t>"] { ... }` block that sets `--bg`. */
const themeBlock = (t: ThemeName): string => {
  const start = css.indexOf(`[data-theme="${t}"] {`);
  expect(start, `${t} block`).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf('}', start));
};

describe('PALETTE', () => {
  it('locks the canvas and tile values', () => {
    expect(PALETTE.light.bg).toBe('#FFFFFF');
    expect(PALETTE.light.tile).toBe('#F2F2F4');
    expect(PALETTE.dark.bg).toBe('#121214');
    expect(PALETTE.dark.tile).toBe('#1C1C1F');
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

  /** `bg` with `accent` at `tint` (0..1): the "yours" chip fill. */
  const tinted = (bg: string, accent: string, tint: number): string => {
    const a = parseInt(bg.slice(1), 16);
    const b = parseInt(accent.slice(1), 16);
    const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - tint) + ((b >> sh) & 255) * tint);
    return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
  };
  const TINT: Record<ThemeName, number> = { light: 0.07, dark: 0.16 };
  for (const t of THEMES) {
    it(`${t} accent: bar clears the hairline track, white reads on the fill, accent text reads on the tint`, () => {
      const p = PALETTE[t];
      expect(contrast(p.bar, p.hair)).toBeGreaterThanOrEqual(3);
      expect(contrast('#FFFFFF', p.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.yoursText, tinted(p.bg, p.accent, TINT[t]))).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('accent themes', () => {
  const mix = (bg: string, ink: string, t: number): string => {
    const a = parseInt(bg.slice(1), 16);
    const b = parseInt(ink.slice(1), 16);
    const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
    return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
  };
  for (const name of ['momentum', 'momentum-soft'] as const) {
    for (const t of THEMES) {
      const a = ACCENT_INKS[name][t];
      const p = PALETTE[t];
      it(`${name} ${t}: text on the fill, accent text and marks all read`, () => {
        expect(contrast(a.onFill, a.fill)).toBeGreaterThanOrEqual(4.5);
        for (const surface of [p.bg, p.tile, mix(p.bg, a.fill, a.tint)]) expect(contrast(a.text, surface)).toBeGreaterThanOrEqual(4.5);
        for (const surface of [p.bg, p.tile]) expect(contrast(a.mark, surface)).toBeGreaterThanOrEqual(3);
        expect(contrast(a.bar, p.hair)).toBeGreaterThanOrEqual(3);
        // A switched-on toggle is the mark with a white knob on it.
        expect(contrast('#FFFFFF', a.mark)).toBeGreaterThanOrEqual(3);
      });
      it(`${name} ${t}: tokens.css carries these values`, () => {
        const sel = `:root[data-accent="${name}"]${t === 'dark' ? '[data-theme="dark"]' : ''} {`;
        const start = css.indexOf(sel);
        expect(start, sel).toBeGreaterThan(-1);
        const own = css.slice(start, css.indexOf('}', start)).toUpperCase();
        const base = css.slice(css.indexOf(`:root[data-accent="${name}"] {`)).toUpperCase();
        const has = (token: string, hex: string) => own.includes(`${token}: ${hex}`) || (t === 'dark' && !own.includes(`${token}:`) && base.includes(`${token}: ${hex}`));
        expect(has('--INDIGO', a.fill), 'fill').toBe(true);
        expect(has('--ON-ACCENT', a.onFill), 'onFill').toBe(true);
        expect(has('--ACCENT-MARK', a.mark), 'mark').toBe(true);
        expect(has('--BAR', a.bar), 'bar').toBe(true);
        expect(has('--INK-YOURS-TEXT', a.text), 'text').toBe(true);
      });
    }
  }
});

describe('tokens.css', () => {
  for (const t of THEMES) {
    it(`${t} block carries the palette bg and tile`, () => {
      const block = themeBlock(t).toLowerCase();
      expect(block).toContain(PALETTE[t].bg.toLowerCase());
      expect(block).toContain(PALETTE[t].tile.toLowerCase());
    });
  }

  it('has no per-tab page pattern', () => {
    expect(css).not.toContain('html[data-tab=');
  });

  for (const t of THEMES) {
    it(`${t} block carries the accent tokens`, () => {
      const block = themeBlock(t).toLowerCase();
      expect(block).toContain(`--indigo: ${PALETTE[t].accent.toLowerCase()}`);
      expect(block).toContain(`--bar: ${PALETTE[t].bar.toLowerCase()}`);
      expect(block).toContain(`--hair: ${PALETTE[t].hair.toLowerCase()}`);
      expect(block).toContain('--yours-tint:');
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

describe('index.html pre-paint script', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8').toLowerCase();
  it('uses the palette canvas for both modes', () => {
    expect(html).toContain(`'${PALETTE.dark.bg.toLowerCase()}'`);
    expect(html).toContain(`'${PALETTE.light.bg.toLowerCase()}'`);
    expect(html).toContain(`content="${PALETTE.light.bg.toLowerCase()}"`);
  });
  it('reads matchMedia inside the try', () => {
    const at = html.indexOf('matchmedia');
    expect(at).toBeGreaterThan(html.indexOf('try {', html.indexOf('vekt.theme') - 200));
  });
});

describe('goldText', () => {
  for (const t of THEMES)
    it(`${t} block carries the palette gold text`, () => {
      expect(themeBlock(t).toLowerCase()).toContain(`--gold-text: ${PALETTE[t].goldText.toLowerCase()}`);
    });
  for (const t of THEMES) {
    it(`${t} gold text reads at 4.5:1 on the canvas and the tile`, () => {
      expect(contrast(PALETTE[t].goldText, PALETTE[t].bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(PALETTE[t].goldText, PALETTE[t].tile)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('readableOnDark', () => {
  it.each(DIVISION_META.map((m) => [m.name, m.accentText] as const))('%s label reads on the dark canvas', (_n, hex) => {
    expect(contrast(readableOnDark(hex), PALETTE.dark.bg)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(DIVISION_META.map((m) => [m.name, m.accentText] as const))('%s label reads on the dark tile', (_n, hex) => {
    expect(contrast(readableOnDark(hex), PALETTE.dark.tile)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(DIVISION_META.map((m) => [m.name, m.accentText, m.accent] as const))('%s tagline reads on its accent-washed tile', (_n, text, accent) => {
    const wash = mixWash(PALETTE.dark.tile, accent);
    expect(contrast(readableOnDark(text, accent), wash)).toBeGreaterThanOrEqual(4.5);
  });
  it('leaves an already readable colour alone', () => {
    expect(readableOnDark('#F4F3EE')).toBe('#F4F3EE');
  });
});

describe('type', () => {
  it('caps the Chivo weight tokens at 600', () => {
    expect(css).toContain('--font-weight-bold: 600;');
    expect(css).toContain('--font-weight-extrabold: 600;');
    expect(css).toContain('--font-weight-black: 600;');
  });

  it('has no 700-900 font-weight in tokens.css', () => {
    expect(css).not.toMatch(/font-weight:\s*[7-9]00/);
  });

  // 200 is the thin VEKT word on the welcome poster (halftone round 2, owner 2026-12-13); nothing else uses it.
  it('loads Chivo at 200, 400, 500 and 600 only', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(html).toContain('family=Chivo:wght@200;400;500;600&');
    expect(html).not.toContain(';600;700');
  });
});

describe('buttons', () => {
  const block = (selector: string): string => {
    const start = css.indexOf(`${selector} {`);
    expect(start, `${selector} block`).toBeGreaterThan(-1);
    return css.slice(start, css.indexOf('}', start));
  };

  it('.vekt-cta is a 44px round pill with no clip-path', () => {
    const cta = block('.vekt-cta');
    expect(cta).toContain('border-radius: 999px');
    expect(cta).toContain('min-height: 44px');
    expect(cta).toContain('font-weight: 600');
    expect(cta).not.toContain('clip-path');
    expect(css).not.toMatch(/\.vekt-cta::(before|after)/);
  });

  it('presses with a scale and a darker indigo', () => {
    expect(block('.vekt-cta:active:not(:disabled)')).toContain('scale(0.97)');
  });

  it('disabled is never indigo', () => {
    const disabled = block('.vekt-cta:disabled');
    expect(disabled).toContain('--cta-bg: var(--tile)');
    expect(disabled).not.toMatch(/--cta-bg:[^;]*indigo/);
  });

  it('.vekt-key is a plain round tool that never turns indigo on press', () => {
    const key = block('.vekt-key');
    expect(key).toContain('--cta-bg: var(--bg)');
    expect(key).toContain('--cta-bg-press: var(--tile)');
  });

  it('active chips use accent text, not the raw indigo fill', () => {
    const chip = block(".vekt-chip[aria-pressed='true'],\n  .vekt-chip[data-active='true']");
    expect(chip).toContain('color: var(--ink-yours-text)');
    expect(chip).toContain('background: var(--yours-tint)');
  });
});
