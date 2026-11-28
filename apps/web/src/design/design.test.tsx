import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextChipState } from './sendState';
import { haptic, isClickEnabled, setClickEnabled } from './haptics';
import { LogButton } from './LogButton';
import { Icon, iconPaths, VektGlyph, type VektGlyphName } from './icons';
import { CardCustomizer, PlayerCard } from './PlayerCard';
import { CARD_TRIMS, DEFAULT_LOADOUT, STARTER_BANNERS, STARTER_EMBLEMS, STARTER_TITLES } from './identityCatalog';
import { starterLoadoutFor } from './useLoadout';
import { isTabActive, themeForPath } from './TabBar';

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
    expect(themeForPath('/stack/')).toBe('paper');
    expect(themeForPath('/stack')).toBe('paper');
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

describe('Unified VEKT duotone UI icons & starter emblems', () => {
  it.each(['bell', 'arrowLeft', 'caretDown', 'dotsThree'] as const)('plain icon %s draws its own paths, not the close X', (name) => {
    const html = renderToStaticMarkup(<Icon name={name} />);
    expect(html).toContain(iconPaths(name).line);
    expect(html).not.toContain(iconPaths('close').line);
  });

  const UI_GLYPHS: VektGlyphName[] = [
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
  ];
  const EMBLEM_GLYPHS: VektGlyphName[] = ['shaka', 'skull', 'fox', 'bomb', 'dice', 'oni', 'rocket', 'heart', 'ghost'];

  it('renders all 12 UI glyphs cleanly in currentColor duotone and all 9 starter emblems with ink contrast', () => {
    for (const name of UI_GLYPHS) {
      const html = renderToStaticMarkup(<VektGlyph name={name} />);
      expect(html).toContain('vk-svg');
      expect(html).toContain('fill="currentColor"');
      expect(html).not.toContain('#E5D849');
    }
    for (const name of EMBLEM_GLYPHS) {
      const html = renderToStaticMarkup(<VektGlyph name={name} play />);
      expect(html).toContain('vk-svg');
      expect(html).toContain('vk-play');
      expect(html).toContain('var(--vk-');
      expect(html).toContain('paint-order:stroke');
    }
  });

  it('keeps unique clipPath ids when rendering bomb emblems multiple times', () => {
    const html = renderToStaticMarkup(
      <>
        <VektGlyph name="bomb" />
        <VektGlyph name="bomb" />
      </>,
    );
    const ids = Array.from(html.matchAll(/<clipPath id="([^"]+)"/g), (m) => m[1]);
    expect(ids.length).toBe(2);
    expect(new Set(ids).size).toBe(2);
  });

  it('maps Icon names cleanly to crisp currentColor duotone paths', () => {
    const masteredCheck = renderToStaticMarkup(<Icon name="check" fill="#ffffff" />);
    expect(masteredCheck).toContain('viewBox="0 0 256 256"');
    expect(masteredCheck).toContain('fill="#ffffff"');
    expect(renderToStaticMarkup(<Icon name="close" />)).toContain('viewBox="0 0 256 256"');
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
