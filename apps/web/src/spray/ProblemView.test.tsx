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
vi.mock('./ProblemListActions', () => ({ ProblemListActions: (p: { problemId: string; wallId: string }) => <div data-list-actions={p.problemId} data-wall={p.wallId} /> }));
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
  it('shows the name as the title and the top line', () => {
    const t = text(html());
    expect(t).toContain('Quiet Otter');
    expect(t).toContain('V3 · Marked feet only · 30° wall 30°');
  });
  it('draws every mark, the legend and the text list', () => {
    const h = html();
    for (const r of ['start', 'hand', 'foot', 'finish']) expect(h).toContain(`data-role="${r}"`);
    expect(h.match(/data-hold="/g)).toHaveLength(6);
    expect(h).toContain('data-legend');
    const t = text(h);
    expect(t).toContain('Start: 2 holds · Hands: 2 holds · Feet: 1 hold · Finish: 1 hold');
    const viewer = h.match(/<div[^>]*role="application"[^>]*>/)?.[0] ?? '';
    expect(viewer).toContain('data-photo-viewer="view"');
    expect(viewer).toContain('touch-pan-y');
  });
  it('has the Dim the wall switch, on by default', () => {
    const h = html();
    expect(h).toMatch(/<button[^>]*role="switch"[^>]*aria-checked="true"[^>]*>[^<]*Dim the wall/);
    expect(h).toContain('data-dim');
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
    expect(text(html())).toContain('V? · No heel hooks · 30° wall 30°');
  });
  it('others get Report, and nothing else', () => {
    const h = html();
    const t = text(h);
    expect(t).toContain('Report');
    for (const w of ['Edit', 'Delete', 'Hide']) expect(t).not.toMatch(new RegExp(`\\b${w}\\b`));
  });
  it('the setter gets Edit and Delete and no Report; a draft says Draft', () => {
    q = ready(problem({ own: true, canEdit: true, canDelete: true, status: 'draft', publishedAt: null }));
    const h = html();
    const t = text(h);
    expect(h).toContain('href="/spray/problem/p1/edit"');
    expect(t).toContain('Edit');
    expect(t).toContain('Delete');
    expect(t).toContain('Draft');
    expect(t).not.toContain('Report');
    expect(t).not.toContain('Hide');
  });
  it('a setter whose problem staff hid can delete but not edit it', () => {
    q = ready(problem({ own: true, canEdit: true, canDelete: true, hidden: true }));
    const h = html();
    expect(h).not.toContain('/edit"');
    expect(text(h)).toContain('Delete');
    expect(text(h)).toContain('The gym hid this problem.');
  });
  it('staff get Hide, and Show again with the gym line when hidden', () => {
    q = ready(problem({ canHide: true }));
    expect(text(html())).toContain('Hide');
    q = ready(problem({ canHide: true, hidden: true }));
    const t = text(html());
    expect(t).toContain('Show again');
    expect(t).toContain('The gym hid this problem.');
    q = ready(problem({ own: true, canEdit: true, hidden: true }));
    expect(text(html())).toContain('The gym hid this problem.');
  });
  it('every button has 44 px and an inset focus ring', () => {
    q = ready(problem({ own: true, canEdit: true, canHide: true }));
    const buttons = html().match(/<(?:button|a)[^>]*>/g) ?? [];
    // The When chips and the Show segments are shared parts (44 px in the stylesheet and as `h-11`).
    expect(buttons.length).toBeGreaterThan(6);
    for (const b of buttons.filter((x) => /^<(?:button|a) /.test(x) && !x.includes('href="/"') && !x.includes('data-log-when') && !x.includes('items-stretch'))) {
      expect(b, b).toContain('min-h-11');
      expect(b, b).toContain('focus-visible:outline-offset-[-2px]');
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
const buttons = (h: string) => h.match(/<button[^>]*>[^<]*<\/button>/g) ?? [];
const nav = (h: string, name: string) => buttons(h).find((b) => b.includes(`>${name}<`));

describe('ProblemViewView previous and next', () => {
  it('has neither without a list, with a list that is not a list, or when the problem is not in it', () => {
    pages = [{ items: [mini('a'), mini('p1')], nextCursor: null, total: 2 }];
    for (const l of [undefined, 'garbage', 'photo=ph1&sort=fresh']) {
      list = l;
      const t = text(html());
      expect(t).not.toContain('Previous problem');
      expect(t).not.toContain('Next problem');
    }
    list = LIST;
    pages = [{ items: [mini('a'), mini('b')], nextCursor: null, total: 2 }];
    expect(text(html())).not.toContain('Next problem');
    pages = undefined;
    expect(text(html())).not.toContain('Next problem');
  });
  it('has Previous problem and Next problem from the list, under the title line, both enabled in the middle', () => {
    list = LIST;
    pages = [{ items: [mini('a'), mini('p1'), mini('c')], nextCursor: null, total: 3 }];
    const h = html();
    expect(nav(h, 'Previous problem')).toBeDefined();
    expect(nav(h, 'Next problem')).toBeDefined();
    expect(nav(h, 'Previous problem')).not.toContain('disabled=""');
    expect(nav(h, 'Next problem')).not.toContain('disabled=""');
    expect(h.indexOf('V3 · Marked feet only')).toBeLessThan(h.indexOf('Previous problem'));
    expect(h.indexOf('Next problem')).toBeLessThan(h.indexOf('data-role-list'));
    for (const b of [nav(h, 'Previous problem')!, nav(h, 'Next problem')!]) {
      expect(b).toContain('min-h-11');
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
  it('links to the setter list on the wall, only when the setter has an id', () => {
    const h = html();
    const a = h.match(/<a[^>]*data-more-by[^>]*>[^<]*<\/a>/)?.[0] ?? '';
    expect(a).toContain('href="/spray/w1"');
    expect(a).toContain('More by Sam');
    expect(a).toContain('min-h-11');
    q = ready(problem({ setter: { userId: null, name: 'A climber' } }));
    expect(text(html())).not.toContain('More by');
    q = ready(problem({ setter: null }));
    expect(text(html())).not.toContain('More by');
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
    expect(t).toContain('V2 · Red feet');
    expect(t).toContain('Set by Sam');
    expect(h.match(/data-hold="/g)).toHaveLength(4);
    expect(t).toContain('Previous problem');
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
  it('a published problem has the log group, the counts, the crowd grade and Activity / Comments', () => {
    const h = html();
    const t = text(h);
    expect(h).toContain('aria-label="Log this problem"');
    expect(t).toContain('12 sends · 4 likes');
    expect(t).toContain('Climbers say V5 · 7 votes');
    expect(t).toContain('Set as V3');
    expect(h).toContain('role="radiogroup" aria-label="Show"');
    expect(t).toContain('Activity');
    expect(t).toContain('Comments (2)');
    expect(t).toContain('No sends yet. Be the first.');
  });
  it('a draft has no log group, no like and no comments', () => {
    q = ready(problem({ own: true, canEdit: true, canDelete: true, status: 'draft', publishedAt: null }));
    const h = html();
    expect(h).not.toContain('Log this problem');
    expect(text(h)).not.toContain('Comments');
    expect(text(h)).not.toContain('Like');
  });
  it('a hidden problem has only the hidden line: no log group, no like, no comment box', () => {
    q = ready(problem({ own: true, canEdit: true, canDelete: true, hidden: true }));
    const h = html();
    expect(text(h)).toContain('The gym hid this problem. Nobody can log or comment on it.');
    expect(h).not.toContain('Log this problem');
    expect(h).not.toContain('<textarea');
    expect(text(h)).not.toContain('Like');
    expect(text(h)).not.toContain('Comments');
  });
  it('Delete appears only with canDelete; otherwise the line says why', () => {
    q = ready(problem({ own: true, canEdit: true, canDelete: false }));
    const t = text(html());
    expect(t).not.toMatch(/\bDelete\b/);
    expect(t).toContain("Others have sent this problem, so it can't be deleted. You can still change the name, grade and description.");
    q = ready(problem({ own: true, canEdit: true, canDelete: true }));
    const t2 = text(html());
    expect(t2).toMatch(/\bDelete\b/);
    expect(t2).not.toContain("so it can't be deleted");
  });
  it('someone else does not see the own-problem line', () => {
    expect(text(html())).not.toContain("so it can't be deleted");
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
    expect(html()).toContain('Log this problem');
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
  it('a benchmark shows the badge after the grade line; others show none', () => {
    q = ready(problem({ benchmark: true }));
    const h = html();
    expect(h).toContain('data-benchmark-badge');
    expect(h.indexOf('V3')).toBeLessThan(h.indexOf('data-benchmark-badge'));
    expect(h.indexOf('data-benchmark-badge')).toBeLessThan(h.indexOf('data-role-list'));
    q = ready(problem());
    expect(html()).not.toContain('data-benchmark-badge');
  });
  it('a published problem has the list buttons right after the social panels', () => {
    const h = html();
    expect(h).toContain('data-list-actions="p1"');
    expect(h).toContain('data-wall="w1"');
    expect(h.indexOf('Activity')).toBeLessThan(h.indexOf('data-list-actions'));
  });
  it('a draft has none', () => {
    q = ready(problem({ status: 'draft', publishedAt: null }));
    expect(html()).not.toContain('data-list-actions');
  });
});
