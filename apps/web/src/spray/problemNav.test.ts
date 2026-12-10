import { describe, expect, it } from 'vitest';
import { navigateOptions, neighbours, problemHref } from './problemNav';

const page = (ids: string[], nextCursor: string | null = null) => ({ items: ids.map((id) => ({ id })), nextCursor });

describe('neighbours', () => {
  it('gives the previous and next across page boundaries', () => {
    const pages = [page(['a', 'b'], 'c1'), page(['c', 'd'])];
    expect(neighbours(pages, 'b')).toEqual({ prev: 'a', next: 'c', needsMore: false });
    expect(neighbours(pages, 'c')).toEqual({ prev: 'b', next: 'd', needsMore: false });
  });
  it('has no previous for the first item', () => {
    expect(neighbours([page(['a', 'b'])], 'a')).toEqual({ prev: null, next: 'b', needsMore: false });
  });
  it('has no next for the last item of the last page', () => {
    expect(neighbours([page(['a', 'b'])], 'b')).toEqual({ prev: 'a', next: null, needsMore: false });
  });
  it('asks for more at the last loaded item when a cursor remains', () => {
    expect(neighbours([page(['a', 'b'], 'more')], 'b')).toEqual({ prev: 'a', next: null, needsMore: true });
    expect(neighbours([page(['a', 'b'], 'more')], 'a')?.needsMore).toBe(false);
  });
  it('is null when the id is not in the loaded pages, or there are none', () => {
    expect(neighbours([page(['a'])], 'z')).toBeNull();
    expect(neighbours([], 'a')).toBeNull();
  });
  it('a single item with a cursor needs more', () => {
    expect(neighbours([page(['a'], 'x')], 'a')).toEqual({ prev: null, next: null, needsMore: true });
  });
});

describe('problemHref', () => {
  it('carries the list key whole, through URL parsing', () => {
    const key = 'photo=p1&mine=0&sort=new&vq=1&q=50%25+%26+a%3Db%2C%23';
    const href = problemHref('id 1', key);
    const u = new URL(href, 'https://x.test');
    expect(u.pathname).toBe('/spray/problem/id%201');
    expect(u.searchParams.get('list')).toBe(key);
  });
  it('has no list when there is none', () => {
    expect(problemHref('a1', null)).toBe('/spray/problem/a1');
  });
});

describe('navigateOptions', () => {
  it('replaces the history entry only when asked, keeping the address whole', () => {
    expect(navigateOptions('/spray/problem/a?list=x', { replace: true })).toEqual({ href: '/spray/problem/a?list=x', replace: true });
    expect(navigateOptions('/spray/w1')).toEqual({ href: '/spray/w1', replace: false });
  });
});
