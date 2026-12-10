import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayWallPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';

const noop = () => {};
type Q = { isPending: boolean; isError: boolean; data: SprayWallPage | null | undefined; error: unknown; refetch: () => void };
let q: Q;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };
let photoUrl: { url: string | null; failed: boolean; retry: () => void };
vi.mock('./useSpray', () => ({
  useSprayWall: () => q,
  useSprayActions: () => ({ create: noop, save: noop, upload: noop, publish: noop, retire: noop }),
}));
vi.mock('./useProblems', () => ({ useMyProblems: () => ({ isPending: false, isError: false, data: { items: [] }, refetch: noop }) }));
vi.mock('./usePhotoUrl', () => ({ usePhotoUrl: () => photoUrl }));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: noop, history: { back: noop } }), useParams: () => ({ wallId: 'w1' }) }));

const { SprayWallView } = await import('./SprayWallScreen');

const page = (over: Partial<SprayWallPage> = {}): SprayWallPage => ({
  gym: { slug: 'sst', name: 'Momentum Silver Street' },
  wall: { id: 'w1', name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: 'p1', width: 2048, height: 1536, version: 1 } },
  canEdit: false,
  draftPhoto: null,
  angleLocked: true,
  ...over,
});
const ready = (data: SprayWallPage | null | undefined) => ({ isPending: false, isError: false, data, error: null, refetch: noop });
const html = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <SprayWallView wallId="w1" go={noop} back={<i />} />
    </QueryClientProvider>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

beforeEach(() => {
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  q = ready(page());
  photoUrl = { url: 'blob:abc', failed: false, retry: noop };
  vi.stubGlobal('navigator', { onLine: true });
});

describe('SprayWallView', () => {
  it('loading', () => {
    q = { ...ready(undefined), isPending: true };
    const h = html();
    expect(h).toContain('Loading the spray wall');
    expect(h).toContain('aria-busy');
  });
  it('error', () => {
    q = { ...ready(undefined), isError: true, error: new ApiError(500, 'failed') };
    const t = text(html());
    expect(t).toContain("Couldn't load the spray wall.");
    expect(t).toContain('Try again');
  });
  it('offline by flag and by network failure', () => {
    q = { ...ready(undefined), isError: true, error: new TypeError('Failed to fetch') };
    expect(text(html())).toContain("You're offline. The spray wall needs a connection.");
    expect(text(html())).toContain('Try again');
    vi.stubGlobal('navigator', { onLine: false });
    q = ready(page());
    expect(text(html())).toContain("You're offline. The spray wall needs a connection.");
  });
  it('signed out, 401 and profile not finished', () => {
    me = { isPending: false, isError: false, data: undefined };
    let h = html();
    expect(text(h)).toContain('Sign in to see this spray wall.');
    expect(text(h)).toContain('Sign in');
    me = { isPending: false, isError: false, data: { id: 'u', profileComplete: false } };
    expect(text(html())).toContain('Finish profile');
    me = { isPending: false, isError: false, data: { id: 'u', profileComplete: true } };
    q = { ...ready(undefined), isError: true, error: new ApiError(401, 'unauthorized') };
    h = html();
    expect(text(h)).toContain('Sign in to see this spray wall.');
  });
  it('missing', () => {
    q = ready(null);
    const h = html();
    expect(h).toContain('data-spray-missing');
    expect(text(h)).toContain("This spray wall isn't available.");
    expect(text(h)).toContain('Back to the map');
    expect(h).toContain('href="/"');
  });
  it('shows the title, the angle line and the photo with its size and alt', () => {
    const h = html();
    const t = text(h);
    expect(t).toContain('40° wall');
    expect(t).toContain('40° · Momentum Silver Street');
    expect(t).not.toContain('Draft');
    const img = h.match(/<img[^>]*data-spray-photo[^>]*>/)?.[0] ?? '';
    expect(img).toContain('src="blob:abc"');
    expect(img).toContain('width="2048"');
    expect(img).toContain('height="1536"');
    const viewer = h.match(/<div[^>]*role="application"[^>]*>/)?.[0] ?? '';
    expect(viewer).toContain('aria-label="Photo of 40° wall, the 40° spray wall at Momentum Silver Street"');
    expect(viewer).toContain('touch-pan-y');
    expect(viewer).not.toContain('touch-none');
    expect(viewer).toContain('aspect-ratio:2048 / 1536');
    for (const name of ['Zoom in', 'Zoom out', 'Fit']) expect(h).toContain(`aria-label="${name}"`);
    expect(t).not.toContain("Problems for this wall aren't in the app yet.");
    expect(h).not.toContain('For staff');
  });
  it('a published wall offers Set a problem to any signed-in player, then Your problems', () => {
    for (const canEdit of [false, true]) {
      q = ready(page({ canEdit }));
      const h = html();
      const link = h.match(/<a[^>]*data-set-problem[^>]*>[^<]*<\/a>/)?.[0] ?? '';
      expect(link).toContain('href="/spray/w1/new"');
      expect(link).toContain('Set a problem');
      expect(link).toContain('min-h-11');
      expect(h).toContain('data-my-problems');
      expect(h.indexOf('data-set-problem')).toBeLessThan(h.indexOf('data-my-problems'));
    }
  });
  it('a draft wall (staff only) has no Set a problem and no Your problems', () => {
    q = ready(page({ canEdit: true, angleLocked: false, wall: { ...page().wall, status: 'draft' } }));
    const h = html();
    expect(h).not.toContain('data-set-problem');
    expect(h).not.toContain('data-my-problems');
  });
  it('the zoom buttons are 44 px with inset focus rings', () => {
    const buttons = html().match(/<button[^>]*aria-label="(?:Zoom in|Zoom out|Fit)"[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(3);
    for (const b of buttons) {
      expect(b).toContain('min-h-11');
      expect(b).toContain('min-w-11');
      expect(b).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
  it('shows a loading box with the photo ratio, then a failure with Try again', () => {
    photoUrl = { url: null, failed: false, retry: noop };
    const h = html();
    expect(text(h)).toContain('Loading the photo');
    expect(h).toContain('aspect-ratio:2048 / 1536');
    photoUrl = { url: null, failed: true, retry: noop };
    expect(text(html())).toContain("Couldn't load the photo.");
  });
  it('staff see the panel and the Draft mark; a photo-less draft says No photo yet.', () => {
    q = ready(page({ canEdit: true, angleLocked: false, wall: { ...page().wall, status: 'draft', photo: null } }));
    const h = html();
    const t = text(h);
    expect(t).toContain('For staff');
    expect(t).toContain('40° · Momentum Silver Street · Draft');
    expect(t).toContain('No photo yet.');
    expect(t).not.toContain("Problems for this wall aren't in the app yet.");
    expect(h).not.toContain('data-set-problem');
    expect(h).not.toContain('data-spray-photo');
  });
  it('has no game words', () => {
    for (const canEdit of [false, true]) {
      q = ready(page({ canEdit, draftPhoto: canEdit ? { id: 'd', width: 800, height: 600, version: null } : null }));
      expect(text(html())).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|league)\b/i);
    }
  });
});
