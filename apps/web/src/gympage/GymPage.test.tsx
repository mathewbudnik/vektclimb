import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { GymClimbRow, GymNewsItem, GymPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';

const noop = () => {};
type Q = { isPending: boolean; isError: boolean; data: GymPage | null | undefined; error: unknown; refetch: () => void };
let q: Q;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };
const fetched = vi.fn();
let follow: { follow: () => void; busy: boolean; error: string };

vi.mock('./useGymPage', () => ({
  useGymPage: (slug: string, enabled: boolean) => {
    fetched(slug, enabled);
    return q;
  },
  usePostActions: () => ({ post: noop, remove: noop }),
  useFollowGym: () => follow,
}));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: noop, history: { back: noop } }), useParams: () => ({ slug: 'sst' }) }));

const { GymPageView } = await import('./GymPage');

type PostItem = Extract<GymNewsItem, { kind: 'post' }>;
type SetItem = Extract<GymNewsItem, { kind: 'set' }>;
const row = (over: Partial<GymClimbRow> = {}): GymClimbRow => ({
  climbId: 'c1', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', kind: 'boulder',
  holdColor: '#ff0000', holdColor2: null, setDate: Date.UTC(2026, 11, 8, 12), ...over,
});
const post = (over: Partial<PostItem> = {}): GymNewsItem => ({
  kind: 'post', id: 'p1', at: Date.UTC(2026, 11, 9, 12), body: 'Closed Monday', author: 'Sam', fromGym: false, canDelete: false, ...over,
});
const set = (over: Partial<SetItem> = {}): GymNewsItem => ({
  kind: 'set', id: 's1', at: Date.UTC(2026, 11, 7, 12), wallId: 'w9', wallName: 'Arch', climbs: 12, ...over,
});
const page = (over: Partial<GymPage> = {}): GymPage => ({
  gym: { slug: 'sst', name: 'Momentum Silver Street' }, canPost: false, news: [post(), set()],
  newThisWeek: [row()], newThisWeekTotal: 1, classics: [row({ climbId: 'c2', grade: 'V5' })], following: false, home: false, hours: null, ...over,
});
const ready = (data: GymPage | null | undefined) => ({ isPending: false, isError: false, data, error: null, refetch: noop });

const html = (slug = 'sst') =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <GymPageView slug={slug} go={noop} back={<i />} />
    </QueryClientProvider>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

beforeEach(() => {
  fetched.mockClear();
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  q = ready(page());
  follow = { follow: noop, busy: false, error: '' };
});

describe('GymPageView states', () => {
  it('loading', () => {
    q = { ...ready(undefined), isPending: true };
    const h = html();
    expect(h).toContain('Loading the gym page');
    expect(h).toContain('aria-busy');
  });
  it('error', () => {
    q = { ...ready(undefined), isError: true, error: new ApiError(500, 'failed') };
    const h = html();
    expect(text(h)).toContain("Couldn't load the gym page.");
    expect(h).toContain('Try again');
  });
  // API down: /api/me fails, so the page query never runs and the page sat on its loading line for good (vis-2).
  it('error when who is signed in could not be read', () => {
    me = { isPending: false, isError: true, data: undefined };
    q = { ...ready(undefined), isPending: true };
    const h = html();
    expect(h).not.toContain('Loading the gym page');
    expect(text(h)).toContain("Couldn't load the gym page.");
    expect(h).toContain('Try again');
  });
  it('missing (fetched null)', () => {
    q = ready(null);
    const h = html();
    expect(h).toContain('data-gym-missing');
    expect(text(h)).toContain("This gym isn't available.");
    expect(text(h)).toContain('Back to the map');
    expect(h).toContain('href="/"');
  });
  it('an unknown slug is missing and never fetches', () => {
    const h = html('nowhere');
    expect(h).toContain('data-gym-missing');
    expect(text(h)).toContain("This gym isn't available.");
    expect(fetched).not.toHaveBeenCalledWith('nowhere', true);
  });
  it('signed out', () => {
    me = { isPending: false, isError: false, data: undefined };
    const h = html();
    expect(text(h)).toContain("Sign in to see this gym's page.");
    expect(h).toContain('href="/onboarding"');
    expect(text(h)).toContain('Sign in');
  });
  it('profile not finished', () => {
    me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: false } };
    expect(text(html())).toContain('Finish profile');
  });
  it('a 401 reads as signed out', () => {
    q = { ...ready(undefined), isError: true, error: new ApiError(401, 'unauthorized') };
    expect(text(html())).toContain("Sign in to see this gym's page.");
  });
});

describe('GymPageView content', () => {
  it('shows the three sections in order with their headings', () => {
    const t = text(html());
    expect(t.indexOf('News')).toBeLessThan(t.indexOf('New this week'));
    expect(t.indexOf('New this week')).toBeLessThan(t.indexOf('Classics'));
    expect(t).toContain('Climbs that at least 3 climbers who sent them rated 4 stars or more.');
  });
  it('staff see the post box and Delete, and no Report', () => {
    q = ready(page({ canPost: true, news: [post({ canDelete: true })] }));
    const h = html();
    expect(h).toContain('Post to Momentum Silver Street');
    expect(h).toContain('aria-label="Delete this post"');
    expect(text(h)).not.toContain('Report');
  });
  it('a non-staff viewer sees Report and no post box or Delete', () => {
    const h = html();
    expect(h).not.toContain('Post to ');
    expect(h).not.toContain('Delete this post');
    expect(h).toContain('data-news-post="p1"');
    expect(text(h)).toContain('Report');
  });
  it('a staff post reads author, Staff, date', () => {
    expect(text(html())).toContain('Sam · Staff · 9 Dec');
  });
  it('a gym post has no Staff', () => {
    q = ready(page({ news: [post({ author: 'Momentum Silver Street', fromGym: true })] }));
    const t = text(html());
    expect(t).toContain('Momentum Silver Street · 9 Dec');
    expect(t).not.toContain('· Staff');
  });
  it('renders a post body as text', () => {
    q = ready(page({ news: [post({ body: '<b>x</b>' })] }));
    const h = html();
    expect(h).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(h).not.toContain('<b>x</b>');
  });
  it('a set item names the wall, counts climbs and links to the map', () => {
    const h = html();
    expect(h).toContain('data-news-set="w9"');
    expect(text(h)).toContain('New set on the Arch');
    expect(text(h)).toContain('12 climbs · 7 Dec');
    expect(h).toContain('href="/?wall=w9&amp;gym=sst"');
  });
  it('empty sections', () => {
    q = ready(page({ news: [], newThisWeek: [], newThisWeekTotal: 0, classics: [] }));
    const t = text(html());
    expect(t).toContain('No news in the last 30 days.');
    expect(t).toContain('Nothing new set in the last 7 days.');
    expect(t).toContain('No classics yet. A climb joins once at least 3 climbers who sent it rate it 4 stars or more.');
  });
  it('new climbs link to the climb and read grade, hold, wall and date', () => {
    const h = html();
    expect(h).toContain('data-new-climb="c1"');
    expect(h).toContain('href="/climb/c1"');
    expect(text(h)).toContain('Comp Wall 15 · Set 8 Dec');
  });
  it('says how many more are on the map', () => {
    q = ready(page({ newThisWeekTotal: 4 }));
    expect(text(html())).toContain('And 3 more on the map');
    q = ready(page({ newThisWeekTotal: 1 }));
    expect(text(html())).not.toContain('more on the map');
  });
  it('classics rows carry no star numbers', () => {
    const h = html();
    expect(h).toContain('data-classic="c2"');
    const rows = text(h.slice(h.indexOf('data-classic')));
    expect(rows).not.toMatch(/★|\/5|stars/);
  });
  it('is game-free', () => {
    q = ready(page({ canPost: true, news: [post({ canDelete: true }), set()] }));
    expect(text(html())).not.toMatch(/\b(XP|Level|Division|Territory|scout)\b/i);
  });
});

describe('follow control', () => {
  it('not following: a Follow button, not pressed, with the push line', () => {
    const h = html();
    expect(h).toMatch(/<button[^>]*aria-pressed="false"[^>]*>Follow<\/button>/);
    expect(text(h)).toContain('New sets at gyms you follow show in your inbox.');
    expect(h).not.toContain('Home gym');
  });
  it('following: Following, aria-pressed true, no push line', () => {
    q = ready(page({ following: true }));
    const h = html();
    expect(h).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Following<\/button>/);
    expect(text(h)).not.toContain('New sets at gyms you follow');
  });
  it('home gym: plain text, no button, no push line', () => {
    q = ready(page({ home: true }));
    const h = html();
    expect(text(h)).toContain('Home gym');
    expect(h).not.toContain('aria-pressed');
    expect(text(h)).not.toContain('New sets at gyms you follow');
  });
  it('a failed save shows the plain error and keeps the button', () => {
    follow = { follow: noop, busy: false, error: "Couldn't save. Try again." };
    const h = html();
    expect(h).toContain('role="alert"');
    expect(text(h)).toContain("Couldn't save. Try again.");
    expect(h).toContain('aria-pressed="false"');
  });
  it('the button is at least 44px tall', () => {
    expect(html()).toMatch(/<button[^>]*aria-pressed[^>]*min-h-11/);
  });
});
