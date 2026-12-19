import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextChipState } from './sendState';
import { haptic, isClickEnabled, setClickEnabled, touchKind } from './haptics';

// Each test's touches are a second apart, so the same-touch de-duplication never joins two tests.
let clock = 0;
beforeEach(() => {
  vi.spyOn(performance, 'now').mockImplementation(() => (clock += 1000));
});
import { REMIX } from './remixIcons';
import { Icon, iconPaths, VektGlyph, type VektGlyphName } from './icons';
import { CardCustomizer, PlayerCard } from './PlayerCard';
import { CARD_TRIMS, DEFAULT_LOADOUT, STARTER_BANNERS, STARTER_EMBLEMS, STARTER_TITLES } from './identityCatalog';
import { starterLoadoutFor } from './useLoadout';
import { isTabActive } from './TabBar';

afterEach(() => vi.unstubAllGlobals());

describe('nextChipState', () => {
  it('cycles idle → sent → flash → idle', () => {
    expect(nextChipState('idle')).toBe('sent');
    expect(nextChipState('sent')).toBe('flash');
    expect(nextChipState('flash')).toBe('idle');
  });
});

describe('haptic', () => {
  it('is a no-op when navigator.vibrate is missing', () => {
    vi.stubGlobal('navigator', {});
    expect(() => haptic('commit')).not.toThrow();
  });

  it('vibrates with the kind pattern when available', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    haptic('flip');
    expect(vibrate).toHaveBeenCalledWith([10, 40, 10]);
  });
});

describe('click-audio setting', () => {
  const throwing = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('SecurityError');
    },
  };

  it('falls back to off when localStorage throws', () => {
    vi.stubGlobal('localStorage', throwing);
    expect(isClickEnabled()).toBe(false);
    expect(() => setClickEnabled(true)).not.toThrow();
    expect(isClickEnabled()).toBe(false);
  });
});

describe('tab paths', () => {
  it('treats trailing slashes as the same route', () => {
    expect(isTabActive('/stack/', '/stack')).toBe(true);
    expect(isTabActive('/feed/', '/feed')).toBe(true);
    expect(isTabActive('/', '/')).toBe(true);
    expect(isTabActive('/feed', '/')).toBe(false);
  });
});

describe('springEase', async () => {
  const { springEase, SPRING_S } = await import('./spring');
  it('starts at 0, lands on 1 with no bounce you can see, and gets most of the way there at once', () => {
    expect(springEase(0)).toBe(0);
    expect(springEase(1)).toBe(1);
    const peak = Math.max(...Array.from({ length: 100 }, (_, i) => springEase(i / 100)));
    expect(peak).toBeLessThan(1.005);
    expect(Math.abs(springEase(0.99) - 1)).toBeLessThan(0.01);
    // Owner 2026-12-19: "soft but smooth and responsive". More than half way in its first tenth of a second.
    expect(springEase(0.1 / SPRING_S)).toBeGreaterThan(0.55);
  });
  it('matches the --spring samples in tokens.css', () => {
    const css = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');
    const samples = css.match(/--spring: linear\(([^)]*)\)/)![1]!.split(',').map(Number);
    expect(`${SPRING_S * 1000}ms`).toBe(css.match(/--spring-ms: (\d+ms)/)![1]);
    samples.forEach((v, i) => expect(springEase(i / (samples.length - 1))).toBeCloseTo(v, 2));
  });
});

describe('Direction-A VektGlyph & adaptive icons', () => {
  it.each(['bell', 'arrowLeft', 'caretDown', 'dotsThree', 'close', 'fit', 'sections', 'key', 'calendarPlus'] as const)('UI icon %s draws its one Remix Line path', (name) => {
    const html = renderToStaticMarkup(<Icon name={name} />);
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain(REMIX[name]);
    expect(html).not.toContain('opacity');
  });

  const GLYPHS: VektGlyphName[] = [
    'map',
    'divisions',
    'crew',
    'you',
    'send',
    'clean',
    'respect',
    'flash',
    'attack',
    'contested',
    'fading',
    'lead',
    'shaka',
    'skull',
    'fox',
    'bomb',
    'dice',
    'oni',
    'rocket',
    'heart',
    'ghost',
  ];

  it('renders all 21 semantic CSS-variable glyphs with multi-part classes', () => {
    for (const name of GLYPHS) {
      const html = renderToStaticMarkup(<VektGlyph name={name} play />);
      expect(html).toContain('vk-svg');
      expect(html).toContain('vk-play');
      expect(html).toContain('var(--vk-');
      expect(html).toContain('vp-');
    }
  });

  it('keeps unique clipPath ids when rendering crew and you multiple times', () => {
    const html = renderToStaticMarkup(
      <>
        <VektGlyph name="crew" />
        <VektGlyph name="crew" />
      </>,
    );
    const ids = Array.from(html.matchAll(/<clipPath id="([^"]+)"/g), (m) => m[1]);
    expect(ids.length).toBe(8);
    expect(new Set(ids).size).toBe(8);
  });

  it('maps legacy Icon names cleanly and switches white fill hint to indigo surface', () => {
    const masteredCheck = renderToStaticMarkup(<Icon name="check" fill="#ffffff" />);
    expect(masteredCheck).toContain('data-surface="indigo"');
    expect(masteredCheck).toContain('vp-chk');
    // No surface given: the glyph inherits the page theme's --vk-* row.
    expect(renderToStaticMarkup(<Icon name="check" />)).not.toContain('data-surface');
    expect(renderToStaticMarkup(<VektGlyph name="crew" />)).not.toContain('data-surface');
    expect(renderToStaticMarkup(<VektGlyph name="crew" surface="aubergine" />)).toContain('data-surface="aubergine"');
    expect(iconPaths('sword').line.length).toBeGreaterThan(10);
  });
});

describe('Starter identity catalog & PlayerCard', () => {
  it('ships 10 banners, 12 starter emblems, 16 titles, and 5 trims unlocked by default', () => {
    expect(STARTER_EMBLEMS).toHaveLength(12);
    expect(STARTER_BANNERS).toHaveLength(10);
    expect(STARTER_TITLES).toHaveLength(16);
    expect(STARTER_EMBLEMS.every((e) => e.unlockedByDefault)).toBe(true);
    expect(STARTER_BANNERS.every((b) => b.unlockedByDefault)).toBe(true);
    expect(STARTER_TITLES.every((t) => t.unlockedByDefault)).toBe(true);
    expect(CARD_TRIMS).toHaveLength(5);
  });

  it('renders PlayerCard across all 10 banner colorways and CardCustomizer', () => {
    for (const banner of STARTER_BANNERS) {
      const html = renderToStaticMarkup(
        <PlayerCard
          name="Ada"
          loadout={{ ...DEFAULT_LOADOUT, bannerId: banner.id, trimId: 'auto' }}
          subtitle="Low Tide"
        />,
      );
      expect(html).toContain('data-player-card');
      expect(html).toContain(banner.bgHex);
      expect(html).toContain('Ada');
    }
    const customizerHtml = renderToStaticMarkup(
      <CardCustomizer name="Ada" loadout={DEFAULT_LOADOUT} onChange={() => {}} onClose={() => {}} />,
    );
    expect(customizerHtml).toContain('data-card-customizer');
    expect(customizerHtml).toContain('Banner');
  });

  it('derives deterministic presets for fellow crew members', () => {
    expect(starterLoadoutFor('Ada')).toEqual(starterLoadoutFor('Ada'));
    expect(starterLoadoutFor('Ada')).not.toEqual(starterLoadoutFor('Rico'));
  });
});

describe('touch feedback', () => {
  // A stand-in for a touched element: closest() finds the button it sits in.
  const touched = (attrs: Record<string, string>, opts: { cta?: boolean; disabled?: boolean } = {}) => {
    const button = {
      disabled: opts.disabled ?? false,
      classList: { contains: (c: string) => c === 'vekt-cta' && !!opts.cta },
      hasAttribute: (a: string) => a in attrs,
      getAttribute: (a: string) => attrs[a] ?? null,
    };
    return { closest: () => button } as unknown as Element;
  };

  it('ticks for toggles and tabs, is firmer for a main action, and is silent otherwise', () => {
    expect(touchKind(touched({ 'aria-pressed': 'false' }))).toBe('tick');
    expect(touchKind(touched({ 'aria-selected': 'true' }))).toBe('tick');
    expect(touchKind(touched({}, { cta: true }))).toBe('commit');
    expect(touchKind(touched({}, { cta: true, disabled: true }))).toBeNull();
    expect(touchKind(touched({}))).toBeNull();
    expect(touchKind({ closest: () => null } as unknown as Element)).toBeNull();
    expect(touchKind(null)).toBeNull();
  });
});

describe('haptic de-duplication', () => {
  it('counts two calls in the same touch as one', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    vi.spyOn(performance, 'now').mockReturnValueOnce(clock + 1000).mockReturnValueOnce(clock + 1010).mockReturnValueOnce(clock + 1200);
    clock += 2000;
    haptic('tick');
    haptic('commit');
    haptic('tick');
    expect(vibrate).toHaveBeenCalledTimes(2);
  });
});
