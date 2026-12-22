import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
let canGoBack = true;
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ history: { canGoBack: () => canGoBack, back: () => calls.push('back') } }) }));
const { SprayBack, backTarget, useSprayDone, useSprayLeave } = await import('./SprayBack');

describe('SprayBack', () => {
  it('is a labelled 44 px button', () => {
    const h = renderToStaticMarkup(<SprayBack go={() => {}} fallback="/spray/w1" />);
    expect(h).toContain('aria-label="Back"');
    expect(h).toContain('size-11');
  });
  it('goes back through the router when the app has an earlier entry, else to the fallback', () => {
    const go: string[] = [];
    expect(backTarget({ canGoBack: () => true }, '/spray/w1')).toBe('back');
    expect(backTarget({ canGoBack: () => false }, '/spray/w1')).toBe('/spray/w1');
    expect(go).toEqual([]);
  });
});

describe('after a save or a delete', () => {
  const done = (earlier: boolean) => {
    canGoBack = earlier;
    calls.length = 0;
    const went: [string, { replace?: boolean } | undefined][] = [];
    let leave: (fallback: string) => void = () => {};
    const Probe = () => {
      leave = useSprayDone((href, opts) => went.push([href, opts]));
      return null;
    };
    renderToStaticMarkup(<Probe />);
    leave('/spray/w1');
    return { back: [...calls], went };
  };
  it('goes back to the earlier page when the app has one, so Back never shows the same page twice', () => expect(done(true)).toEqual({ back: ['back'], went: [] }));
  it('else puts the fallback in place of this page', () => expect(done(false)).toEqual({ back: [], went: [['/spray/w1', { replace: true }]] }));
});

describe('back on a screen with steps', () => {
  const press = (first: () => boolean) => {
    canGoBack = true;
    calls.length = 0;
    const went: string[] = [];
    let leave: () => void = () => {};
    const Probe = () => {
      leave = useSprayLeave((href) => went.push(href), '/spray/w1', first);
      return null;
    };
    renderToStaticMarkup(<Probe />);
    leave();
    return { back: [...calls], went };
  };
  it('stays on the page when the screen steps back itself', () => expect(press(() => true)).toEqual({ back: [], went: [] }));
  it('leaves as usual from the first step', () => expect(press(() => false)).toEqual({ back: ['back'], went: [] }));
});
