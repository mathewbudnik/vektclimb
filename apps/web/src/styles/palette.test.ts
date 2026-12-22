import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIVISION_META } from '@vekt/shared';
import { ACCENT_INKS, PALETTE, contrast, readableOnDark } from './palette';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
/** `tile` with `accent` at 10 %, the way a tagline pill is painted. */
const mixWash = (tile: string, accent: string): string => {
  const a = parseInt(tile.slice(1), 16);
  const b = parseInt(accent.slice(1), 16);
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * 0.9 + ((b >> sh) & 255) * 0.1);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};

/** The text of the `:root { ... }` block that sets `--bg` (the dark theme, the only one). */
const themeBlock = (): string => {
  const start = css.indexOf(':root {\n  color-scheme: dark;');
  expect(start, 'theme block').toBeGreaterThan(-1);
  return css.slice(start, css.indexOf('\n}', start));
};

describe('PALETTE', () => {
  it('locks the canvas and tile values', () => {
    expect(PALETTE.dark.bg).toBe('#121214');
    expect(PALETTE.dark.tile).toBe('#1C1C1F');
  });

  for (const key of ['fg', 'fgMuted', 'yoursText', 'rivalText'] as const) {
    it(`${key} reads at 4.5:1 on the canvas and the tile`, () => {
      const p = PALETTE.dark;
      expect(contrast(p[key], p.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p[key], p.tile)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('keeps white on indigo legible', () => {
    expect(contrast('#FFFFFF', '#6F00FF')).toBeGreaterThanOrEqual(4.5);
  });

  /** `bg` with `accent` at `tint` (0..1): the "yours" chip fill. */
  const tinted = (bg: string, accent: string, tint: number): string => {
    const a = parseInt(bg.slice(1), 16);
    const b = parseInt(accent.slice(1), 16);
    const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - tint) + ((b >> sh) & 255) * tint);
    return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
  };
  it('accent: bar clears the hairline track, its ink reads on the fill, accent text reads on the tint', () => {
    const p = PALETTE.dark;
    expect(contrast(p.bar, p.hair)).toBeGreaterThanOrEqual(3);
    expect(contrast(ACCENT_INKS.indigo.dark.onFill, p.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.yoursText, tinted(p.bg, p.accent, 0.16))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('accent themes', () => {
  const mix = (bg: string, ink: string, t: number): string => {
    const a = parseInt(bg.slice(1), 16);
    const b = parseInt(ink.slice(1), 16);
    const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
    return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
  };
  for (const name of ['momentum', 'momentum-soft'] as const) {
    const a = ACCENT_INKS[name].dark;
    const p = PALETTE.dark;
    it(`${name}: text on the fill, accent text and marks all read`, () => {
      expect(contrast(a.onFill, a.fill)).toBeGreaterThanOrEqual(4.5);
      for (const surface of [p.bg, p.tile, mix(p.bg, a.fill, a.tint)]) expect(contrast(a.text, surface)).toBeGreaterThanOrEqual(4.5);
      for (const surface of [p.bg, p.tile]) expect(contrast(a.mark, surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(a.bar, p.hair)).toBeGreaterThanOrEqual(3);
      // A switched-on toggle is the mark with a white knob on it.
      expect(contrast('#FFFFFF', a.mark)).toBeGreaterThanOrEqual(3);
    });
    it(`${name}: tokens.css carries these values`, () => {
      const start = css.indexOf(`:root[data-accent="${name}"] {`);
      expect(start, name).toBeGreaterThan(-1);
      const own = css.slice(start, css.indexOf('}', start)).toUpperCase();
      const has = (token: string, hex: string) => own.includes(`${token}: ${hex}`);
      expect(has('--INDIGO', a.fill), 'fill').toBe(true);
      expect(has('--ON-ACCENT', a.onFill), 'onFill').toBe(true);
      expect(has('--ACCENT-MARK', a.mark), 'mark').toBe(true);
      expect(has('--BAR', a.bar), 'bar').toBe(true);
      expect(has('--INK-YOURS-TEXT', a.text), 'text').toBe(true);
    });
  }
});

describe('tokens.css', () => {
  it('the root block carries the palette bg and tile', () => {
    const block = themeBlock().toLowerCase();
    expect(block).toContain(PALETTE.dark.bg.toLowerCase());
    expect(block).toContain(PALETTE.dark.tile.toLowerCase());
  });

  it('has no light theme left', () => {
    expect(css).not.toContain('[data-theme');
    expect(css).not.toContain('color-scheme: light');
  });

  it('has no per-tab page pattern', () => {
    expect(css).not.toContain('html[data-tab=');
  });

  it('the root block carries the accent tokens', () => {
    const block = themeBlock().toLowerCase();
    expect(block).toContain(`--indigo: ${PALETTE.dark.accent.toLowerCase()}`);
    expect(block).toContain(`--bar: ${PALETTE.dark.bar.toLowerCase()}`);
    expect(block).toContain(`--hair: ${PALETTE.dark.hair.toLowerCase()}`);
    expect(block).toContain('--yours-tint:');
  });

  it('has no obsidian token', () => {
    expect(css).not.toContain('--obsidian');
    expect(css).not.toContain('--color-obsidian');
  });

  it('declares the indigo and coral surfaces after the root block so they win by source order', () => {
    const dark = css.indexOf(':root {\n  color-scheme: dark;');
    for (const s of ['indigo', 'coral']) {
      const at = css.indexOf(`[data-surface="${s}"]`);
      expect(at, s).toBeGreaterThan(dark);
    }
  });
});

describe('index.html', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8').toLowerCase();
  it('paints the browser chrome in the dark canvas', () => {
    expect(html).toContain(`content="${PALETTE.dark.bg.toLowerCase()}"`);
  });
  it('has no pre-paint theme script: no matchMedia, no stored theme', () => {
    expect(html).not.toContain('matchmedia');
    expect(html).not.toContain('vekt.theme');
  });
});

describe('goldText', () => {
  it('the root block carries the palette gold text', () => {
    expect(themeBlock().toLowerCase()).toContain(`--gold-text: ${PALETTE.dark.goldText.toLowerCase()}`);
  });
  it('gold text reads at 4.5:1 on the canvas and the tile', () => {
    expect(contrast(PALETTE.dark.goldText, PALETTE.dark.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(PALETTE.dark.goldText, PALETTE.dark.tile)).toBeGreaterThanOrEqual(4.5);
  });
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
  it('caps the weight tokens at 600', () => {
    expect(css).toContain('--font-weight-bold: 600;');
    expect(css).toContain('--font-weight-extrabold: 600;');
    expect(css).toContain('--font-weight-black: 600;');
  });

  // But the glass type scale's titles and big numbers, at 800 (owner 2026-12-14, see below).
  it('has no 700-900 font-weight in tokens.css but .type-title and .type-number at 800', () => {
    const scale = /\.type-(title|number) \{[^}]*\}/g;
    expect([...css.matchAll(scale)].map((m) => /font-weight:\s*(\d+)/.exec(m[0])?.[1])).toEqual(['800', '800']);
    expect(css.replace(scale, '')).not.toMatch(/font-weight:\s*[7-9]00/);
  });

  // The kit (design/) and the styles: no heavy weight anywhere but those two classes, in CSS rules, inline styles,
  // SVG attributes or utilities (font-bold and the like render 600 through the theme, but say what they do not mean).
  it('has no 700-900 weight in design/ or styles/ but .type-title and .type-number', () => {
    const files = ['../design/', './'].flatMap((dir) => {
      const root = new URL(dir, import.meta.url);
      return (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.(css|tsx?)$/.test(f) && !/\.test\./.test(f)).map((f) => ({ name: `${dir}${f}`, text: readFileSync(new URL(f, root), 'utf8') }));
    });
    expect(files.length).toBeGreaterThan(30);
    const heavy = /(font-weight:\s*|font:\s*(italic\s+)?)(700|800|900|bold|bolder)\b/;
    const hits: string[] = [];
    for (const { name, text } of files) {
      if (name.endsWith('.css')) {
        for (const [, selector, body] of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g))
          if (heavy.test(body!) && !['.type-title', '.type-number'].includes(selector!.trim())) hits.push(`${name}: ${selector!.trim()}`);
      } else {
        const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
        for (const m of code.matchAll(/\bfont-(bold|extrabold|black)\b|font-\[(700|800|900)\]|fontWeight[=:]\s*\{?\s*['"]?(700|800|900|bold)\b|font-weight:\s*(700|800|900|bold)\b/g)) hits.push(`${name}: ${m[0]}`);
      }
    }
    expect(hits).toEqual([]);
  });

  // 200 is the thin VEKT word on the welcome poster (halftone round 2, owner 2026-12-13); nothing else uses it. 800 is the weight of
  // titles and big numbers (owner 2026-12-14).
  // The typeface is bundled (native/fonts.ts, the variable file with the optical-size axis, weights 200 to 800); the page asks Google for nothing.
  it('loads Bricolage Grotesque from the bundle, 200 to 800, and never from Google Fonts', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    const fonts = readFileSync(new URL('../native/fonts.ts', import.meta.url), 'utf8');
    expect(fonts).toContain("import '@fontsource-variable/bricolage-grotesque/opsz.css';");
    const face = readFileSync(new URL('../../../../node_modules/@fontsource-variable/bricolage-grotesque/opsz.css', import.meta.url), 'utf8');
    expect(face).toContain('font-weight: 200 800;');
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

  it('active chips use accent text, not the raw indigo fill', () => {
    const chip = block(".vekt-chip[aria-pressed='true'],\n  .vekt-chip[data-active='true']");
    expect(chip).toContain('color: var(--ink-yours-text)');
    expect(chip).toContain('background: var(--yours-tint)');
  });
});
