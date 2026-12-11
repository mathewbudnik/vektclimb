import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayProblemCard } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';
import { card, PHOTO } from './browseFixtures';
import { forgetVisits, rememberVisit } from './browseSession';
import { DEFAULT_BROWSE } from './browseFilter';

const noop = () => {};
const LIST = '00000000-0000-4000-8000-000000000001';
type B = {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  data: { pages: { items: SprayProblemCard[]; nextCursor: string | null; total: number | null }[] } | undefined;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  isPlaceholderData: boolean;
  fetchStatus: 'idle' | 'fetching' | 'paused';
  fetchNextPage: () => Promise<unknown>;
  refetch: () => void;
};
let b: B;
let rules: { isPending: boolean; isError: boolean; data: { canEdit: boolean; presets: { id: string; label: string }[] } | undefined };
let holdsQ: { data: { holds: { id: string; points: [number, number][] }[] } | null | undefined };
vi.mock('./useBrowse', () => ({ useBrowse: () => b, useBrowseCount: () => null, useFootRules: () => rules, useFootRuleActions: () => ({ add: noop, remove: noop }) }));
vi.mock('./useHolds', () => ({ useHolds: () => holdsQ }));
vi.mock('../safety/PersonMenu', () => ({ Sheet: ({ children }: { children: React.ReactNode }) => <section>{children}</section> }));
let wallLists: { data: { gym: { id: string; name: string }[]; mine: { id: string; name: string }[] } | null | undefined };
vi.mock('./useSprayLists', () => ({ useWallLists: () => wallLists }));
const { ProblemBrowser } = await import('./ProblemBrowser');

const page = (items: SprayProblemCard[], nextCursor: string | null = null, total: number | null = items.length) => ({ items, nextCursor, total });
const ready = (pages: ReturnType<typeof page>[]): B => ({ isPending: false, isError: false, error: null, data: { pages }, hasNextPage: pages[pages.length - 1]?.nextCursor != null, isFetchingNextPage: false, isFetchNextPageError: false, isPlaceholderData: false, fetchStatus: 'idle', fetchNextPage: async () => ({}), refetch: noop });
const html = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ProblemBrowser wall={{ id: 'w1' }} gym={{ slug: 'sst', name: 'SST' }} photo={{ id: 'p1', ...PHOTO }} url="blob:abc" go={noop} />
    </QueryClientProvider>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

beforeEach(() => {
  forgetVisits();
  b = ready([page([card(), card({ id: 'a2', name: 'Open Heron', grade: null })], 'more', 23)]);
  rules = { isPending: false, isError: false, data: { canEdit: false, presets: [] } };
  wallLists = { data: { gym: [{ id: LIST, name: 'Warm-ups' }], mine: [] } };
  holdsQ = { data: { holds: Array.from({ length: 8 }, (_, i) => ({ id: `h${i}`, points: [[0.1 + i * 0.05, 0.2], [0.12 + i * 0.05, 0.2], [0.12 + i * 0.05, 0.25]] })) } };
  vi.stubGlobal('navigator', { onLine: true });
});

describe('ProblemBrowser controls', () => {
  it('has the heading with the count, All and Yours, the search, Sort and Filters', () => {
    const h = html();
    expect(h).toMatch(/<h2[^>]*id="problems-h"[^>]*>Problems</);
    expect(h).toMatch(/<[^>]*role="status"[^>]*>[^<]*· 23/);
    expect(h).toMatch(/role="radiogroup"[^>]*aria-label="Show"/);
    expect(text(h)).toContain('All');
    expect(text(h)).toContain('Yours');
    expect(h).toMatch(/<input[^>]*type="search"[^>]*/);
    expect(h).toContain('aria-label="Search by name"');
    const sort = h.match(/<select[^>]*aria-label="Sort"[^>]*>.*?<\/select>/)?.[0] ?? '';
    expect(text(sort)).toBe(' Newest Easiest first Hardest first Recent activity ');
    expect(text(h)).toMatch(/Filters(?!,)/);
    expect(h).toContain('aria-haspopup="dialog"');
  });
  it('hides Sort in Yours', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, view: 'mine' }, null);
    expect(html()).not.toContain('aria-label="Sort"');
  });
  it('names the number of filters on the button, and shows the setter chip with Remove', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, gmin: 3, gmax: 5, vq: false, setter: 'u9' }, 'Sam');
    const h = html();
    expect(h).toContain('Filters, 2 on');
    expect(text(h)).toContain('Set by Sam');
    expect(h).toMatch(/<button[^>]*aria-label="Remove Set by Sam"/);
  });
  it('shows the remembered search in the box with a Clear search button', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, q: 'crimp' }, null);
    const h = html();
    expect(h).toMatch(/<input[^>]*value="crimp"/);
    expect(h).toContain('aria-label="Clear search"');
    expect(html()).toContain('Clear search');
  });
  it('every button, select and field has 44 px and an inset focus ring', () => {
    for (const el of html().match(/<(?:button|select|input)[^>]*>/g) ?? []) {
      if (/role="radio"/.test(el)) continue; // the segments are the shared Segmented, which is 44 px tall
      expect(el, el).toContain('min-h-11');
      expect(el, el).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
});

describe('ProblemBrowser list', () => {
  it('is a list named by the heading, one link per card, in order', () => {
    const h = html();
    expect(h).toMatch(/<ul[^>]*aria-labelledby="problems-h"/);
    expect(h.match(/<li[ >]/g)).toHaveLength(2);
    expect(h.indexOf('Quiet Otter')).toBeLessThan(h.indexOf('Open Heron'));
    const href = h.match(/<a [^>]*href="([^"]+)"/)?.[1] ?? '';
    expect(href.replace(/&amp;/g, '&')).toBe('/spray/problem/a1?list=photo%3Dp1%26mine%3D0%26sort%3Dnew%26vq%3D1');
  });
  it('shows Show more while there is another page, and not on the last', () => {
    expect(html()).toMatch(/<button[^>]*>Show more<\/button>/);
    b = ready([page([card()], null)]);
    expect(html()).not.toContain('Show more');
  });
  it('says so when loading more failed', () => {
    b = { ...b, isFetchNextPageError: true };
    expect(text(html())).toContain("Couldn't load more. Try again.");
  });
  it('offline, a previous list kept only as a placeholder is not shown: these problems need a connection, with Try again', () => {
    vi.stubGlobal('navigator', { onLine: false });
    b = { ...b, isPlaceholderData: true, fetchStatus: 'paused', isPending: true };
    const h = html();
    const t = text(h);
    expect(t).toContain("You're offline. These problems need a connection.");
    expect(t).toContain('Try again');
    expect(t).not.toContain('Showing what was loaded earlier');
    expect(h).not.toContain('data-problem-list');
  });
  it('online, a placeholder list stays, dimmed and busy', () => {
    b = { ...b, isPlaceholderData: true, fetchStatus: 'fetching', isPending: false };
    const ul = html().match(/<ul[^>]*data-problem-list[^>]*>/)?.[0] ?? '';
    expect(ul).toContain('aria-busy="true"');
    expect(ul).toContain('opacity-50');
  });
  it('a refused cursor offers Try again that starts from page 1, not Show more', () => {
    b = { ...b, isFetchNextPageError: true, error: Object.assign(new ApiError(400, 'invalid'), { reason: 'cursor' }) };
    const h = html();
    expect(text(h)).toContain("Couldn't load more. Try again.");
    expect(h).toMatch(/<button[^>]*data-restart[^>]*>Try again<\/button>/);
    expect(h).not.toContain('>Show more<');
  });
  it('the search box hides the browser own clear button, so there is one', () => {
    expect(html().match(/<input[^>]*type="search"[^>]*>/)?.[0]).toContain('webkit-search-cancel-button');
  });
  it('loading', () => {
    b = { ...b, isPending: true, data: undefined, fetchStatus: 'fetching' };
    const h = html();
    expect(text(h)).toContain('Loading problems');
    expect(h).toContain('aria-busy');
  });
  it('error with Try again', () => {
    b = { ...b, isPending: false, isError: true, data: undefined, error: new ApiError(500, 'failed') };
    const t = text(html());
    expect(t).toContain("Couldn't load the problems.");
    expect(t).toContain('Try again');
  });
  it('empty wall says so and offers Set a problem', () => {
    b = ready([page([], null, 0)]);
    const h = html();
    expect(text(h)).toContain('No problems on this wall yet.');
    expect(h).toMatch(/<a[^>]*href="\/spray\/w1\/new"[^>]*>Set a problem</);
  });
  it('no matches under a filter offers Clear filters', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, foot: 'none' }, null);
    b = ready([page([], null, 0)]);
    const t = text(html());
    expect(t).toContain('No problems match these filters.');
    expect(t).toContain('Clear filters');
  });
  it('a search with no matches is the same', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, q: 'zzz' }, null);
    b = ready([page([], null, 0)]);
    expect(text(html())).toContain('No problems match these filters.');
  });
  it('empty Yours', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, view: 'mine' }, null);
    b = ready([page([], null, 0)]);
    expect(text(html())).toContain('Problems you set on this wall show here.');
  });
  it('offline with what was loaded keeps the list and says so', () => {
    vi.stubGlobal('navigator', { onLine: false });
    const t = text(html());
    expect(t).toContain("You're offline. Showing what was loaded earlier.");
    expect(t).toContain('Quiet Otter');
  });
  it('offline with nothing loaded for this filter says these problems need a connection, not Loading', () => {
    vi.stubGlobal('navigator', { onLine: false });
    b = { ...b, isPending: true, data: undefined, fetchStatus: 'paused' };
    const t = text(html());
    expect(t).toContain("You're offline. These problems need a connection.");
    expect(t).not.toContain('Loading problems');
  });
  it('a failed fetch that is a network failure reads the same', () => {
    b = { ...b, isPending: false, isError: true, data: undefined, error: new TypeError('Failed to fetch') };
    expect(text(html())).toContain("You're offline. These problems need a connection.");
  });
  it('has no game words, and no due wording', () => {
    expect(text(html())).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|league|due|overdue)\b/i);
  });
});

describe('ProblemBrowser on a past version (S6)', () => {
  const htmlWith = (props: { remember?: boolean; canSet?: boolean; holdRequest?: { hold: string; n: number } | null }) =>
    renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <ProblemBrowser wall={{ id: 'w1' }} gym={{ slug: 'sst', name: 'SST' }} photo={{ id: 'p1', ...PHOTO }} url="blob:abc" go={noop} {...props} />
      </QueryClientProvider>,
    );
  it('with remember false starts from the defaults, not from what this session left on the wall', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, gmin: 3, vq: false, view: 'mine' }, null);
    expect(htmlWith({})).toContain('Filters, 1 on');
    const h = htmlWith({ remember: false });
    expect(text(h)).not.toContain('Filters, ');
    expect(h).toContain('aria-label="Sort"');
  });
  it('shows the hold chip with a Remove button, and counts it as a filter', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, hold: '11111111-1111-4111-8111-111111111111' }, null);
    const h = htmlWith({});
    expect(h).toContain('Filters, 1 on');
    expect(h).toMatch(/<span[^>]*data-hold-chip[^>]*>/);
    expect(text(h)).toContain('Uses the hold you picked');
    expect(h).toMatch(/<button[^>]*aria-label="Remove Uses the hold you picked"/);
  });
  it('an empty past version has no Set a problem link', () => {
    b = ready([page([], null, 0)]);
    expect(text(htmlWith({}))).toContain('Set a problem');
    const t = text(htmlWith({ canSet: false }));
    expect(t).not.toContain('Set a problem');
    expect(t).toContain('No problems on this wall yet.');
  });
});

describe('benchmarks, saved and lists (S7)', () => {
  it('shows a chip for each, with Clear, and counts them as filters', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, bench: true, saved: true, inList: LIST }, null);
    const h = html();
    expect(h).toContain('Filters, 3 on');
    for (const [attr, label] of [['data-bench-chip', 'Benchmarks'], ['data-saved-chip', 'Saved'], ['data-list-chip', 'In Warm-ups']] as const) {
      expect(h).toMatch(new RegExp(`<span[^>]*${attr}[^>]*>`));
      expect(h).toContain(`aria-label="Clear ${label}"`);
    }
  });
  it('a chip for a list says In a list until its name is known', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, inList: LIST }, null);
    wallLists = { data: undefined };
    expect(text(html())).toContain('In a list');
  });
  it('an empty list filter says so and links to the list', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, inList: LIST }, null);
    b = ready([page([], null, 0)]);
    const h = html();
    expect(text(h)).toContain('No problems from this list on the current photo. Open the list to see past versions.');
    expect(h).toMatch(new RegExp(`<a[^>]*href="/spray/list/${LIST}"[^>]*>Open the list<`));
    expect(text(h)).toContain('Clear filters');
  });
  it('an empty benchmark filter says so', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, bench: true }, null);
    b = ready([page([], null, 0)]);
    expect(text(html())).toContain('No benchmarks on the current photo.');
    expect(text(html())).not.toContain('No problems match these filters.');
  });
  it('an empty Saved filter is the plain no-match line', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, saved: true }, null);
    b = ready([page([], null, 0)]);
    expect(text(html())).toContain('No problems match these filters.');
  });
});
