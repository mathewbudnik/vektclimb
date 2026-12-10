import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Q = { isPending: boolean; isError: boolean; data: { pages: { items: unknown[]; nextCursor: string | null }[] } | undefined; hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => void; refetch: () => void };
let q: Q;
vi.mock('./useSocial', () => ({ useActivity: () => q }));
const { SprayActivity } = await import('./SprayActivity');

const row = (n: number, over = {}) => ({ id: `a${n}`, person: { userId: `u${n}`, name: `Sam${n}` }, result: 'send', tries: null, day: '2026-12-09', first: false, ...over });
const ok = (items: unknown[], more = false): Q => ({ isPending: false, isError: false, data: { pages: [{ items, nextCursor: more ? 'n' : null }] }, hasNextPage: more, isFetchingNextPage: false, fetchNextPage: () => {}, refetch: () => {} });
const text = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

beforeEach(() => void (q = ok([])));

describe('SprayActivity', () => {
  it('lists sends with the try and the first ascent', () => {
    q = ok([row(1, { result: 'flash', tries: 1 }), row(2, { tries: 5 }), row(3, { first: true })]);
    const t = text(<SprayActivity problemId="p1" />);
    expect(t).toContain('Sam1 · Flashed · Wed 9 Dec');
    expect(t).toContain('Sam2 · Sent · 5th try · Wed 9 Dec');
    expect(t).toContain('Sam3 · Sent · Wed 9 Dec · 1st ascent');
  });
  it('is a list, with Show more only when there are more', () => {
    q = ok([row(1)], true);
    const h = renderToStaticMarkup(<SprayActivity problemId="p1" />);
    expect(h).toContain('<ul');
    expect(h).toContain('Show more');
    expect(h).toContain('min-h-11');
    q = ok([row(1)]);
    expect(renderToStaticMarkup(<SprayActivity problemId="p1" />)).not.toContain('Show more');
  });
  it('says so when empty, loading and failed', () => {
    expect(text(<SprayActivity problemId="p1" />)).toContain('No sends yet. Be the first.');
    q = { ...ok([]), isPending: true, data: undefined };
    expect(renderToStaticMarkup(<SprayActivity problemId="p1" />)).toContain('aria-busy');
    q = { ...ok([]), isError: true, data: undefined };
    const h = renderToStaticMarkup(<SprayActivity problemId="p1" />);
    expect(h).toContain('role="alert"');
    expect(h).toContain('Try again');
  });
  it('an empty page with more behind it is not "No sends yet": it keeps paging, then offers Show more', () => {
    const empty = (n: number): Q => ({ ...ok([], true), data: { pages: Array.from({ length: n }, () => ({ items: [], nextCursor: 'n' })) } });
    q = empty(1);
    const h = renderToStaticMarkup(<SprayActivity problemId="p1" />);
    expect(h).not.toContain('No sends yet');
    expect(h).toContain('aria-busy');
    q = empty(5);
    const t = text(<SprayActivity problemId="p1" />);
    expect(t).not.toContain('No sends yet');
    expect(t).toContain('Show more');
  });
  it('rows use the inset solid focus ring', () => {
    q = ok([row(1)]);
    const h = renderToStaticMarkup(<SprayActivity problemId="p1" />);
    expect(h).toContain('outline-hidden focus-visible:outline-solid focus-visible:outline-2');
  });
});
