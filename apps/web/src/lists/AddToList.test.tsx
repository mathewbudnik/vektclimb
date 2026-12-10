import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MyList } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const noop = () => {};
let lists: { isPending: boolean; isError: boolean; data: MyList[] | undefined; refetch: () => void };
let me: { data: { id: string; profileComplete: boolean } | undefined };

vi.mock('./useLists', () => ({
  useMyLists: () => ({ ...lists, data: lists.data ? { lists: lists.data } : undefined }),
  useListActions: () => ({ create: noop, patch: noop, remove: noop, add: noop, removeItem: noop }),
}));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));

const { AddToList, ListsGate, ListRows } = await import('./AddToList');

const mine = (over: Partial<MyList> = {}): MyList => ({ id: 'a', name: 'Warm ups', public: false, count: 2, updatedAt: 1, has: false, ...over });
const wrap = (el: React.ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>);

beforeEach(() => {
  me = { data: { id: 'u1', profileComplete: true } };
  lists = { isPending: false, isError: false, data: [], refetch: noop };
});

describe('ListsGate', () => {
  it('shows the button for a finished profile', () => {
    expect(wrap(<ListsGate climbId="c1" />)).toContain('data-add-to-list');
  });
  it('renders nothing when signed out or unfinished', () => {
    me = { data: undefined };
    expect(wrap(<ListsGate climbId="c1" />)).toBe('');
    me = { data: { id: 'u1', profileComplete: false } };
    expect(wrap(<ListsGate climbId="c1" />)).toBe('');
  });
});

describe('AddToList button', () => {
  it('is a closed button that fetches nothing until opened', () => {
    const h = wrap(<AddToList climbId="c1" />);
    expect(h).toContain('Add to list');
    expect(h).not.toContain('role="dialog"');
  });
});

describe('ListRows', () => {
  const html = () => wrap(<ListRows climbId="c1" />);
  it('rows reflect has', () => {
    lists.data = [mine({ id: 'a', name: 'Warm ups', has: true }), mine({ id: 'b', name: 'Crimps', has: false })];
    const h = html();
    expect(h).toMatch(/role="checkbox"[^>]*aria-checked="true"[^>]*>.*?Warm ups/);
    expect(h).toMatch(/role="checkbox"[^>]*aria-checked="false"[^>]*>.*?Crimps/);
  });
  it('empty state and the new list field', () => {
    const h = html();
    expect(h.replace(/&#x27;/g, "'")).toContain('No lists yet. Name one below.');
    expect(h).toContain('Create and add');
    expect(h).toContain('New list');
  });
  it('loading', () => {
    lists = { ...lists, isPending: true, data: undefined };
    const h = html();
    expect(h).toContain('Loading your lists');
    expect(h).toContain('aria-busy');
  });
  it('error', () => {
    lists = { ...lists, isError: true, data: undefined };
    const h = html().replace(/&#x27;/g, "'");
    expect(h).toContain("Couldn't load your lists.");
    expect(h).toContain('Try again');
  });
});
