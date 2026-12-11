import { SETTER_TAGS } from '@vekt/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BROWSE, activeCount, clearStoredBrowse, clearedBrowse, readBrowse, setGrade, writeBrowse, type BrowseState } from './browseFilter';

let store: Map<string, string>;
let blocked = false;
const known = { presets: ['p1', 'p2'], tags: SETTER_TAGS };
const KEY = 'vekt.spray.browse.w1';

beforeEach(() => {
  store = new Map();
  blocked = false;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => {
      if (blocked) throw new Error('blocked');
      return store.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (blocked) throw new Error('blocked');
      store.set(k, v);
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
    removeItem: (k: string) => {
      if (blocked) throw new Error('blocked');
      store.delete(k);
    },
  });
});

const some: BrowseState = { view: 'mine', sort: 'hard', gmin: 3, gmax: 5, vq: false, foot: 'p:p1', tags: ['holds-crimp'], setter: 'u9', q: 'otter', sent: null, liked: false, hold: null, bench: false, saved: false, inList: null };

describe('DEFAULT_BROWSE', () => {
  it('is everything, newest first, V? in', () => {
    expect(DEFAULT_BROWSE).toEqual({ view: 'all', sort: 'new', gmin: null, gmax: null, vq: true, foot: null, tags: [], setter: null, q: null, sent: null, liked: false, hold: null, bench: false, saved: false, inList: null });
  });
});

describe('readBrowse and writeBrowse', () => {
  it('give the defaults when nothing is stored', () => {
    expect(readBrowse('w1', known)).toEqual(DEFAULT_BROWSE);
  });
  it('round-trip, but never store the search or the setter', () => {
    writeBrowse('w1', some);
    const raw = store.get(KEY) ?? '';
    expect(raw).not.toContain('otter');
    expect(raw).not.toContain('u9');
    expect(readBrowse('w1', known)).toEqual({ ...some, setter: null, q: null });
  });
  it('is per wall', () => {
    writeBrowse('w1', some);
    expect(readBrowse('w2', known)).toEqual(DEFAULT_BROWSE);
  });
  it('removes the key when what is left is the default', () => {
    writeBrowse('w1', some);
    writeBrowse('w1', { ...DEFAULT_BROWSE, q: 'x', setter: 'u9' });
    expect(store.has(KEY)).toBe(false);
  });
  it('blocked storage gives the defaults and does not throw', () => {
    blocked = true;
    expect(() => writeBrowse('w1', some)).not.toThrow();
    expect(readBrowse('w1', known)).toEqual(DEFAULT_BROWSE);
  });
  it('drops a stored preset id or tag that is no longer known', () => {
    writeBrowse('w1', { ...some, foot: 'p:gone', tags: ['holds-crimp', 'holds-nope'] });
    expect(readBrowse('w1', known)).toMatchObject({ foot: null, tags: ['holds-crimp'] });
  });
  it('keeps a stored preset id while the presets have not loaded (null)', () => {
    writeBrowse('w1', some);
    expect(readBrowse('w1', { presets: null, tags: SETTER_TAGS }).foot).toBe('p:p1');
  });
  it('keeps a built-in foot rule whatever the presets are', () => {
    writeBrowse('w1', { ...DEFAULT_BROWSE, foot: 'marked' });
    expect(readBrowse('w1', { presets: [], tags: SETTER_TAGS }).foot).toBe('marked');
  });
  it('ignores garbage: bad JSON, wrong types, a reversed grade range', () => {
    store.set(KEY, '{nope');
    expect(readBrowse('w1', known)).toEqual(DEFAULT_BROWSE);
    store.set(KEY, JSON.stringify({ view: 'x', sort: 'fresh', gmin: 99, gmax: 'a', vq: 3, foot: 7, tags: 'crimp' }));
    expect(readBrowse('w1', known)).toEqual(DEFAULT_BROWSE);
    store.set(KEY, JSON.stringify({ gmin: 6, gmax: 2 }));
    const s = readBrowse('w1', known);
    expect([s.gmin, s.gmax]).toEqual([2, 6]);
  });
  it('keeps at most 3 stored tags', () => {
    store.set(KEY, JSON.stringify({ tags: SETTER_TAGS.slice(0, 5) }));
    expect(readBrowse('w1', known).tags).toHaveLength(3);
  });
});

describe('activeCount', () => {
  it('is 0 for the default, whatever the view, sort, search', () => {
    expect(activeCount(DEFAULT_BROWSE)).toBe(0);
    expect(activeCount({ ...DEFAULT_BROWSE, view: 'mine', sort: 'easy', q: 'x' })).toBe(0);
  });
  it('counts the grade range, V? out, foot, tags and setter once each', () => {
    expect(activeCount({ ...DEFAULT_BROWSE, gmin: 3, vq: false })).toBe(1);
    expect(activeCount({ ...DEFAULT_BROWSE, gmax: 3, vq: true })).toBe(1);
    expect(activeCount({ ...DEFAULT_BROWSE, vq: false })).toBe(1);
    expect(activeCount({ ...DEFAULT_BROWSE, foot: 'none' })).toBe(1);
    expect(activeCount({ ...DEFAULT_BROWSE, tags: ['holds-crimp', 'holds-jug'] })).toBe(1);
    expect(activeCount({ ...DEFAULT_BROWSE, setter: 'u9' })).toBe(1);
    expect(activeCount(some)).toBe(4);
  });
});

describe('clearedBrowse', () => {
  it('keeps the view and the sort and drops the rest', () => {
    expect(clearedBrowse(some)).toEqual({ ...DEFAULT_BROWSE, view: 'mine', sort: 'hard' });
  });
});

describe('setGrade', () => {
  it('turns V? off when a range is first set and on again when it is cleared', () => {
    const a = setGrade(DEFAULT_BROWSE, 3, null);
    expect(a).toMatchObject({ gmin: 3, gmax: null, vq: false });
    expect(setGrade(a, 3, 6)).toMatchObject({ gmin: 3, gmax: 6, vq: false });
    expect(setGrade(a, null, null)).toMatchObject({ gmin: null, gmax: null, vq: true });
  });
  it('leaves a V? choice made with a range alone', () => {
    const on = { ...setGrade(DEFAULT_BROWSE, 3, 5), vq: true };
    expect(setGrade(on, 3, 6).vq).toBe(true);
  });
  it('swaps a reversed range', () => {
    expect(setGrade(DEFAULT_BROWSE, 6, 2)).toMatchObject({ gmin: 2, gmax: 6 });
  });
});

describe('S5 sent and liked', () => {
  it('are stored and read back', () => {
    writeBrowse('w1', { ...some, sent: 'unsent', liked: true });
    expect(readBrowse('w1', known)).toMatchObject({ sent: 'unsent', liked: true });
    writeBrowse('w1', { ...some, sent: 'sent', liked: false });
    expect(readBrowse('w1', known)).toMatchObject({ sent: 'sent', liked: false });
  });
  it('are absent in a value stored by S4', () => {
    store.set(KEY, JSON.stringify({ view: 'mine', sort: 'hard', gmin: 3, gmax: 5, vq: false, foot: null, tags: [] }));
    expect(readBrowse('w1', known)).toMatchObject({ sent: null, liked: false });
  });
  it('ignore a stored sent that is not one of the three', () => {
    store.set(KEY, JSON.stringify({ sent: 'maybe', liked: 'yes', sort: 'activity' }));
    expect(readBrowse('w1', known)).toMatchObject({ sent: null, liked: false, sort: 'activity' });
  });
  it('count once each in activeCount, and clearedBrowse drops them', () => {
    expect(activeCount({ ...DEFAULT_BROWSE, sent: 'sent' })).toBe(1);
    expect(activeCount({ ...DEFAULT_BROWSE, sent: 'unsent', liked: true })).toBe(2);
    expect(clearedBrowse({ ...some, sent: 'sent', liked: true })).toEqual({ ...DEFAULT_BROWSE, view: 'mine', sort: 'hard' });
  });
});

describe('per user memory', () => {
  it('one player never reads another player filters on the same phone', () => {
    writeBrowse('w1', { ...some, sort: 'easy' }, 'u1');
    expect(readBrowse('w1', known, 'u1').sort).toBe('easy');
    expect(readBrowse('w1', known, 'u2')).toEqual(DEFAULT_BROWSE);
    expect(readBrowse('w1', known)).toEqual(DEFAULT_BROWSE);
  });
  it('clearStoredBrowse drops every wall and player', () => {
    writeBrowse('w1', some, 'u1');
    writeBrowse('w2', some, 'u2');
    store.set('other', 'keep');
    clearStoredBrowse();
    expect([...store.keys()]).toEqual(['other']);
  });
});

describe('the hold filter (S6)', () => {
  const H = '11111111-1111-4111-8111-111111111111';
  it('counts once in activeCount', () => {
    expect(activeCount({ ...DEFAULT_BROWSE, hold: H })).toBe(1);
    expect(activeCount({ ...DEFAULT_BROWSE, hold: H, setter: 'u9' })).toBe(2);
  });
  it('is never stored, and a stored value is dropped on read', () => {
    writeBrowse('w1', { ...DEFAULT_BROWSE, hold: H, liked: true });
    expect(store.get(KEY)).not.toContain(H);
    expect(JSON.parse(store.get(KEY)!)).not.toHaveProperty('hold');
    store.set(KEY, JSON.stringify({ liked: true, hold: H }));
    expect(readBrowse('w1', known).hold).toBeNull();
  });
  it('a hold alone stores nothing', () => {
    writeBrowse('w1', { ...DEFAULT_BROWSE, hold: H });
    expect(store.has(KEY)).toBe(false);
  });
  it('clearing the filters drops the hold', () => {
    expect(clearedBrowse({ ...DEFAULT_BROWSE, hold: H, view: 'mine' }).hold).toBeNull();
  });
});

describe('benchmarks, saved and a list (S7)', () => {
  const L = '00000000-0000-4000-8000-000000000001';
  it('count once each in activeCount, and clearedBrowse drops them', () => {
    expect(activeCount({ ...DEFAULT_BROWSE, bench: true })).toBe(1);
    expect(activeCount({ ...DEFAULT_BROWSE, saved: true })).toBe(1);
    expect(activeCount({ ...DEFAULT_BROWSE, inList: L })).toBe(1);
    expect(activeCount({ ...DEFAULT_BROWSE, bench: true, saved: true, inList: L })).toBe(3);
    expect(clearedBrowse({ ...DEFAULT_BROWSE, bench: true, saved: true, inList: L, view: 'mine', sort: 'hard' })).toEqual({ ...DEFAULT_BROWSE, view: 'mine', sort: 'hard' });
  });
  it('bench and saved are stored and read back', () => {
    writeBrowse('w1', { ...DEFAULT_BROWSE, bench: true, saved: true });
    expect(readBrowse('w1', known)).toEqual({ ...DEFAULT_BROWSE, bench: true, saved: true });
  });
  it('a list is never stored, and a stored one is dropped on read', () => {
    writeBrowse('w1', { ...DEFAULT_BROWSE, bench: true, inList: L });
    expect(store.get(KEY) ?? '').not.toContain(L);
    store.set(KEY, JSON.stringify({ bench: true, inList: L }));
    expect(readBrowse('w1', known).inList).toBeNull();
  });
  it('a list alone stores nothing', () => {
    writeBrowse('w1', { ...DEFAULT_BROWSE, inList: L });
    expect(store.has(KEY)).toBe(false);
  });
  it('are absent in a value stored by S6, and a wrong type reads as off', () => {
    store.set(KEY, JSON.stringify({ view: 'all', sort: 'new' }));
    expect(readBrowse('w1', known)).toEqual(DEFAULT_BROWSE);
    store.set(KEY, JSON.stringify({ bench: 'yes', saved: 1 }));
    expect(readBrowse('w1', known)).toEqual(DEFAULT_BROWSE);
  });
});
