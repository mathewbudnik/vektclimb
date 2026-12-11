import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayListItem, SprayListPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';

const noop = () => {};
type Q = { isPending: boolean; isError: boolean; data: SprayListPage | null | undefined; error: unknown; refetch: () => void };
let q: Q;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };
vi.mock('./useSprayLists', () => ({
  useSprayList: () => q,
  useSaved: () => q,
  useListActions: () => ({ patch: noop, remove: noop, setIn: noop, order: noop }),
  refreshLists: noop,
}));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));
vi.mock('../safety/ReportSheet', () => ({ ReportSheet: () => <div data-report-sheet /> }));
vi.mock('../safety/PersonMenu', () => ({ Sheet: ({ title, children }: { title: string; children: React.ReactNode }) => <section role="dialog" aria-label={title}>{children}</section> }));

const { SprayListPageView, SprayListView, SavedView } = await import('./SprayListPage');

const item = (over: Partial<SprayListItem> = {}): SprayListItem => ({ id: 'a1', name: 'Quiet Otter', grade: 3, footRule: { key: 'marked', text: null }, sent: false, benchmark: false, current: true, hidden: false, addedAt: 1, ...over });
const page = (over: Partial<SprayListPage> = {}): SprayListPage => ({
  id: 'l1', kind: 'personal', name: 'Projects', description: null, color: null, public: false, own: true, canEdit: true, owner: { id: 'u1', name: 'Me' },
  wall: { id: 'w1', name: '40° wall', angleDeg: 40 }, items: [item(), item({ id: 'a2', name: 'Red Fox', grade: 5 })], count: 2, sent: 0, updatedAt: 1, ...over,
});
const view = (p: SprayListPage, offline = false) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><SprayListPageView page={p} offline={offline} go={noop} /></QueryClientProvider>);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

describe('SprayListPageView', () => {
  it('shows the name, the kind line and a row per problem linking to it', () => {
    const h = view(page());
    expect(h).toMatch(/<h2[^>]*>Projects<\/h2>/);
    expect(text(h)).toContain('Your list · Private');
    expect(h).toContain('href="/spray/problem/a1"');
    expect(h).toContain('href="/spray/problem/a2"');
    expect(text(h)).toContain('V3 · Marked feet only');
    expect(text(h)).toContain('V5 · Marked feet only');
  });
  it('words the badges on a row', () => {
    const h = view(page({ items: [item({ benchmark: true, current: false, sent: true, hidden: true })], count: 1 }));
    const t = text(h);
    expect(h).toContain('data-benchmark-badge');
    for (const w of ['Benchmark', 'Past version', 'Sent', 'Hidden by the gym']) expect(t).toContain(w);
    const plain = text(view(page()));
    for (const w of ['Past version', 'Sent', 'Hidden by the gym']) expect(plain).not.toContain(w);
  });
  it('an owner has Rename, a Public switch, Change order, Remove on each row and Delete list; a private list has the private note and no Share', () => {
    const h = view(page());
    const t = text(h);
    for (const w of ['Rename', 'Public', 'Change order', 'Delete list', 'Only you can see this list. Make it public to share it.']) expect(t).toContain(w);
    expect(h).toMatch(/role="switch"[^>]*aria-checked="false"/);
    expect(h).toContain('aria-label="Remove Quiet Otter"');
    expect(h).toContain('aria-label="Remove Red Fox"');
    expect(t).not.toContain('Share');
  });
  it('a public list has Share and no private note', () => {
    const h = view(page({ public: true }));
    expect(text(h)).toContain('Share');
    expect(text(h)).not.toContain('Only you can see this list');
    expect(text(h)).toContain('Your list · Public');
    expect(h).toMatch(/role="switch"[^>]*aria-checked="true"/);
  });
  it('someone else’s public list has the owner, Share and Report, and no controls', () => {
    const h = view(page({ own: false, canEdit: false, public: true, owner: { id: 'u9', name: 'Sam' } }));
    const t = text(h);
    expect(t).toContain('List by Sam');
    expect(t).toContain('Share');
    expect(t).toContain('Report this list');
    for (const w of ['Rename', 'Change order', 'Delete list']) expect(t).not.toContain(w);
    expect(h).not.toContain('aria-label="Remove');
    expect(h).not.toContain('role="switch"');
  });
  it('A climber, as an owner name, is not a link', () => {
    const h = view(page({ own: false, canEdit: false, public: true, owner: { id: null, name: 'A climber' } }));
    expect(text(h)).toContain('List by A climber');
    expect(h).not.toMatch(/<a[^>]*>[^<]*A climber/);
  });
  it('a circuit shows its colour, the progress and numbered rows', () => {
    const h = view(page({ kind: 'circuit', color: 'red', name: 'Red route', public: false, own: false, owner: null, canEdit: false, sent: 1, count: 2, items: [item({ sent: true }), item({ id: 'a2', name: 'Red Fox' })] }));
    const t = text(h);
    expect(t).toContain('Red circuit');
    expect(t).toContain('1 of 2 sent');
    expect(t).toContain('1.');
    expect(t).toContain('2.');
    expect(text(view(page()))).not.toContain('1.');
  });
  it('the benchmark list can be put in order and deleted, not renamed or made public', () => {
    const h = view(page({ kind: 'benchmarks', name: 'Benchmarks', own: false, owner: null, canEdit: true }));
    const t = text(h);
    expect(t).toContain("Benchmarks · Picked by the gym's setters");
    expect(t).toContain('Change order');
    expect(t).toContain('Delete list');
    expect(t).not.toContain('Rename');
    expect(h).not.toContain('role="switch"');
  });
  it('a gym list shows its description', () => {
    expect(text(view(page({ kind: 'official', name: 'Warm-ups', description: 'Start here.', own: false, owner: null })))).toContain('Start here.');
  });
  it('links to the wall’s problem list', () => {
    const h = view(page());
    expect(h).toContain('href="/spray/w1"');
    expect(text(h)).toContain('Open in the problem list');
  });
  it('an empty list says so; with nothing to order there is no Change order', () => {
    const h = view(page({ items: [], count: 0 }));
    expect(text(h)).toContain('No problems on this list yet.');
    expect(text(h)).not.toContain('Change order');
  });
  it('the Saved page has its title and empty line, no controls and no Rename', () => {
    const h = view(page({ id: null, kind: 'saved', name: 'Saved', own: true, canEdit: false, owner: null, items: [], count: 0 }));
    const t = text(h);
    expect(h).toMatch(/<h2[^>]*>Saved<\/h2>/);
    expect(t).toContain('Nothing saved on this wall yet.');
    for (const w of ['Rename', 'Delete list', 'Share', 'Your list']) expect(t).not.toContain(w);
  });
  it('offline turns the controls off and says why', () => {
    const h = view(page(), true);
    expect(text(h)).toContain("You're offline. Lists need a connection.");
    const controls = h.match(/<button[^>]*>[^<]*<\/button>/g) ?? [];
    expect(controls.length).toBeGreaterThan(3);
    for (const b of controls) expect(b).toContain('disabled=""');
  });
  it('targets are 44px with a focus ring', () => {
    const h = view(page());
    expect(h).toContain('min-h-11');
    expect(h).toContain('focus-visible:outline-2');
  });
});

const screen = () => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><SprayListView listId="l1" go={noop} back={<i />} /></QueryClientProvider>);
const saved = () => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><SavedView wallId="w1" go={noop} back={<i />} /></QueryClientProvider>);
const ready = (data: SprayListPage | null | undefined): Q => ({ isPending: false, isError: false, data, error: null, refetch: noop });

describe('SprayListView', () => {
  beforeEach(() => {
    me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
    q = ready(page());
    vi.stubGlobal('navigator', { onLine: true });
  });
  it('shows the list', () => {
    expect(screen()).toContain('data-spray-list="l1"');
  });
  it('signed out or no profile: Sign in or Finish profile', () => {
    me = { isPending: false, isError: false, data: undefined };
    expect(text(screen())).toContain('Sign in to see this list.');
    expect(text(screen())).toContain('Sign in');
    me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: false } };
    expect(text(screen())).toContain('Finish profile');
    me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
    q = { ...ready(undefined), isError: true, error: new ApiError(401, 'unauthorized') };
    expect(text(screen())).toContain('Sign in to see this list.');
  });
  it('a list that is not there says so and goes back to the map', () => {
    q = ready(null);
    const h = screen();
    expect(h).toContain('data-list-missing');
    expect(text(h)).toContain("This list isn't available.");
    expect(text(h)).toContain('Back to the map');
  });
  it('loading, error and offline', () => {
    q = { ...ready(undefined), isPending: true };
    expect(screen()).toContain('aria-busy="true"');
    expect(text(screen())).toContain('Loading the list');
    q = { ...ready(undefined), isError: true, error: new ApiError(500, 'failed') };
    expect(text(screen())).toContain("Couldn't load this list.");
    expect(text(screen())).toContain('Try again');
    q = { ...ready(undefined), isError: true, error: new TypeError('Failed to fetch') };
    expect(text(screen())).toContain("You're offline. Lists need a connection.");
  });
});

describe('SavedView', () => {
  beforeEach(() => {
    me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
    vi.stubGlobal('navigator', { onLine: true });
  });
  it('shows Saved, and a wall that is not there goes back to the wall', () => {
    q = ready(page({ id: null, kind: 'saved', name: 'Saved', canEdit: false, owner: null }));
    expect(saved()).toContain('data-spray-list="saved"');
    q = ready(null);
    expect(text(saved())).toContain('Back to the wall');
  });
});
