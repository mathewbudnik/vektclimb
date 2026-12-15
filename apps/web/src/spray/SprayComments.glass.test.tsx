// Map-first (switch on): the comments page of the problem sheet is the climb sheet's comment rows, with the kit's field and
// one filled Post; Edit, Delete and Report sit behind each row's ⋯ (no underlined text buttons, no pills under each comment).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayComment } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { commentOf } from './socialFixtures';

vi.mock('../map/mapFirst', async (orig) => ({ ...(await orig<typeof import('../map/mapFirst')>()), mapFirstOn: () => true }));
let items: SprayComment[] = [];
const noop = async () => commentOf();
vi.mock('./useSocial', () => ({
  useSprayComments: () => ({ isPending: false, isError: false, data: { pages: [{ items, total: items.length, nextCursor: null }], pageParams: [''] }, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: () => {}, refetch: () => {} }),
  useCommentActions: () => ({ post: noop, edit: noop, remove: noop, refresh: () => {} }),
}));
const { SprayComments } = await import('./SprayComments');

const html = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <SprayComments problemId="p1" canPost />
    </QueryClientProvider>,
  );

beforeEach(() => void (items = []));

describe('spray comments in glass', () => {
  it('the composer is the kit field with one filled Post', () => {
    const h = html();
    expect(h).toMatch(/<label[^>]*>Add a comment<\/label>/);
    expect(h).toMatch(/<button[^>]*type="submit"[^>]*data-control="post-comment"|<button[^>]*data-control="post-comment"[^>]*type="submit"/);
    expect(h).not.toContain('underline');
  });
  it('rows are the climb sheet’s: avatar, name, age, body, and a ⋯ menu instead of buttons under each comment', () => {
    items = [commentOf({ id: 'c1', own: true, editedAt: 5, body: 'mine' }), commentOf({ id: 'c2', body: 'theirs' })];
    const h = html();
    expect(h).toContain('rounded-[14px]');
    expect(h.match(/data-avatar="sm"/g)?.length ?? 0).toBe(2); // the kit's one avatar on every comment, yours too
    expect(h).not.toContain('data-avatar="you"');
    expect(h).toMatch(/aria-label="More for your comment"[^>]*aria-haspopup="menu"[^>]*data-comment-menu="c1"[^>]*data-edit-comment="c1"/);
    expect(h).toMatch(/aria-haspopup="menu"[^>]*data-comment-menu="c2"/);
    expect(h).not.toContain('data-edit-comment="c2"');
    expect(h).not.toMatch(/>(Edit|Delete|Report)</);
    expect(h).toContain('Edited');
    expect(h).not.toContain('underline');
  });
});
