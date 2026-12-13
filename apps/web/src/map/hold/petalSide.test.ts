import { afterEach, describe, expect, it, vi } from 'vitest';
import { PETAL_SIDE_KEY, readPetalSide, sideOf, usePetalSide } from './petalSide';

afterEach(() => vi.unstubAllGlobals());

const stubStorage = (storage: Partial<Storage>) => vi.stubGlobal('localStorage', storage);

describe('readPetalSide', () => {
  it('defaults to right', () => {
    stubStorage({ getItem: () => null });
    expect(readPetalSide()).toBe('right');
  });
  it('reads junk and blocked storage as right', () => {
    stubStorage({ getItem: () => 'sideways' });
    expect(readPetalSide()).toBe('right');
    stubStorage({ getItem: () => { throw new Error('blocked'); } });
    expect(readPetalSide()).toBe('right');
  });
  it('reads left', () => {
    stubStorage({ getItem: () => 'left' });
    expect(readPetalSide()).toBe('left');
  });
});

describe('usePetalSide', () => {
  it('persists a change', async () => {
    const setItem = vi.fn();
    stubStorage({ getItem: () => null, setItem });
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    let set: (s: 'left' | 'right') => void = () => {};
    const Probe = () => {
      const [side, setter] = usePetalSide();
      set = setter;
      return createElement('i', { 'data-side': side });
    };
    expect(renderToStaticMarkup(createElement(Probe))).toContain('data-side="right"');
    set('left');
    expect(setItem).toHaveBeenCalledWith(PETAL_SIDE_KEY, 'left');
    // Server renders always read the server snapshot, so the notify half is not visible here.
  });
});

describe('sideOf', () => {
  it('maps to the layout side', () => {
    expect(sideOf('right')).toBe(1);
    expect(sideOf('left')).toBe(-1);
  });
});
