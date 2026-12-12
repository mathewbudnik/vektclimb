import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Pt, SprayProblem, SprayRole, SpraySocial } from '@vekt/shared';
import { socialOf } from './socialFixtures';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browseKey } from '@vekt/shared';
import { ApiError } from '../session';
import { card as listCard } from './browseFixtures';
import { DEFAULT_BROWSE } from './browseFilter';
import { forgetVisits, startVisit } from './browseSession';

const noop = () => {};
type Q = { isPending: boolean; isError: boolean; data: SprayProblem | null | undefined; error: unknown; refetch: () => void };
let q: Q;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };
let photoUrl: { url: string | null; failed: boolean; retry: () => void };
type Pages = { items: ReturnType<typeof listCard>[]; nextCursor: string | null; total: number | null }[];
let pages: Pages | undefined;
const fetchNext = vi.fn(async () => ({}));
let holdsQ: { data: { photoId: string; width: number; height: number; holds: { id: string; points: [number, number][] }[] } | null | undefined };
vi.mock('./useBrowse', () => ({ useBrowse: () => ({ data: pages ? { pages } : undefined, hasNextPage: !!pages?.[pages.length - 1]?.nextCursor, fetchNextPage: fetchNext }) }));
vi.mock('./useHolds', () => ({ useHolds: () => holdsQ }));
vi.mock('./useProblems', () => ({ useProblem: () => q, useProblemActions: () => ({ remove: noop, hide: noop }) }));
vi.mock('./usePhotoUrl', () => ({ usePhotoUrl: () => photoUrl }));
vi.mock('./ProblemListActions', () => ({ ProblemListActions: (p: { problemId: string; wallId: string; like: React.ReactNode }) => <div data-list-actions={p.problemId} data-wall={p.wallId}>{p.like}</div> }));
vi.mock('./useSprayLists', () => ({ useProblemLists: () => ({ data: undefined }), useListActions: () => ({ benchmark: noop }) }));
let social: SpraySocial | undefined;
const idle = { isPending: false, isError: false, data: { pages: [{ items: [], total: 0, nextCursor: null }], pageParams: [''] }, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: noop, refetch: noop };
vi.mock('./useSocial', () => ({
  useSocial: () => ({ data: social }),
  usePendingLogs: () => ({ rows: [], reload: noop }),
  useActivity: () => idle,
  useSprayComments: () => idle,
  useLogActions: () => ({ log: noop, edit: noop, undo: noop, removeQueued: noop }),
  useLike: () => ({ set: noop, busy: false }),
  useVote: () => ({ vote: noop, busy: false }),
  useCommentActions: () => ({ post: noop, edit: noop, remove: noop, refresh: noop }),
}));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));

const { ProblemViewView, ResetBanner, problemBackFallback } = await import('./ProblemView');
const { ProblemMenuBody } = await import('./ProblemMenu');
const menu = (over: Partial<SprayProblem> = {}, lists?: { benchmark: boolean; canBenchmark: boolean }, blocked: { busy?: boolean; offline?: boolean } = {}) =>
  renderToStaticMarkup(<ProblemMenuBody p={problem(over)} dim lists={lists} busy={blocked.busy ?? false} offline={blocked.offline ?? false} go={noop} onDim={noop} onBenchmark={noop} onHide={noop} onDelete={noop} onReport={noop} />);

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sq = (n: number): Pt[] => [[0.05 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.25], [0.05 + n * 0.08, 0.25]];
const hold = (n: number, role: SprayRole, removed = false) => ({ id: id(n), role, points: sq(n), removed });
const problem = (over: Partial<SprayProblem> = {}): SprayProblem => ({
  id: 'p1', version: 1, name: 'Quiet Otter', grade: 3, footRule: { key: 'marked', text: null }, description: 'Stay left of the seam.', tags: ['holds-crimp'], status: 'published',
  createdAt: 1, updatedAt: 1, publishedAt: 1,
  wall: { id: 'w1', name: '30° wall', angleDeg: 30 }, gym: { slug: 'sst', name: 'Momentum Silver Street' }, photo: { id: 'ph1', width: 2048, height: 1536, version: 1, current: true, replacedAt: null },
  setter: { userId: 'u9', name: 'Sam' }, own: false, canEdit: false, canEditHolds: false, canHide: false, canDelete: false, hidden: false,
  benchmark: false,
  holds: [hold(1, 'start'), hold(2, 'start'), hold(3, 'hand'), hold(4, 'hand'), hold(5, 'foot'), hold(6, 'finish')],
  ...over,
});
const ready = (data: SprayProblem | null | undefined): Q => ({ isPending: false, isError: false, data, error: null, refetch: noop });
let list: string | undefined;
const LIST = browseKey('ph1', DEFAULT_BROWSE);
const html = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ProblemViewView problemId="p1" list={list} go={noop} back={<i />} />
    </QueryClientProvider>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

beforeEach(() => {
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  social = socialOf({}, { crowd: { grade: 5, votes: 7, spread: null } });
  q = ready(problem());
  photoUrl = { url: 'blob:abc', failed: false, retry: noop };
  list = undefined;
  pages = undefined;
  forgetVisits();
  holdsQ = { data: { photoId: 'ph1', width: 2048, height: 1536, holds: [1, 2, 3, 4, 5, 6].map((n) => ({ id: `h${n}`, points: sq(n) as [number, number][] })) } };
  vi.stubGlobal('navigator', { onLine: true });
});

describe('ProblemViewView states', () => {
  it('signed out, offline, loading, error, missing', () => {
    me = { isPending: false, isError: false, data: undefined };
    expect(text(html())).toContain('Sign in to see this problem.');
    me = { isPending: false, isError: false, data: { id: 'u', profileComplete: true } };
    q = { ...ready(undefined), isError: true, error: new ApiError(401, 'unauthorized') };
    expect(text(html())).toContain('Sign in to see this problem.');
    q = { ...ready(undefined), isError: true, error: new TypeError('Failed to fetch') };
    expect(text(html())).toContain("You're offline.");
    q = { ...ready(undefined), isPending: true };
    expect(html()).toContain('aria-busy');
    q = { ...ready(undefined), isError: true, error: new ApiError(500, 'failed') };
    expect(text(html())).toContain("Couldn't load this problem.");
    q = ready(null);
    const h = html();
    expect(h).toContain('data-problem-missing');
    expect(text(h)).toContain("This problem isn't available.");
  });
});

describe('ProblemViewView loaded', () => {
  it('shows the name as the title, More, the grade, and who set it with the date, foot rule and wall', () => {
    const h = html();
    const t = text(h);
    expect(t).toContain('Quiet Otter');
    expect(h).toMatch(/<button[^>]*aria-label="More"/);
    expect(t).toMatch(/Set by Sam \d+ (Dec|Jan) (1969|1970) · Marked feet only · 30° wall/);
    expect(t).not.toContain('30° wall 30°');
  });
  it('a wall name without its angle gets it', () => {
    q = ready(problem({ wall: { id: 'w1', name: 'Steep', angleDeg: 40 } }));
    expect(text(html())).toContain('Steep 40°');
  });
  it('draws every mark over the photo and says them for screen readers; the legend is under More', () => {
    const h = html();
    for (const r of ['start', 'hand', 'foot', 'finish']) expect(h).toContain(`data-role="${r}"`);
    expect(h.match(/data-hold="/g)).toHaveLength(6);
    expect(h).not.toContain('data-legend');
    expect(h).toMatch(/<p data-role-list="true" class="sr-only">Start: 2 holds · Hands: 2 holds · Feet: 1 hold · Finish: 1 hold/);
    expect(menu()).toContain('data-legend');
    const viewer = h.match(/<div[^>]*role="application"[^>]*>/)?.[0] ?? '';
    expect(viewer).toContain('data-photo-viewer="view"');
    expect(viewer).toContain('touch-pan-y');
  });
  it('dims the wall by default, with the switch under More', () => {
    expect(html()).toContain('data-dim');
    expect(menu()).toMatch(/<button[^>]*role="switch"[^>]*aria-checked="true"[^>]*>[^<]*Dim the wall/);
  });
  it('lists removed holds, tags, the description and who set it', () => {
    q = ready(problem({ holds: [hold(1, 'start'), hold(2, 'hand', true), hold(3, 'finish')] }));
    const t = text(html());
    expect(t).toContain('1 hold on this problem was taken off the wall.');
    expect(t).toContain('Crimp');
    expect(t).toContain('Stay left of the seam.');
    expect(t).toContain('Set by Sam');
  });
  it('an anonymous setter reads A climber', () => {
    q = ready(problem({ setter: null }));
    expect(text(html())).toContain('Set by A climber');
  });
  it('a custom foot rule and V? read as written', () => {
    q = ready(problem({ grade: null, footRule: { key: 'custom', text: 'No heel hooks' } }));
    const t = text(html());
    expect(t).toContain('V?');
    expect(t).toContain('No heel hooks · 30° wall');
  });
  it('More: others get Report, and no edit, delete or hide', () => {
    const t = text(menu());
    expect(t).toContain('Report');
    for (const w of ['Edit', 'Delete', 'Hide', 'Benchmark']) expect(t).not.toMatch(new RegExp(`\\b${w}\\b`));
  });
  it('More: the setter gets Edit and Delete and no Report; a draft says Draft on the page', () => {
    const own = { own: true, canEdit: true, canDelete: true, status: 'draft' as const, publishedAt: null };
    const h = menu(own);
    expect(h).toContain('href="/spray/problem/p1/edit"');
    expect(text(h)).toContain('Delete');
    expect(text(h)).not.toContain('Report');
    expect(text(h)).not.toContain('Hide');
    q = ready(problem(own));
    expect(text(html())).toContain('Draft');
  });
  it('a setter whose problem staff hid can delete but not edit it', () => {
    const own = { own: true, canEdit: true, canDelete: true, hidden: true };
    const h = menu(own);
    expect(h).not.toContain('/edit"');
    expect(text(h)).toContain('Delete');
    q = ready(problem(own));
    expect(text(html())).toContain('The gym hid this problem.');
  });
  it('staff get Hide, Show again when hidden, and Benchmark when they may', () => {
    expect(text(menu({ canHide: true }))).toContain('Hide');
    expect(text(menu({ canHide: true, hidden: true }))).toContain('Show again');
    q = ready(problem({ canHide: true, hidden: true }));
    expect(text(html())).toContain('The gym hid this problem.');
    expect(menu({}, { benchmark: false, canBenchmark: true })).toMatch(/<button[^>]*aria-pressed="false"[^>]*>(<[^>]*>)*Benchmark/);
    expect(menu({}, { benchmark: true, canBenchmark: true })).toMatch(/aria-pressed="true"/);
    expect(text(menu({}, { benchmark: false, canBenchmark: false }))).not.toContain('Benchmark');
  });
  it('More: Delete appears only with canDelete; otherwise the line says why', () => {
    const t = text(menu({ own: true, canEdit: true, canDelete: false }));
    expect(t).not.toMatch(/\bDelete\b/);
    expect(t).toContain("Others have sent this problem, so it can't be deleted. You can still change the name, grade and description.");
    const t2 = text(menu({ own: true, canEdit: true, canDelete: true }));
    expect(t2).toMatch(/\bDelete\b/);
    expect(t2).not.toContain("so it can't be deleted");
    expect(text(menu())).not.toContain("so it can't be deleted");
  });
  it('every button has 44 px and an inset focus ring', () => {
    q = ready(problem({ own: true, canEdit: true, canHide: true }));
    const buttons = (html() + menu({ own: true, canEdit: true, canHide: true, canDelete: true }, { benchmark: false, canBenchmark: true })).match(/<(?:button|a)\b[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThan(6);
    // The underline tabs are the shared ones (48 px, their own inset ring).
    for (const b of buttons.filter((x) => !x.includes('role="tab"'))) {
      expect(b, b).toMatch(/min-h-(11|12|\[52px\])|size-11/);
      expect(b, b).toMatch(/focus-visible:outline-offset-\[-2px\]/);
    }
  });
  it('the photo loading and failed states keep the page', () => {
    photoUrl = { url: null, failed: false, retry: noop };
    expect(text(html())).toContain('Loading the photo');
    photoUrl = { url: null, failed: true, retry: noop };
    const t = text(html());
    expect(t).toContain("Couldn't load the photo.");
    expect(t).toContain('Start: 2 holds');
  });
  it('has no game words, no due wording and no ink or grade for the setter', () => {
    q = ready(problem({ own: true, canEdit: true, canHide: true }));
    expect(text(html())).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|league|due|overdue)\b/i);
  });
});

const mini = (id: string, over: Partial<ReturnType<typeof listCard>> = {}) => listCard({ id, name: `Problem ${id}`, holds: 'sh1,hh2,fh3,th4', ...over });
const nav = (h: string, name: string) => (h.match(/<button[^>]*>/g) ?? []).find((b) => b.includes(`aria-label="${name}"`));

describe('ProblemViewView previous and next', () => {
  it('has neither without a list, with a list that is not a list, or when the problem is not in it', () => {
    pages = [{ items: [mini('a'), mini('p1')], nextCursor: null, total: 2 }];
    for (const l of [undefined, 'garbage', 'photo=ph1&sort=fresh']) {
      list = l;
      const t = text(html());
      expect(html()).not.toContain('Previous problem');
      expect(html()).not.toContain('Next problem');
    }
    list = LIST;
    pages = [{ items: [mini('a'), mini('b')], nextCursor: null, total: 2 }];
    expect(html()).not.toContain('Next problem');
    pages = undefined;
    expect(html()).not.toContain('Next problem');
  });
  it('has Previous problem and Next problem from the list, over the photo, both enabled in the middle', () => {
    list = LIST;
    pages = [{ items: [mini('a'), mini('p1'), mini('c')], nextCursor: null, total: 3 }];
    const h = html();
    expect(nav(h, 'Previous problem')).toBeDefined();
    expect(nav(h, 'Next problem')).toBeDefined();
    expect(nav(h, 'Previous problem')).not.toContain('disabled=""');
    expect(nav(h, 'Next problem')).not.toContain('disabled=""');
    expect(h.indexOf('Next problem')).toBeLessThan(h.indexOf('data-tick'));
    for (const b of [nav(h, 'Previous problem')!, nav(h, 'Next problem')!]) {
      expect(b).toContain('size-11');
      expect(b).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
  it('disables Previous at the first item and Next at the last, but not Next when more pages remain', () => {
    list = LIST;
    pages = [{ items: [mini('p1'), mini('b')], nextCursor: null, total: 2 }];
    expect(nav(html(), 'Previous problem')).toContain('disabled=""');
    pages = [{ items: [mini('a'), mini('p1')], nextCursor: null, total: 2 }];
    expect(nav(html(), 'Next problem')).toContain('disabled=""');
    pages = [{ items: [mini('a'), mini('p1')], nextCursor: 'more', total: 30 }];
    expect(nav(html(), 'Next problem')).not.toContain('disabled=""');
  });
  it('is a labelled group', () => {
    list = LIST;
    pages = [{ items: [mini('a'), mini('p1')], nextCursor: null, total: 2 }];
    expect(html()).toMatch(/<div[^>]*role="group"[^>]*aria-label="Problems in this list"/);
  });
});

describe('ProblemViewView more by the setter', () => {
  it('the setter row links to their list on the wall, only when the setter has an id', () => {
    const a = html().match(/<a[^>]*data-more-by[^>]*>/)?.[0] ?? '';
    expect(a).toContain('href="/spray/w1"');
    expect(a).toContain('aria-label="Set by Sam. More by Sam"');
    q = ready(problem({ setter: { userId: null, name: 'A climber' } }));
    expect(html()).not.toContain('More by');
    q = ready(problem({ setter: null }));
    expect(html()).not.toContain('More by');
  });
  it('puts the setter on that wall\'s list for this visit', async () => {
    const { showSetter } = await import('./browseSession');
    const { SETTER_TAGS } = await import('@vekt/shared');
    showSetter('w1', { id: 'u9', name: 'Sam' }, { presets: null, tags: SETTER_TAGS });
    expect(startVisit('w1', { presets: null, tags: SETTER_TAGS }).state.setter).toBe('u9');
  });
});

describe('ProblemViewView placeholder and offline', () => {
  it('while the problem loads, draws from the card in the list and the wall holds', () => {
    list = LIST;
    pages = [{ items: [mini('a'), mini('p1', { name: 'Open Heron', grade: 2, footRule: { key: 'custom', text: 'Red feet' } })], nextCursor: null, total: 2 }];
    q = { ...ready(undefined), isPending: true };
    const h = html();
    const t = text(h);
    expect(h).toContain('data-problem-placeholder');
    expect(t).toContain('Open Heron');
    expect(t).toContain('V2');
    expect(t).toContain('Red feet');
    expect(t).toContain('Set by Sam');
    expect(h.match(/data-hold="/g)).toHaveLength(4);
    expect(h).toContain('Previous problem');
    expect(h).not.toContain('aria-label="More"');
    expect(t).not.toContain('Delete');
    expect(t).not.toContain('Report');
  });
  it('with no card, still the plain loading line', () => {
    list = LIST;
    pages = [{ items: [mini('a')], nextCursor: null, total: 1 }];
    q = { ...ready(undefined), isPending: true };
    expect(text(html())).toContain('Loading the problem');
    expect(html()).not.toContain('data-problem-placeholder');
  });
  it('offline with the problem already loaded shows it, with the offline line', () => {
    vi.stubGlobal('navigator', { onLine: false });
    const h = html();
    expect(text(h)).toContain("You're offline. Showing what was loaded earlier.");
    expect(text(h)).toContain('Quiet Otter');
    expect(h).toContain('data-problem-page');
  });
  it('offline and not loaded, but in the list, shows the card with the offline line', () => {
    vi.stubGlobal('navigator', { onLine: false });
    list = LIST;
    pages = [{ items: [mini('p1', { name: 'Open Heron' })], nextCursor: null, total: 1 }];
    q = { ...ready(undefined), isPending: true };
    const h = html();
    expect(h).toContain('data-problem-placeholder');
    expect(text(h)).toContain("You're offline. Showing what was loaded earlier.");
    expect(text(h)).toContain('Open Heron');
  });
  it('offline, not loaded and not in the list, says problems need a connection', () => {
    vi.stubGlobal('navigator', { onLine: false });
    q = { ...ready(undefined), isPending: true };
    expect(text(html())).toContain("You're offline. Problems need a connection.");
  });
});


describe('ProblemViewView social side (S5)', () => {
  it('a published problem has the grade, sends and tick, Like, and Activity / Comments tabs', () => {
    const h = html();
    const t = text(h);
    expect(h).toContain('data-tick="true"');
    expect(h).toContain('data-like="true"');
    expect(t).toContain('12 sends · 4 likes');
    expect(h).toContain('role="tablist" aria-label="Show"');
    expect(t).toContain('Activity');
    expect(t).toContain('Comments (2)');
    expect(t).toContain('No sends yet. Be the first.');
    expect(t).not.toContain('Climbers say'); // in the grade sheet
    expect(h.indexOf('data-tick')).toBeLessThan(h.indexOf('data-list-actions'));
    expect(h.indexOf('data-list-actions')).toBeLessThan(h.indexOf('data-set-by'));
    expect(h.indexOf('data-set-by')).toBeLessThan(h.indexOf('role="tablist"'));
  });
  it('a draft has no tick, no like and no comments', () => {
    q = ready(problem({ own: true, canEdit: true, canDelete: true, status: 'draft', publishedAt: null }));
    const h = html();
    expect(h).not.toContain('data-tick');
    expect(text(h)).not.toContain('Comments');
    expect(h).not.toContain('data-like');
  });
  it('a hidden problem has only the hidden line: no tick, no like, no comment box', () => {
    q = ready(problem({ own: true, canEdit: true, canDelete: true, hidden: true }));
    const h = html();
    expect(text(h)).toContain('The gym hid this problem. Nobody can log or comment on it.');
    expect(h).not.toContain('data-tick');
    expect(h).not.toContain('<textarea');
    expect(h).not.toContain('data-like');
    expect(text(h)).not.toContain('Comments');
  });
  it('the vote step never shows on load', () => {
    expect(html()).not.toContain('How hard did it feel?');
  });
});

describe('a problem on a photo from before the reset (S6)', () => {
  const DEC1 = Date.UTC(2026, 11, 1, 18);
  const old = (over: Partial<SprayProblem> = {}) => problem({ photo: { id: 'ph0', width: 2048, height: 1536, version: 1, current: false, replacedAt: DEC1 }, ...over });
  it('says so, with the date, and links to the wall now', () => {
    q = ready(old());
    const h = html();
    expect(text(h)).toContain("This problem is on the wall's photo from before the reset on 1 Dec 2026. Its holds may have changed since.");
    expect(h).toMatch(/<a[^>]*href="\/spray\/w1"[^>]*>See the wall now/);
  });
  it('says nothing on the current photo', () => {
    q = ready(problem());
    expect(text(html())).not.toContain('before the reset');
    expect(text(html())).not.toContain('See the wall now');
  });
  it('an own old draft gets the draft line', () => {
    q = ready(old({ status: 'draft', own: true, canEdit: true, canDelete: true, publishedAt: null }));
    expect(text(html())).toContain("This draft is on the photo from before the reset, so it can't be published. You can still edit its text or delete it.");
  });
  it('logging looks the same as on a current problem', () => {
    q = ready(old());
    expect(html()).toContain('data-tick');
  });
  it('ResetBanner renders nothing for a current problem', () => {
    expect(renderToStaticMarkup(<ResetBanner p={problem()} go={noop} />)).toBe('');
    expect(text(renderToStaticMarkup(<ResetBanner p={old()} go={noop} />))).toContain('See the wall now');
  });
  it('problemBackFallback is the past photo for an old photo and the wall otherwise', () => {
    expect(problemBackFallback(old())).toBe('/spray/w1/past/ph0');
    expect(problemBackFallback(problem())).toBe('/spray/w1');
  });
});

describe('ProblemViewView lists and benchmarks (S7)', () => {
  it('a benchmark shows the badge by who set it; others show none', () => {
    q = ready(problem({ benchmark: true }));
    const h = html();
    expect(h).toContain('data-benchmark-badge');
    expect(h.indexOf('data-set-by')).toBeLessThan(h.indexOf('data-benchmark-badge'));
    q = ready(problem());
    expect(html()).not.toContain('data-benchmark-badge');
  });
  it('a published problem has the list row for its wall', () => {
    const h = html();
    expect(h).toContain('data-list-actions="p1"');
    expect(h).toContain('data-wall="w1"');
  });
  it('a draft has none', () => {
    q = ready(problem({ status: 'draft', publishedAt: null }));
    expect(html()).not.toContain('data-list-actions');
  });
});

describe('Hide and Benchmark say why they cannot be used', () => {
  const staff = (blocked: { busy?: boolean; offline?: boolean }, benchmark = false) => menu({ canHide: true }, { benchmark, canBenchmark: true }, blocked);
  const row = (h: string, key: string) => h.match(new RegExp(`<button[^>]*data-menu-row="${key}".*?</button>`))![0];
  it('offline', () => {
    const h = staff({ offline: true });
    for (const k of ['hide', 'benchmark']) {
      expect(row(h, k)).toContain('aria-disabled="true"');
      expect(text(row(h, k))).toContain("You're offline. This needs a connection.");
    }
    expect(row(h, 'report')).not.toContain('aria-disabled=');
  });
  it('while another change is saving, keeping the benchmark On note', () => {
    const h = staff({ busy: true }, true);
    expect(text(row(h, 'hide'))).toContain('Still saving your last change.');
    expect(text(row(h, 'benchmark'))).toContain('On. Still saving your last change.');
  });
  it('neither when nothing is in the way', () => {
    const h = staff({});
    expect(h).not.toContain('aria-disabled=');
    expect(text(h)).not.toContain('offline');
  });
});

describe('hold numbers on the problem page', () => {
  it('draws the numbers of a numbered problem', () => {
    q = ready(problem({ holds: [{ ...hold(1, 'start'), n: 1 }, { ...hold(6, 'finish'), n: 2 }] }));
    expect(html().match(/data-number="/g)).toHaveLength(2);
  });
});
