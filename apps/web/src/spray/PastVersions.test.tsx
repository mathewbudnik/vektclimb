import type { SprayPhotoHistory, SprayWallPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';

const noop = () => {};
type Q<T> = { isPending: boolean; isError: boolean; data: T | null | undefined; error: unknown; refetch: () => void };
let historyQ: Q<SprayPhotoHistory>;
let wallQ: Q<SprayWallPage>;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };
vi.mock('./useReset', () => ({ usePhotoHistory: () => historyQ }));
vi.mock('./useSpray', () => ({ useSprayWall: () => wallQ }));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: noop, history: { back: noop, canGoBack: () => false } }), useParams: () => ({ wallId: 'w1' }) }));

const { PastVersionsView } = await import('./PastVersions');

const at = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 18);
const photo = (over: Partial<SprayPhotoHistory['photos'][number]>): SprayPhotoHistory['photos'][number] => ({ id: 'p1', version: 1, width: 2048, height: 1536, publishedAt: at(2026, 11, 3), replacedAt: at(2026, 12, 1), current: false, problemCount: 4, ...over });
const history = (...photos: SprayPhotoHistory['photos']): SprayPhotoHistory => ({ photos });
const ready = <T,>(data: T | null | undefined): Q<T> => ({ isPending: false, isError: false, data, error: null, refetch: noop });
const wallPage = { gym: { slug: 'sst', name: 'Momentum Silver Street' }, wall: { id: 'w1', name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: 'p3', width: 2048, height: 1536, version: 3 } }, canEdit: false, draftPhoto: null, angleLocked: true, pastCount: 2, reset: null } as SprayWallPage;
const html = () => renderToStaticMarkup(<PastVersionsView wallId="w1" go={noop} back={<i />} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

beforeEach(() => {
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  wallQ = ready(wallPage);
  historyQ = ready(history(photo({ id: 'p3', version: 3, replacedAt: null, current: true, publishedAt: at(2026, 12, 1), problemCount: 12 }), photo({ id: 'p1', version: 1 })));
  vi.stubGlobal('navigator', { onLine: true });
});

describe('PastVersionsView', () => {
  it('is a list of links: the current photo first with Now, then each old one with its dates', () => {
    const h = html();
    const ul = h.match(/<ul[^>]*>[\s\S]*<\/ul>/)?.[0] ?? '';
    const rows = [...ul.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);
    expect(rows).toEqual([
      ['/spray/w1', 'Photo 3 · Now · 12 problems'],
      ['/spray/w1/past/p1', 'Photo 1 · 3 Nov to 1 Dec 2026 · 4 problems'],
    ]);
    expect(text(h)).toContain('Past versions');
    expect(h).toMatch(/<ul[^>]*aria-label="Photo versions"/);
  });
  it('rows are 44 px with inset focus rings', () => {
    for (const a of html().match(/<a [^>]*>/g) ?? []) {
      expect(a, a).toContain('min-h-11');
      expect(a, a).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
  it('a version with no problems (staff see it) says No problems', () => {
    historyQ = ready(history(photo({ id: 'p2', version: 2, problemCount: 0 })));
    expect(text(html())).toContain('Photo 2 · 3 Nov to 1 Dec 2026 · No problems');
  });
  it('says so when there are no old versions', () => {
    historyQ = ready(history(photo({ id: 'p3', version: 3, replacedAt: null, current: true })));
    expect(text(html())).toContain('This wall has no past versions with problems.');
    expect(html()).toContain('href="/spray/w1"');
  });
  it('names the wall it is about', () => {
    expect(text(html())).toContain('40° wall');
  });
  it('has no game words and no due wording', () => {
    expect(text(html())).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|league|due|overdue)\b/i);
  });
});

describe('PastVersionsView states', () => {
  it('loading', () => {
    historyQ = { ...ready(undefined), isPending: true };
    const h = html();
    expect(text(h)).toContain('Loading past versions');
    expect(h).toContain('aria-busy');
  });
  it('error, with Try again', () => {
    historyQ = { ...ready(undefined), isError: true, error: new ApiError(500, 'failed') };
    expect(text(html())).toContain("Couldn't load past versions.");
    expect(text(html())).toContain('Try again');
  });
  it('a wall that is not there', () => {
    historyQ = ready<SprayPhotoHistory>(null);
    const h = html();
    expect(text(h)).toContain("This spray wall isn't available.");
    expect(h).toContain('href="/"');
  });
  it('offline', () => {
    historyQ = { ...ready(undefined), isError: true, error: new TypeError('Failed to fetch') };
    expect(text(html())).toContain("You're offline. Past versions need a connection.");
  });
  it('signed out', () => {
    historyQ = { ...ready(undefined), isError: true, error: new ApiError(401, 'unauthorized') };
    expect(text(html())).toContain('Sign in to see this spray wall.');
  });
});
