import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BetaClip, BetaList } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BetaStrip } from './BetaStrip';
import { BETA_STATUS_KEY, betaListKey } from './useBeta';

const CLIMB = 'c-yellow';

beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 }))));
afterEach(() => vi.unstubAllGlobals());

const clip = (over: Partial<BetaClip> = {}): BetaClip => ({
  id: 'b1',
  userId: 'u-lena',
  name: 'Lena K.',
  own: false,
  kind: 'send',
  durationMs: 24_000,
  createdAt: Date.UTC(2026, 11, 4, 18),
  videoUrl: '/api/beta/media/b1/video?exp=1&sig=s',
  posterUrl: null,
  ...over,
});

function render(list: BetaList | undefined, signedIn = true, enabled = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(BETA_STATUS_KEY, enabled);
  if (list) qc.setQueryData(betaListKey(CLIMB), list);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <BetaStrip climbId={CLIMB} name="V4 Yellow" signedIn={signedIn} sentHere={false} />
    </QueryClientProvider>,
  );
}

const tiles = (html: string) => [...html.matchAll(/data-beta-clip="([^"]+)"/g)].map((m) => m[1]);

describe('BetaStrip', () => {
  it('renders nothing when beta is off', () => {
    expect(render({ enabled: false, clips: [clip()] })).toBe('');
  });

  it('renders nothing while the status says beta is off, signed in or out', () => {
    expect(render({ enabled: true, clips: [clip()] }, true, false)).toBe('');
    expect(render(undefined, false, false)).toBe('');
  });

  it('signed out: one muted line', () => {
    const html = render(undefined, false);
    expect(html).toContain('Sign in to watch beta');
    expect(html).not.toContain('data-beta-add');
  });

  it('shows the header, the Add beta tile and a tile per clip', () => {
    const html = render({ enabled: true, clips: [clip(), clip({ id: 'b2', userId: 'u-marco', name: 'Marco', durationMs: 41_000 })] });
    expect(html).toContain('data-beta-strip');
    expect(html).toContain('>Beta<');
    expect(html).toContain('2 clips');
    expect(html).toContain('data-beta-add');
    expect(html).toContain('Add beta');
    expect(tiles(html)).toEqual(['b1', 'b2']);
    expect(html).toContain('0:24');
    expect(html).toContain('0:41');
    expect(html).toContain('Lena K.');
  });

  it('puts your own clip first, as "Your beta" in accent text', () => {
    const html = render({ enabled: true, clips: [clip(), clip({ id: 'mine', userId: 'u-me', name: 'Boodnik', own: true })] });
    expect(tiles(html)).toEqual(['mine', 'b1']);
    expect(html).toMatch(/text-yours[^>]*>Your beta</);
    expect(html).toContain('data-beta-add');
  });

  it('says "1 clip" for one', () => {
    expect(render({ enabled: true, clips: [clip()] })).toContain('1 clip<');
  });

  it('tags a try clip "Try"', () => {
    const html = render({ enabled: true, clips: [clip({ kind: 'try' }), clip({ id: 'b2' })] });
    expect(html.match(/data-beta-try/g)?.length).toBe(1);
    expect(html).toMatch(/data-beta-try[^>]*>Try</);
  });
});
