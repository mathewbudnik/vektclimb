import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const noop = () => {};
type Item = { id: string; name: string; grade: number | null; status: 'draft' | 'published'; hidden: boolean; holdCount: number; updatedAt: number; publishedAt: number | null };
let q: { isPending: boolean; isError: boolean; data: { items: Item[] } | undefined; refetch: () => void };
vi.mock('./useProblems', () => ({ useMyProblems: () => q }));
const { MyProblems } = await import('./MyProblems');

const item = (over: Partial<Item> = {}): Item => ({ id: 'a1', name: 'Quiet Otter', grade: 3, status: 'published', hidden: false, holdCount: 9, updatedAt: 1, publishedAt: 1, ...over });
const html = () => renderToStaticMarkup(<MyProblems wallId="w1" go={noop} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

beforeEach(() => {
  q = { isPending: false, isError: false, data: { items: [] }, refetch: noop };
});

describe('MyProblems', () => {
  it('says what shows here when there are none', () => {
    const t = text(html());
    expect(t).toContain('Your problems');
    expect(t).toContain('Problems you set on this wall show here.');
  });
  it('lists each problem as name, grade, state and hold count, linking to it', () => {
    q.data = { items: [item(), item({ id: 'b2', name: 'Open', grade: null, status: 'draft', holdCount: 1 }), item({ id: 'c3', name: 'Gone', hidden: true })] };
    const h = html();
    const t = text(h);
    expect(t).toContain('Quiet Otter · V3');
    expect(t).toContain('Published · 9 holds');
    expect(t).toContain('Open · V?');
    expect(t).toContain('Draft · 1 hold');
    expect(t).not.toContain('1 holds');
    expect(t).toContain('Hidden by the gym · 9 holds');
    expect(h).toContain('href="/spray/problem/a1"');
    expect(h).toContain('href="/spray/problem/b2"');
    for (const a of h.match(/<a [^>]*>/g) ?? []) {
      expect(a).toContain('min-h-11');
      expect(a).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
  it('loading is quiet and an error offers Try again', () => {
    q = { isPending: true, isError: false, data: undefined, refetch: noop };
    expect(html()).toContain('aria-busy');
    q = { isPending: false, isError: true, data: undefined, refetch: noop };
    const t = text(html());
    expect(t).toContain("Couldn't load your problems.");
    expect(t).toContain('Try again');
  });
  it('has no game words', () => {
    q.data = { items: [item()] };
    expect(text(html())).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|league|due|overdue)\b/i);
  });
});
