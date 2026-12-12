import type { SprayProblemLists } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const noop = () => {};
let q: { isPending: boolean; isError: boolean; data: SprayProblemLists | null | undefined };
vi.mock('./useSprayLists', () => ({
  useProblemLists: () => q,
  useListActions: () => ({ save: noop, benchmark: noop, setIn: noop, create: noop }),
}));
vi.mock('../safety/PersonMenu', () => ({ Sheet: ({ title, children }: { title: string; children: React.ReactNode }) => <section role="dialog" aria-label={title}>{children}</section> }));

const { ProblemListActionsView, ProblemListActions, AddToListSheet, ownRows } = await import('./ProblemListActions');

const data = (over: Partial<SprayProblemLists> = {}): SprayProblemLists => ({
  saved: false, benchmark: false, canBenchmark: false,
  lists: [{ id: 'm1', kind: 'personal', name: 'Projects', has: true }, { id: 'm2', kind: 'personal', name: 'Warm-ups', has: false }],
  ...over,
});
const view = (d: SprayProblemLists | null, o: { offline?: boolean; busy?: boolean; like?: boolean } = {}) =>
  renderToStaticMarkup(<ProblemListActionsView data={d} offline={o.offline ?? false} busy={o.busy ?? false} onSave={noop} onOpenSheet={noop} like={o.like === false ? null : <button data-like>Like</button>} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('ProblemListActionsView', () => {
  it('is Add to list, Like, Save in a row', () => {
    const h = view(data());
    expect(text(h)).toContain('Add to list Like Save');
    expect(h).toContain('grid-cols-3');
    expect(view(data(), { like: false })).toContain('grid-cols-2');
  });
  it('Save, then Saved once it is', () => {
    expect(view(data())).toMatch(/<button[^>]*aria-pressed="false"[^>]*>\s*(<[^>]*>)*Save/);
    const on = view(data({ saved: true }));
    expect(on).toMatch(/aria-pressed="true"/);
    expect(text(on)).toContain('Saved');
  });
  it('Add to list opens a dialog', () => {
    expect(view(data())).toMatch(/<button[^>]*aria-haspopup="dialog"/);
  });
  it('has no Benchmark: that is under the page\'s More', () => {
    expect(text(view(data({ canBenchmark: true })))).not.toContain('Benchmark');
  });
  it('offline, busy or not loaded yet turns them off; offline says why', () => {
    for (const [d, o] of [[data(), { offline: true }], [data(), { busy: true }], [null, {}]] as const) {
      expect((view(d, o).match(/disabled=""/g) ?? []).length).toBe(2);
    }
    expect(text(view(data(), { offline: true }))).toContain("You're offline. Lists need a connection.");
    expect(text(view(data(), { busy: true }))).not.toContain("You're offline");
  });
  it('buttons are 44px with a focus ring', () => {
    const h = view(data());
    expect(h.match(/min-h-11/g)?.length).toBeGreaterThanOrEqual(2);
    expect(h).toContain('focus-visible:outline-2');
  });
});

describe('ProblemListActions', () => {
  const html = () => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><ProblemListActions problemId="p1" wallId="w1" like={<i data-like />} /></QueryClientProvider>);
  beforeEach(() => {
    q = { isPending: false, isError: false, data: data() };
  });
  it('shows the row, with Like before the lists have loaded', () => {
    expect(html()).toContain('data-list-actions');
    q = { isPending: true, isError: false, data: undefined };
    expect(html()).toContain('data-like');
    expect(html()).toContain('disabled=""');
  });
});

describe('AddToListSheet', () => {
  const sheet = (d: SprayProblemLists) => renderToStaticMarkup(<AddToListSheet data={d} problemId="p1" wallId="w1" offline={false} onClose={noop} />);
  it('is the Add to list sheet with Your lists as checkboxes', () => {
    const h = sheet(data());
    expect(h).toContain('aria-label="Add to list"');
    expect(text(h)).toContain('Your lists');
    const boxes = h.match(/<input[^>]*type="checkbox"[^>]*>/g) ?? [];
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toContain('checked=""');
    expect(boxes[1]).not.toContain('checked=""');
    expect(text(h)).toContain('Projects');
    expect(text(h)).toContain('Warm-ups');
    expect(text(h)).not.toContain('Gym lists');
  });
  it('staff also see Gym lists, and the benchmark list is left to the Benchmark button', () => {
    const h = sheet(data({ canBenchmark: true, lists: [...data().lists, { id: 'g1', kind: 'official', name: 'Warm-up gym', has: false }, { id: 'c1', kind: 'circuit', name: 'Red route', has: true }, { id: 'b1', kind: 'benchmarks', name: 'Benchmarks', has: true }] }));
    expect(text(h)).toContain('Gym lists');
    expect(text(h)).toContain('Warm-up gym');
    expect(text(h)).toContain('Red route');
    expect(text(h)).not.toContain('Benchmarks');
  });
  it('has a New list name field and Make list', () => {
    const h = sheet(data());
    expect(h).toMatch(/<label[^>]*>New list name<\/label>/);
    expect(h).toContain('maxLength="40"');
    expect(h).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Make list<\/button>/);
  });
  it('with no lists of yours says so', () => {
    const h = sheet(data({ lists: [] }));
    expect(text(h)).toContain('You have no lists on this wall yet.');
    expect(text(h)).not.toContain('Your lists');
  });
  it('rows are 44px with a focus ring', () => {
    const h = sheet(data());
    expect(h).toContain('min-h-11');
    expect(h).toContain('focus-visible:outline-2');
  });
});

describe('ownRows', () => {
  it('lists a just-made list once when the refetch already carries it', () => {
    const row = { id: 'n1', kind: 'personal' as const, name: 'Projects 40', has: true };
    expect(ownRows([row], [row]).map((r) => r.id)).toEqual(['n1']);
    expect(ownRows([], [row]).map((r) => r.id)).toEqual(['n1']);
  });
});
