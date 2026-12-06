import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextChipState } from './sendState';
import { haptic, isClickEnabled, setClickEnabled } from './haptics';
import { LogButton } from './LogButton';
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

describe('LogButton', () => {
  it('is disabled at 0 and enabled with a count', () => {
    expect(renderToStaticMarkup(<LogButton count={0} />)).toMatch(/disabled=""/);
    expect(renderToStaticMarkup(<LogButton count={3} />)).not.toMatch(/disabled=""/);
    expect(renderToStaticMarkup(<LogButton count={3} />)).toContain('Log 3');
  });
});

describe('tab paths', () => {
  it('treats trailing slashes as the same route', () => {
    expect(isTabActive('/stack/', '/stack')).toBe(true);
    expect(isTabActive('/crew/', '/crew')).toBe(true);
    expect(isTabActive('/', '/')).toBe(true);
    expect(isTabActive('/crew', '/')).toBe(false);
  });
});

describe('springEase', async () => {
  const { springEase } = await import('./spring');
  it('starts at 0, overshoots a little, and lands on 1', () => {
    expect(springEase(0)).toBe(0);
    expect(springEase(1)).toBe(1);
    const peak = Math.max(...Array.from({ length: 100 }, (_, i) => springEase(i / 100)));
    expect(peak).toBeGreaterThan(1.02);
    expect(peak).toBeLessThan(1.1);
    expect(Math.abs(springEase(0.99) - 1)).toBeLessThan(0.01);
  });
});

describe('Direction-A VektGlyph & adaptive icons', () => {
  it.each(['bell', 'arrowLeft', 'caretDown', 'dotsThree', 'close', 'fit', 'sections', 'key', 'calendarPlus'] as const)('UI icon %s draws its one Remix Fill path', (name) => {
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
