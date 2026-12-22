import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayComment } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { commentOf } from './socialFixtures';

type Q = { isPending: boolean; isError: boolean; data: { pages: { items: SprayComment[]; total: number; nextCursor: string | null }[]; pageParams: string[] } | undefined; hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => void; refetch: () => void };
let q: Q;
const noop = async () => commentOf();
vi.mock('./useSocial', () => ({ useSprayComments: () => q, useCommentActions: () => ({ post: noop, edit: noop, remove: noop, refresh: () => {} }) }));
const { SprayComments, sendAs } = await import('./SprayComments');

const ok = (items: SprayComment[], more = false): Q => ({ isPending: false, isError: false, data: { pages: [{ items, total: items.length, nextCursor: more ? 'n' : null }], pageParams: [''] }, hasNextPage: more, isFetchingNextPage: false, fetchNextPage: () => {}, refetch: () => {} });
const html = (canPost = true) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><SprayComments problemId="p1" canPost={canPost} /></QueryClientProvider>);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

beforeEach(() => void (q = ok([])));

describe('SprayComments', () => {
  it('has the composer, and the empty line', () => {
    const h = html();
    expect(h).toContain('<textarea');
    expect(h).toContain('maxLength="500"');
    expect(text(h)).toContain('Post');
    expect(text(h)).toContain('No comments yet.');
  });
  it('without canPost has no composer', () => {
    expect(html(false)).not.toContain('<textarea');
  });
  it('lists comments: yours with Edit and Delete and Edited, others with Report', () => {
    q = ok([commentOf({ id: 'c1', own: true, editedAt: 5, body: 'mine' }), commentOf({ id: 'c2', body: 'theirs' })]);
    const h = html();
    const t = text(h);
    expect(t).toContain('mine');
    expect(t).toContain('Edited');
    expect(t).toContain('theirs');
    expect(h.match(/>Edit</g)).toHaveLength(1);
    expect(h.match(/>Delete</g)).toHaveLength(1);
    expect(h.match(/>Report</g)).toHaveLength(1);
    expect(h).toContain('<ul');
  });
  it('Show more only with more, and the buttons are 44 px with the focus ring', () => {
    q = ok([commentOf({ own: true })], true);
    const h = html();
    expect(h).toContain('Show more');
    for (const b of [...h.matchAll(/<button\b[^>]*>/g)].map((m) => m[0])) {
      expect(b, b).toContain('min-h-11');
      expect(b, b).toContain('focus-visible:outline-2');
    }
  });
  it('says so when loading and failed', () => {
    q = { ...ok([]), isPending: true, data: undefined };
    expect(html()).toContain('aria-busy');
    q = { ...ok([]), isError: true, data: undefined };
    expect(html()).toContain('Try again');
  });
});

describe('the id a new comment is sent with', () => {
  let n = 0;
  const mint = () => `id${++n}`;
  it('is a new one for a first try', () => expect(sendAs(null, 'hi', mint).id).toBe('id1'));
  it('stays the same when the same words are sent again after a failed try', () => {
    const tried = sendAs(null, 'hi', mint);
    expect(sendAs(tried, 'hi', mint)).toEqual(tried);
  });
  it('is a new one when the words changed after a failed try, so the server does not refuse it as a duplicate', () => {
    const tried = sendAs(null, 'hi', mint);
    const again = sendAs(tried, 'hi there', mint);
    expect(again.id).not.toBe(tried.id);
    expect(again.body).toBe('hi there');
  });
});
