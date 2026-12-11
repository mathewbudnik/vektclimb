import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClimbComment, ClimbPage } from '@vekt/shared';

let mockSignedIn = true;
type Mock = { status: 'pending' | 'error' | 'success'; error?: unknown; items: ClimbComment[]; total: number; hasNext: boolean; fetchingNext: boolean };
let mock: Mock = { status: 'success', items: [], total: 0, hasNext: false, fetchingNext: false };
const noop = () => {};

vi.mock('../session', async (orig) => ({
  ...(await orig<typeof import('../session')>()),
  useMe: () => ({ isPending: false, isError: false, data: mockSignedIn ? { id: 'u1', profileComplete: true } : undefined }),
}));
vi.mock('./useClimbComments', () => ({
  useClimbComments: () => ({
    status: mock.status,
    error: mock.error,
    rows: mock.items,
    total: mock.total,
    hasNext: mock.hasNext,
    fetchingNext: mock.fetchingNext,
    loadMore: noop,
    retry: noop,
    post: async () => {},
    remove: async () => {},
    refresh: noop,
  }),
}));

const { ClimbComments } = await import('./ClimbComments');

const c = (id: string, over: Partial<ClimbComment> = {}): ClimbComment => ({
  id,
  author: { userId: 'u2', name: 'Sam' } as ClimbComment['author'],
  body: `body ${id}`,
  at: Date.now() - 3 * 60_000,
  own: false,
  ...over,
});
const p = (over: Partial<ClimbPage> = {}) => ({ id: 'c1', live: true, ...over }) as unknown as ClimbPage;
const render = (page = p()) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ClimbComments p={page} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  mockSignedIn = true;
  mock = { status: 'success', items: [], total: 0, hasNext: false, fetchingNext: false };
});

describe('ClimbComments', () => {
  it('renders a labelled section with the compose box', () => {
    const html = render();
    expect(html).toContain('data-climb-comments');
    expect(html).toContain('aria-label="Comments"');
    expect(html).toMatch(/<label[^>]*for="[^"]+"[^>]*>Add a comment<\/label>/);
    expect(html).toMatch(/<textarea[^>]*rows="2"/);
    expect(html).toContain('maxLength="500"');
    expect(html).toContain('text-[16px]');
    expect(html).toContain('min-h-11');
    expect(html).toContain('>Post<');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Post</); // empty: disabled
  });
  it('heading says N comments from total, plain Comments at 0', () => {
    expect(render()).toContain('>Comments</h2>');
    mock = { ...mock, items: [c('a')], total: 21 };
    expect(render()).toContain('>21 comments</h2>');
  });
  it('shows the empty state signed in', () => expect(render()).toContain('No comments yet.'));
  it('shows rows with name, "You" for own, the body, and a 44px menu', () => {
    mock = { ...mock, items: [c('a'), c('b', { own: true, author: { userId: 'u1', name: 'Me' } as ClimbComment['author'] })], total: 2 };
    const html = render();
    expect(html).toContain('body a');
    expect(html).toContain('Sam');
    expect(html).toContain('>You<');
    expect(html).toContain('aria-label="More for Sam&#x27;s comment"');
    expect(html).toContain('aria-label="More for your comment"');
    expect(html).toContain('size-11');
    expect(html).toContain('break-words whitespace-pre-line');
    expect(html).not.toContain('No comments yet');
  });
  it('keeps no one-liners or game words', () => {
    mock = { ...mock, items: [c('a')], total: 1 };
    expect(render()).not.toMatch(/\bXP\b|territory|due/i);
  });
  it('closes the compose box on a retired climb and keeps the list', () => {
    mock = { ...mock, items: [c('a')], total: 1 };
    const html = render(p({ live: false }));
    expect(html).toContain('This climb is no longer on the wall. Comments are closed.');
    expect(html).not.toContain('<textarea');
    expect(html).toContain('body a');
  });
  it('shows Load more only with a next page, and Loading while it fetches', () => {
    mock = { ...mock, items: [c('a')], total: 30, hasNext: true };
    expect(render()).toContain('Load more');
    mock = { ...mock, fetchingNext: true };
    const busy = render();
    expect(busy).toContain('Loading');
    expect(busy).not.toContain('Load more');
    mock = { ...mock, hasNext: false, fetchingNext: false };
    expect(render()).not.toContain('Load more');
  });
  it('says it could not load, with Try again, instead of the empty state', () => {
    mock = { ...mock, status: 'error' };
    const html = render();
    expect(html).toContain('Couldn&#x27;t load comments.');
    expect(html).toContain('Try again');
    expect(html).not.toContain('No comments yet');
  });
  it('says to finish the profile, with no Try again, on 403 profile_incomplete', async () => {
    const { ApiError } = await import('../session');
    mock = { ...mock, status: 'error', error: new ApiError(403, 'profile_incomplete') };
    const html = render();
    expect(html).toContain('Finish your profile to see comments.');
    expect(html).not.toContain('Try again');
  });
  it('renders nothing signed out', () => {
    mockSignedIn = false;
    expect(render()).toBe('');
  });
});
