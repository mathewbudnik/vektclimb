// A problem in the map-first look (switch on): the photo full screen, the panel in a glass sheet, glass Previous and Next.
// The same page with the switch off is ProblemView.test.tsx.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { browseKey, type Pt, type SprayProblem, type SprayRole } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { card as listCard } from './browseFixtures';
import { DEFAULT_BROWSE } from './browseFilter';
import { forgetVisits } from './browseSession';
import { socialOf } from './socialFixtures';

const noop = () => {};
let glassOn = true;
vi.mock('../map/mapFirst', async (orig) => ({ ...(await orig<typeof import('../map/mapFirst')>()), mapFirstOn: () => glassOn }));
let q: { isPending: boolean; isError: boolean; data: SprayProblem | null | undefined; error: unknown; refetch: () => void };
let pages: { items: ReturnType<typeof listCard>[]; nextCursor: string | null; total: number | null }[] | undefined;
vi.mock('./useBrowse', () => ({ useBrowse: () => ({ data: pages ? { pages } : undefined, hasNextPage: false, fetchNextPage: async () => ({}) }) }));
vi.mock('./useHolds', () => ({ useHolds: () => ({ data: undefined }) }));
vi.mock('./useProblems', () => ({ useProblem: () => q, useProblemActions: () => ({ remove: noop, hide: noop }) }));
vi.mock('./usePhotoUrl', () => ({ usePhotoUrl: () => ({ url: 'blob:abc', failed: false, retry: noop }) }));
vi.mock('./ProblemListActions', () => ({ ProblemListActions: (p: { problemId: string }) => <div data-list-actions={p.problemId} /> }));
vi.mock('./useSprayLists', () => ({ useProblemLists: () => ({ data: undefined }), useListActions: () => ({ benchmark: noop }) }));
const idle = { isPending: false, isError: false, data: { pages: [{ items: [], total: 0, nextCursor: null }], pageParams: [''] }, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: noop, refetch: noop };
vi.mock('./useSocial', () => ({
  useSocial: () => ({ data: socialOf({}) }),
  usePendingLogs: () => ({ rows: [], reload: noop }),
  useActivity: () => idle,
  useSprayComments: () => idle,
  useLogActions: () => ({ log: noop, edit: noop, undo: noop, removeQueued: noop }),
  useLike: () => ({ set: noop, busy: false }),
  useVote: () => ({ vote: noop, busy: false }),
  useCommentActions: () => ({ post: noop, edit: noop, remove: noop, refresh: noop }),
}));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => ({ isPending: false, isError: false, data: { id: 'u1', profileComplete: true } }) }));

const { ProblemViewView } = await import('./ProblemView');

const sq = (n: number): Pt[] => [[0.05 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.25]];
const hold = (n: number, role: SprayRole) => ({ id: `h${n}`, role, points: sq(n), removed: false });
const problem: SprayProblem = {
  id: 'p1', version: 1, name: 'Quiet Otter', grade: 3, footRule: { key: 'marked', text: null }, description: null, tags: [], status: 'published',
  createdAt: 1, updatedAt: 1, publishedAt: 1,
  wall: { id: 'w1', name: '30° wall', angleDeg: 30 }, gym: { slug: 'sst', name: 'Momentum Silver Street' }, photo: { id: 'ph1', width: 2048, height: 1536, version: 1, current: true, replacedAt: null },
  setter: { userId: 'u9', name: 'Sam' }, own: false, canEdit: false, canEditHolds: false, canHide: false, canDelete: false, hidden: false, benchmark: false,
  holds: [hold(1, 'start'), hold(2, 'hand'), hold(3, 'finish')],
};
let list: string | undefined;
const html = () => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><ProblemViewView problemId="p1" list={list} go={noop} back={<i data-back />} /></QueryClientProvider>);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const nav = (h: string, name: string) => (h.match(/<button[^>]*>/g) ?? []).find((b) => b.includes(`aria-label="${name}"`));

beforeEach(() => {
  glassOn = true;
  q = { isPending: false, isError: false, data: problem, error: null, refetch: noop };
  pages = undefined;
  list = undefined;
  forgetVisits();
  vi.stubGlobal('navigator', { onLine: true });
});

describe('a problem in glass', () => {
  it('is the photo full screen, framed on the holds, with back and ⋯ over it and the panel in a glass sheet', () => {
    const h = html();
    expect(h).toContain('data-spray-glass="problem"');
    expect(h).toContain('data-problem-backdrop');
    expect(h).toContain('data-photo-viewer="view"');
    expect(h).toContain('data-back');
    expect(h).toMatch(/<button[^>]*aria-label="More"/);
    expect(h).toContain('data-sheet="problem"');
    expect(h).toContain('data-problem-page="p1"');
    expect(h).toContain('data-list-actions="p1"');
    expect(h).toContain('data-set-by');
    expect(text(h)).toContain('Quiet Otter');
    // Under the name, the wall and the date (the grade is the big number just below).
    expect(text(h)).toMatch(/Quiet Otter 30° wall · \d+ (Dec|Jan) (1969|1970) V3/);
    // The log tick is the sheet's one filled glass action, as the mock-up's Log a send.
    expect(nav(h, 'Log this climb')).toContain('vekt-glass-fill');
    expect(h).not.toContain('<header');
    // The zoom controls are glass and at the photo's foot, clear of back and ⋯.
    expect(nav(h, 'Zoom in')).toContain('vekt-glass');
  });
  it('Previous and Next are glass at the photo’s foot', () => {
    list = browseKey('ph1', DEFAULT_BROWSE);
    pages = [{ items: [listCard({ id: 'a' }), listCard({ id: 'p1' }), listCard({ id: 'c' })], nextCursor: null, total: 3 }];
    const h = html();
    expect(nav(h, 'Previous problem')).toContain('vekt-glass');
    expect(nav(h, 'Next problem')).toContain('vekt-glass');
    expect(h).toMatch(/role="group" aria-label="Problems in this list" class="absolute bottom-2 left-2/);
  });
  it('while it loads from a list card it is the same glass screen, with the card in the sheet and no old page', () => {
    list = browseKey('ph1', DEFAULT_BROWSE);
    pages = [{ items: [listCard({ id: 'a' }), listCard({ id: 'p1', name: 'Card Otter' }), listCard({ id: 'c' })], nextCursor: null, total: 3 }];
    q = { isPending: true, isError: false, data: undefined, error: null, refetch: noop };
    const h = html();
    expect(h).toContain('data-spray-glass="problem"');
    expect(h).toContain('data-sheet="problem"');
    expect(h).toContain('data-problem-placeholder="p1"');
    expect(text(h)).toContain('Card Otter');
    // The grade in the 800 weight, where the send bar's grade will be.
    expect(h).toMatch(/font-\[800\][^>]*>V4</);
    expect(h).not.toContain('<header');
    expect(nav(h, 'Next problem')).toContain('vekt-glass');
  });
  it('with the switch off it is the old page', () => {
    glassOn = false;
    const h = html();
    expect(h).not.toContain('data-spray-glass');
    expect(h).not.toContain('data-sheet="problem"');
    expect(h).toContain('data-problem-page="p1"');
    expect(nav(h, 'Zoom in')).not.toContain('vekt-glass');
    expect(nav(h, 'Log this climb')).toContain('bg-indigo');
  });
});
