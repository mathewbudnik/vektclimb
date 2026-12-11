import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ListItem, ListPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';

const noop = () => {};
type Q = { isPending: boolean; isError: boolean; data: ListPage | null | undefined; error: unknown; refetch: () => void };
let q: Q;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };

vi.mock('./useLists', () => ({
  useList: () => q,
  useListActions: () => ({ create: noop, patch: noop, remove: noop, add: noop, removeItem: noop }),
}));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: noop, history: { back: noop } }), useParams: () => ({ id: 'L1' }) }));

const { ListView } = await import('./ListPage');

const item = (over: Partial<ListItem> = {}): ListItem => ({
  climbId: 'c1', gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', kind: 'boulder',
  holdColor: '#ff0000', holdColor2: null, live: true, youSent: false, addedAt: 1, ...over,
});
const list = (over: Partial<ListPage> = {}): ListPage => ({
  id: 'L1', name: 'Project wall', public: false, own: true, owner: { id: 'u1', name: 'Mat' }, items: [item()], updatedAt: 1, ...over,
});
const ready = (data: ListPage | null | undefined) => ({ isPending: false, isError: false, data, error: null, refetch: noop });

const html = (id = 'L1') =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ListView id={id} go={noop} back={<i />} />
    </QueryClientProvider>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

beforeEach(() => {
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  q = ready(list());
});

describe('ListView states', () => {
  it('loading', () => {
    q = { ...ready(undefined), isPending: true };
    const h = html();
    expect(h).toContain('Loading the list');
    expect(h).toContain('aria-busy');
  });
  it('error', () => {
    q = { ...ready(undefined), isError: true, error: new ApiError(500, 'failed') };
    const h = html();
    expect(text(h)).toContain("Couldn't load this list.");
    expect(h).toContain('Try again');
  });
  it('missing', () => {
    q = ready(null);
    const h = html();
    expect(h).toContain('data-list-missing');
    expect(text(h)).toContain("This list isn't available.");
    expect(h).toContain('Back to You');
    expect(h).toContain('href="/profile"');
  });
  it('signed out', () => {
    me = { isPending: false, isError: false, data: undefined };
    const h = html();
    expect(text(h)).toContain('Sign in to see this list.');
    expect(h).toContain('href="/onboarding"');
    expect(text(h)).toContain('Sign in');
  });
  it('profile not finished', () => {
    me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: false } };
    expect(text(html())).toContain('Finish profile');
  });
  it('a 401 reads as signed out', () => {
    q = { ...ready(undefined), isError: true, error: new ApiError(401, 'unauthorized') };
    expect(text(html())).toContain('Sign in to see this list.');
  });
});

describe('ListView owner', () => {
  it('private: switch off, no Share, private line', () => {
    const h = html();
    const t = text(h);
    expect(t).toContain('Project wall');
    expect(t).toContain('By you');
    expect(t).toContain('1 climb · Private');
    expect(h).toMatch(/role="switch"[^>]*aria-checked="false"/);
    expect(t).toContain('Only you can see this list. Make it public to share it.');
    expect(t).not.toContain('Share');
    expect(t).toContain('Rename');
    expect(t).toContain('Delete');
    expect(h).toContain('aria-label="Remove V4 Red from this list"');
    expect(t).not.toContain('Report this list');
  });
  it('public: Share, switch on', () => {
    q = ready(list({ public: true }));
    const h = html();
    expect(text(h)).toContain('Share');
    expect(text(h)).toContain('1 climb · Public');
    expect(h).toMatch(/role="switch"[^>]*aria-checked="true"/);
    expect(text(h)).toContain("Anyone with the link who's signed in to VEKT can see it.");
  });
  it('empty', () => {
    q = ready(list({ items: [] }));
    expect(text(html())).toContain('No climbs yet. Open a climb and tap Add to list.');
  });
});

describe('ListView non-owner', () => {
  beforeEach(() => {
    q = ready(list({ own: false, public: true, owner: { id: 'u7', name: 'Lena' } }));
  });
  it('By Lena links to the climber, Share and Report, no owner controls', () => {
    const h = html();
    const t = text(h);
    expect(h).toContain('href="/climber/u7"');
    expect(t).toContain('By Lena');
    expect(t).toContain('Share');
    expect(t).toContain('Report this list');
    for (const w of ['Rename', 'Delete', 'Remove']) expect(t).not.toContain(w);
    expect(h).not.toContain('role="switch"');
  });
  it('hidden owner: By A climber, no link', () => {
    q = ready(list({ own: false, public: true, owner: { id: null, name: 'A climber' } }));
    const h = html();
    expect(text(h)).toContain('By A climber');
    expect(h).not.toContain('/climber/');
  });
  it('empty', () => {
    q = ready(list({ own: false, public: true, items: [] }));
    expect(text(html())).toContain('No climbs in this list.');
  });
});

describe('ListView items', () => {
  it('a retired item says so and still links to the climb', () => {
    q = ready(list({ items: [item({ climbId: 'old', live: false })] }));
    const h = html();
    expect(h).toContain('data-list-retired');
    expect(text(h)).toContain('No longer on the wall');
    expect(h).toContain('href="/climb/old"');
    expect(h).toContain('data-list-item="old"');
  });
  it('names the gym on each row only when the list spans gyms', () => {
    q = ready(list({ items: [item(), item({ climbId: 'c2', gymSlug: 'memorial' })] }));
    expect(text(html())).toMatch(/Comp Wall 15 · Silver Street/);
    q = ready(list({ items: [item(), item({ climbId: 'c2' })] }));
    expect(text(html())).not.toContain('Silver Street');
  });
  it('shows Sent for your own send', () => {
    q = ready(list({ items: [item({ youSent: true })] }));
    expect(text(html())).toContain('Comp Wall 15 · Sent');
  });
  it('two-colour holds show two dots', () => {
    q = ready(list({ items: [item({ holdColor2: '#0000ff' })] }));
    expect(html().match(/data-hold-dot/g)).toHaveLength(2);
  });
  it('is game-free', () => {
    const t = text(html());
    for (const w of ['XP', 'Level', 'Division', 'Territory']) expect(t).not.toContain(w);
  });
});
