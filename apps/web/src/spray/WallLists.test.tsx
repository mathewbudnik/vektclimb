import type { SprayListSummary, SprayWallLists } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const noop = () => {};
type Q = { isPending: boolean; isError: boolean; data: SprayWallLists | null | undefined; refetch: () => void };
let q: Q;
vi.mock('./useSprayLists', () => ({
  useWallLists: () => q,
  useListActions: () => ({ create: noop, gymOrder: noop }),
}));

const { WallListsView, WallLists, NewListForm, createBody } = await import('./WallLists');

const sum = (over: Partial<SprayListSummary> = {}): SprayListSummary => ({ id: 'l1', kind: 'official', name: 'Warm-ups', color: null, public: false, count: 3, sent: 1, pastCount: 0, updatedAt: 1, ...over });
const data = (over: Partial<SprayWallLists> = {}): SprayWallLists => ({
  canEdit: false,
  gym: [sum({ id: 'b1', kind: 'benchmarks', name: 'Benchmarks', count: 4, sent: 2, pastCount: 1 }), sum({ id: 'c1', kind: 'circuit', name: 'Red route', color: 'red', count: 5, sent: 2 }), sum()],
  saved: { count: 2, sent: 1, onPhoto: 2 },
  mine: [sum({ id: 'm1', kind: 'personal', name: 'Projects', count: 1, sent: 0 }), sum({ id: 'm2', kind: 'personal', name: 'Shared', public: true, count: 2, sent: 2 })],
  ...over,
});
const view = (d: SprayWallLists, offline = false) => renderToStaticMarkup(<WallListsView wallId="w 1" data={d} offline={offline} go={noop} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

beforeEach(() => {
  q = { isPending: false, isError: false, data: data(), refetch: noop };
});

describe('WallListsView', () => {
  it('is the Lists section with each list as one link', () => {
    const h = view(data());
    expect(h).toContain('data-wall-lists');
    expect(h).toMatch(/<h2[^>]*>Lists<\/h2>/);
    for (const id of ['b1', 'c1', 'l1', 'm1', 'm2']) expect(h).toContain(`href="/spray/list/${id}"`);
    expect(h).toContain('href="/spray/w%201/saved"');
  });
  it('keeps the gym order, Benchmarks first, then Saved, then your lists', () => {
    const t = text(view(data()));
    const at = (s: string) => t.indexOf(s);
    expect(at('Benchmarks')).toBeLessThan(at('Red route'));
    expect(at('Red route')).toBeLessThan(at('Warm-ups'));
    expect(at('Warm-ups')).toBeLessThan(at('Saved'));
    expect(at('Saved')).toBeLessThan(at('Projects'));
  });
  it('the Benchmarks row carries the badge', () => {
    const h = view(data());
    expect(h.match(/data-benchmark-badge/g)).toHaveLength(1);
    expect(h.indexOf('data-benchmark-badge')).toBeLessThan(h.indexOf('Red route'));
  });
  it('words each second line', () => {
    const t = text(view(data()));
    expect(t).toContain('4 problems · 2 sent · 3 on the current photo');
    expect(t).toContain('Red circuit');
    expect(t).toContain('2 of 5 sent');
    expect(t).toContain('3 problems · 1 sent');
    expect(t).toContain('2 problems');
    expect(t).toContain('1 problem · 0 sent · Private');
    expect(t).toContain('2 problems · 2 sent · Public');
  });
  it('Saved says Nothing saved yet at 0', () => {
    expect(text(view(data({ saved: { count: 0, sent: 0, onPhoto: 0 } })))).toContain('Nothing saved yet');
  });
  it('with nothing at all says so, and still offers New list', () => {
    const h = view(data({ gym: [], mine: [], saved: { count: 0, sent: 0, onPhoto: 0 } }));
    expect(text(h)).toContain('No lists yet. Save a problem, or add it to a list from its page.');
    expect(text(h)).toContain('New list');
    expect(h).not.toContain('/saved"');
  });
  it('a climber gets New list only; staff also get New gym list, New circuit and, with two gym lists to order, Change order', () => {
    const mine = text(view(data()));
    expect(mine).toContain('New list');
    for (const w of ['New gym list', 'New circuit', 'Change order']) expect(mine).not.toContain(w);
    const staff = text(view(data({ canEdit: true })));
    for (const w of ['New list', 'New gym list', 'New circuit', 'Change order']) expect(staff).toContain(w);
    const one = text(view(data({ canEdit: true, gym: data().gym.slice(0, 2) })));
    expect(one).not.toContain('Change order');
  });
  it('offline turns the buttons off and says why', () => {
    const h = view(data({ canEdit: true }), true);
    expect(text(h)).toContain("You're offline. Lists need a connection.");
    const buttons = h.match(/<button[^>]*>[^<]*<\/button>/g) ?? [];
    expect(buttons.length).toBeGreaterThanOrEqual(4);
    for (const b of buttons) expect(b).toContain('disabled=""');
  });
  it('rows and buttons are 44px targets with a focus ring', () => {
    const h = view(data({ canEdit: true }));
    expect(h.match(/<a [^>]*min-h-11/g)?.length).toBe(6);
    expect(h).toContain('focus-visible:outline-2');
  });
});

describe('WallLists', () => {
  const html = () => renderToStaticMarkup(<WallLists wallId="w1" offline={false} go={noop} />);
  it('shows the section when loaded', () => {
    expect(html()).toContain('data-wall-lists');
  });
  it('says Loading lists while it loads', () => {
    q = { isPending: true, isError: false, data: undefined, refetch: noop };
    const h = html();
    expect(text(h)).toContain('Loading lists');
    expect(h).toContain('aria-busy="true"');
  });
  it('says it could not load, with Try again', () => {
    q = { isPending: false, isError: true, data: undefined, refetch: noop };
    const h = html();
    expect(h).toContain('role="alert"');
    expect(text(h)).toContain("Couldn't load lists.");
    expect(text(h)).toContain('Try again');
  });
  it('shows nothing for a wall whose lists are not there', () => {
    q = { isPending: false, isError: false, data: null, refetch: noop };
    expect(html()).toBe('');
  });
});

describe('NewListForm', () => {
  const form = (kind: 'personal' | 'official' | 'circuit') => renderToStaticMarkup(<NewListForm kind={kind} wallId="w1" onDone={noop} onCancel={noop} />);
  it('a personal list has a name and the two buttons', () => {
    const h = form('personal');
    expect(h).toMatch(/<label[^>]*>List name<\/label>|>List name</);
    expect(h).toContain('maxLength="40"');
    expect(text(h)).not.toContain('Description (optional)');
    expect(h).not.toContain('radiogroup');
    expect(text(h)).toContain('Make list');
    expect(text(h)).toContain('Cancel');
  });
  it('a gym list adds a description', () => {
    const h = form('official');
    expect(text(h)).toContain('Description (optional)');
    expect(h).toContain('maxLength="200"');
    expect(h).not.toContain('radiogroup');
  });
  it('a circuit adds the nine colours as a radio group and no description', () => {
    const h = form('circuit');
    expect(h).toMatch(/role="radiogroup"[^>]*aria-label="Colour"/);
    const names = [...h.matchAll(/role="radio"[^>]*>([^<]*)</g)].map((m) => m[1]);
    expect(names).toEqual(['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink', 'Black', 'White']);
    expect(text(h)).not.toContain('Description (optional)');
  });
  it('Make list waits for a name, and for a colour on a circuit', () => {
    expect(form('personal')).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
    expect(form('circuit')).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
  });
});

describe('createBody', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  it('builds the body the worker takes for each kind, with the name trimmed', () => {
    expect(createBody('personal', id, { name: ' Warm-ups ', description: 'x', color: 'red' })).toEqual({ id, kind: 'personal', name: 'Warm-ups', public: false, description: null, color: null });
    expect(createBody('official', id, { name: 'Gym', description: ' Easy ', color: 'red' })).toEqual({ id, kind: 'official', name: 'Gym', public: false, description: 'Easy', color: null });
    expect(createBody('official', id, { name: 'Gym', description: '  ', color: null }).description).toBeNull();
    expect(createBody('circuit', id, { name: 'Red', description: 'x', color: 'red' })).toEqual({ id, kind: 'circuit', name: 'Red', public: false, description: null, color: 'red' });
  });
});
