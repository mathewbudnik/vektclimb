// Map-first (switch on): a list's problems and a wall's lists are the kit's rows in its card, kept as links; the
// problems are the climb sheet's row (grade chip first, Sent at the end); New list and Remove are quiet glass pills.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayListItem, SprayListPage, SprayListSummary, SprayWallLists } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const noop = () => {};
vi.mock('../map/mapFirst', async (orig) => ({ ...(await orig<typeof import('../map/mapFirst')>()), mapFirstOn: () => true }));
vi.mock('./useSprayLists', () => ({
  useSprayList: () => ({}),
  useSaved: () => ({}),
  useWallLists: () => ({}),
  useListActions: () => ({ patch: noop, remove: noop, setIn: noop, order: noop, create: noop, gymOrder: noop }),
  refreshLists: noop,
}));
vi.mock('../safety/ReportSheet', () => ({ ReportSheet: () => <div data-report-sheet /> }));

const { SprayListPageView } = await import('./SprayListPage');
const { WallListsView } = await import('./WallLists');

const item = (over: Partial<SprayListItem> = {}): SprayListItem => ({ id: 'a1', name: 'Quiet Otter', grade: 3, footRule: { key: 'marked', text: null }, sent: false, benchmark: false, current: true, hidden: false, addedAt: 1, ...over });
const page = (over: Partial<SprayListPage> = {}): SprayListPage => ({
  id: 'l1', kind: 'personal', name: 'Projects', description: null, color: null, public: false, own: true, canEdit: true, owner: { id: 'u1', name: 'Me' },
  wall: { id: 'w1', name: '40° wall', angleDeg: 40 }, items: [item(), item({ id: 'a2', name: 'Red Fox', grade: 5, sent: true, benchmark: true })], count: 2, sent: 1, updatedAt: 1, ...over,
});
const sum = (over: Partial<SprayListSummary> = {}): SprayListSummary => ({ id: 'l1', kind: 'official', name: 'Warm-ups', color: null, public: false, count: 3, sent: 1, pastCount: 0, updatedAt: 1, ...over });
const lists = (): SprayWallLists => ({ canEdit: false, gym: [sum()], saved: { count: 2, sent: 1, onPhoto: 2 }, mine: [sum({ id: 'm1', kind: 'personal', name: 'Mine', count: 1, sent: 0 })] });

describe('spray list pages in glass', () => {
  it('a list’s problems: the climb sheet’s row as a link in the kit’s card, Remove a glass pill', () => {
    const h = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <SprayListPageView page={page()} offline={false} go={noop} />
      </QueryClientProvider>,
    );
    expect(h).toMatch(/<ol class="mx-4 overflow-hidden rounded-\[14px\][^"]*mt-3">/);
    expect(h).toMatch(/<li data-list-item="a2"[^>]*><a href="\/spray\/problem\/a2" data-row="problem-a2"[^>]*class="vekt-glass-row/);
    expect(h).toMatch(/data-row="problem-a2".*?>V5<\/span>.*?Red Fox.*?Marked feet only · Benchmark.*?>Sent<\/span>/s);
    expect(h).toMatch(/aria-label="Remove Quiet Otter"[^>]*class="vekt-glass/);
    expect(h).not.toContain('underline');
  });
  it('a wall’s lists: the kit’s rows as links, the wall’s name a group label, New list a glass pill', () => {
    const h = renderToStaticMarkup(<WallListsView wallId="w1" data={lists()} offline={false} go={noop} />);
    expect(h).toMatch(/<h2 id="lists-h-w1" class="type-label/);
    expect(h).toMatch(/<ul class="mx-4 overflow-hidden rounded-\[14px\]/);
    expect(h).toMatch(/<a href="\/spray\/list\/l1"[^>]*class="vekt-glass-row[^"]*"><span class="min-w-0 flex-1"><span class="block truncate text-\[16px\]">Warm-ups<\/span>/);
    expect(h).toMatch(/<button type="button" class="vekt-glass[^"]*">New list<\/button>/);
    expect(h).not.toContain('underline');
  });
});
