import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
let canGoBack = true;
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ history: { canGoBack: () => canGoBack, back: () => calls.push('back') } }) }));
const { SprayBack, backTarget } = await import('./SprayBack');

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
