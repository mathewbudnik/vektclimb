import type { SprayPhotoHistory, SprayWallPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const noop = () => {};
type Q<T> = { isPending: boolean; isError: boolean; data: T | null | undefined; error: unknown; refetch: () => void };
let historyQ: Q<SprayPhotoHistory>;
let wallQ: Q<SprayWallPage>;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };
let photoUrl: { url: string | null; failed: boolean; retry: () => void };
vi.mock('./useReset', () => ({ usePhotoHistory: () => historyQ, useHoldUse: () => ({ isPending: true, isError: false, data: undefined, refetch: noop }) }));
vi.mock('./useSpray', () => ({ useSprayWall: () => wallQ }));
vi.mock('./useHolds', () => ({ useHolds: () => ({ isPending: true, isError: false, data: undefined, refetch: noop }) }));
vi.mock('./usePhotoUrl', () => ({ usePhotoUrl: () => photoUrl }));
vi.mock('./ProblemBrowser', () => ({
  ProblemBrowser: (p: { photo: { id: string }; remember?: boolean }) => <div data-problem-browser={p.photo.id} data-remember={String(p.remember)} />,
}));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: noop, history: { back: noop, canGoBack: () => false } }), useParams: () => ({ wallId: 'w1', photoId: 'p1' }) }));

const { PastPhotoView, pastPhotoState } = await import('./PastPhoto');

const at = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 18);
const entry = (over: Partial<SprayPhotoHistory['photos'][number]> = {}): SprayPhotoHistory['photos'][number] => ({ id: 'p1', version: 1, width: 2048, height: 1536, publishedAt: at(2026, 11, 3), replacedAt: at(2026, 12, 1), current: false, problemCount: 4, ...over });
const cur = entry({ id: 'p3', version: 3, replacedAt: null, current: true });
const ready = <T,>(data: T | null | undefined): Q<T> => ({ isPending: false, isError: false, data, error: null, refetch: noop });
const wallPage = (canEdit = false) => ({ gym: { slug: 'sst', name: 'Momentum Silver Street' }, wall: { id: 'w1', name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: 'p3', width: 2048, height: 1536, version: 3 } }, canEdit, draftPhoto: null, angleLocked: true, pastCount: 2, reset: null }) as SprayWallPage;
const go = vi.fn();
const html = (photoId = 'p1') => renderToStaticMarkup(<PastPhotoView wallId="w1" photoId={photoId} go={go} back={<i />} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

beforeEach(() => {
  go.mockClear();
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  wallQ = ready(wallPage());
  historyQ = ready({ photos: [cur, entry()] });
  photoUrl = { url: 'blob:old', failed: false, retry: noop };
  vi.stubGlobal('navigator', { onLine: true });
});

describe('pastPhotoState', () => {
  const photos = [cur, entry()];
  it('is the photo for an old one in the list', () => {
    expect(pastPhotoState(photos, 'p1')).toEqual({ kind: 'photo', photo: entry() });
  });
  it('is a redirect for the current photo', () => {
    expect(pastPhotoState(photos, 'p3')).toEqual({ kind: 'redirect' });
  });
  it('is missing for an id that is not in the list (another wall, a draft, an unknown id)', () => {
    expect(pastPhotoState(photos, 'zzz')).toEqual({ kind: 'missing' });
    expect(pastPhotoState([], 'p1')).toEqual({ kind: 'missing' });
  });
});

describe('PastPhotoView', () => {
  it('shows the dates, the note, the photo with an alt that has the dates, and the old problems list', () => {
    const h = html();
    const t = text(h);
    expect(t).toContain('Photo from 3 Nov to 1 Dec 2026');
    expect(t).toContain('The wall was reset on 1 Dec 2026. These problems are kept as they were set.');
    expect(h).toContain('aria-label="Photo of 40° wall from 3 Nov to 1 Dec 2026"');
    expect(h).toContain('data-problem-browser="p1"');
    expect(h).toContain('data-remember="false"');
    expect(t).not.toContain('Set a problem');
  });
  it('still lists the old problems when the wall read fails or is loading', () => {
    wallQ = { isPending: false, isError: true, data: undefined, error: new TypeError('offline'), refetch: noop };
    expect(html()).toContain('data-problem-browser="p1"');
    wallQ = { isPending: true, isError: false, data: undefined, error: null, refetch: noop };
    expect(html()).toContain('data-problem-browser="p1"');
  });
  it('shows no heatmap toggle to climbers and the same toggle to staff', () => {
    expect(text(html())).not.toContain('Show hold use');
    wallQ = ready(wallPage(true));
    expect(text(html())).toContain('Show hold use');
  });
  it('an id that is not in this viewer list says the version is not available, with a link back to the wall', () => {
    const h = html('zzz');
    expect(text(h)).toContain("This past version isn't available.");
    expect(h).toMatch(/<a[^>]*href="\/spray\/w1"[^>]*>Back to the wall<\/a>/);
    expect(h).not.toContain('data-problem-browser');
  });
  it('the current photo id renders no past page (the screen replaces to the wall)', () => {
    const h = html('p3');
    expect(h).not.toContain('data-problem-browser');
    expect(text(h)).not.toContain("isn't available");
  });
  it('loading and failed photo', () => {
    historyQ = { ...ready(undefined), isPending: true };
    expect(text(html())).toContain('Loading the past version');
    historyQ = ready({ photos: [cur, entry()] });
    photoUrl = { url: null, failed: true, retry: noop };
    expect(text(html())).toContain("Couldn't load the photo.");
  });
});
