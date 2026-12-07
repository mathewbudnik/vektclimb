import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WONT_PLAY, WontPlay, firstError } from './BetaPlayer';

describe('BetaPlayer error state', () => {
  it('says the clip won’t play, as an alert that lets taps through to the sides', () => {
    const html = renderToStaticMarkup(<WontPlay />);
    expect(WONT_PLAY).toBe('This clip won’t play here.');
    expect(html).toContain('This clip won’t play here.');
    expect(html).toContain('role="alert"');
    expect(html).toContain('pointer-events-none');
  });

  it('asks for a fresh list only on a clip’s first error', () => {
    const seen = new Set<string>();
    expect(firstError(seen, 'a')).toBe(true);
    expect(firstError(seen, 'a')).toBe(false);
    expect(firstError(seen, 'b')).toBe(true);
  });
});
