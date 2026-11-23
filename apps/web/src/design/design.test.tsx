import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextChipState } from './sendState';
import { haptic, isClickEnabled, setClickEnabled } from './haptics';
import { LogButton } from './LogButton';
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
    expect(themeForPath('/stack/')).toBe('obsidian');
    expect(themeForPath('/stack')).toBe('obsidian');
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
