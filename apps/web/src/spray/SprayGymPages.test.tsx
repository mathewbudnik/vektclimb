import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { card } from './browseFixtures';

const noop = () => {};
let me: { id: string; profileComplete: boolean } | null;
let walls: unknown[];
let board: { isPending: boolean; isError: boolean; data: unknown; error: unknown };
const browsed: { photoId: string; state: Record<string, unknown> }[] = [];
let items: unknown[];

vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => ({ isPending: false, isError: false, data: me }) }));
vi.mock('./useSpray', () => ({ useSprayList: () => ({ isPending: false, isError: false, error: null, data: { canEdit: false, canAdd: false, walls }, refetch: noop }) }));
vi.mock('./useBrowse', () => ({
  useBrowse: (photoId: string, state: Record<string, unknown>) => {
    browsed.push({ photoId, state });
    return { data: { pages: [{ items, total: items.length }] }, isPending: false, isError: false, hasNextPage: photoId === 'p1' && items.length > 0, isFetchingNextPage: false, fetchStatus: 'idle' };
  },
}));
vi.mock('./WallLists', () => ({ WallLists: ({ wallId, title }: { wallId: string; title: string }) => <div data-wall-lists={wallId}>{title}</div> }));
vi.mock('./leaderboardApi', () => ({ useSprayLeaderboard: () => ({ ...board, refetch: noop }) }));
vi.mock('@tanstack/react-query', async (orig) => ({ ...(await orig<typeof import('@tanstack/react-query')>()), useQueryClient: () => ({}) }));

const { GymClimbsView, GymListsView, GymLeaderboardView } = await import('./SprayGymPages');

const wall = (id: string, name: string, photo: string | null, status = 'published') => ({ id, name, angleDeg: 40, symmetric: false, status, problemCount: 2, photo: photo ? { id: photo, width: 4, height: 3, version: 1 } : null });
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

beforeEach(() => {
  me = { id: 'u1', profileComplete: true };
  walls = [wall('w1', '40° wall', 'p1'), wall('w2', '30° wall', 'p2'), wall('w3', 'Draft wall', null, 'draft')];
  items = [card()];
  browsed.length = 0;
  board = { isPending: false, isError: false, error: null, data: { rows: [] } };
});

describe('GymClimbsView', () => {
  const view = (show: 'liked' | 'sent' | 'saved' | 'mine') => renderToStaticMarkup(<GymClimbsView slug="sst" show={show} go={noop} />);

  it('lists each published wall under its name, with rows that carry the list for Previous and Next', () => {
    const h = view('liked');
    expect(h).toContain('>Liked</h1>');
    expect(text(h)).toContain('40° wall');
    expect(text(h)).toContain('30° wall');
    expect(text(h)).not.toContain('Draft wall');
    expect(h.match(/data-problem-card/g)).toHaveLength(2);
    expect(h).toMatch(/href="\/spray\/problem\/a1\?list=[^"]*p1/);
    expect(text(h)).toContain('Show more');
  });

  it('asks each wall for that one filter and nothing remembered', () => {
    for (const [show, want] of [['liked', { liked: true }], ['sent', { sent: 'sent' }], ['saved', { saved: true }], ['mine', { view: 'mine' }]] as const) {
      browsed.length = 0;
      view(show);
      expect(browsed.map((b) => b.photoId)).toEqual(['p1', 'p2']);
      expect(browsed[0]!.state).toMatchObject({ sort: 'new', gmin: null, q: null, ...want });
    }
  });

  it('says so per wall when there is nothing, and when the gym has no published wall', () => {
    items = [];
    expect(text(view('saved'))).toContain('Nothing saved on this wall yet.');
    walls = [];
    expect(text(view('saved'))).toContain('No spray walls at');
  });

  it('asks a signed-out visitor to sign in, and refuses an unknown gym', () => {
    me = null;
    expect(text(view('liked'))).toContain('Sign in to see this page.');
    me = { id: 'u1', profileComplete: true };
    expect(text(renderToStaticMarkup(<GymClimbsView slug="nope" show="liked" go={noop} />))).toContain("This gym isn't available.");
    expect(browsed).toEqual([]);
  });
});

describe('GymListsView', () => {
  it('shows each published wall’s lists under the wall name', () => {
    const h = renderToStaticMarkup(<GymListsView slug="sst" go={noop} />);
    expect(h).toContain('>Lists</h1>');
    expect(h).toContain('data-wall-lists="w1"');
    expect(h).toContain('data-wall-lists="w2"');
    expect(h).not.toContain('data-wall-lists="w3"');
    expect(text(h)).toContain('40° wall');
  });
});

describe('GymLeaderboardView', () => {
  const view = () => renderToStaticMarkup(<GymLeaderboardView slug="sst" go={noop} />);
  const row = (over: Record<string, unknown>) => ({ rank: 1, userId: 'u2', name: 'Lena R', ink: null, sends: 41, hardest: 9, you: false, ...over });

  it('has This month and All time tabs and plain ranked rows with yours tinted', () => {
    board.data = { rows: [row({}), row({ rank: 2, userId: 'u1', name: 'Me Myself', sends: 1, hardest: null, you: true })] };
    const h = view();
    expect(h).toContain('>Leaderboard</h1>');
    expect(h).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>This month</);
    expect(h).toContain('>All time<');
    expect(text(h)).toContain('1 LR Lena R Hardest V9 41 sends');
    expect(text(h)).toContain('2 MM You 1 send');
    expect(text(h)).not.toContain('Me Myself');
    expect(h.match(/bg-yours-tint/g)).toHaveLength(1);
  });

  it('says when nobody has sent, loading and failure', () => {
    expect(text(view())).toContain('No sends this month yet.');
    board = { isPending: true, isError: false, error: null, data: undefined };
    expect(text(view())).toContain('Loading the leaderboard');
    board = { isPending: false, isError: true, error: new Error('x'), data: undefined };
    expect(text(view())).toContain("Couldn't load the leaderboard.");
  });
});
