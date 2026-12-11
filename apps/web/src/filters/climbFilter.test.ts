import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdName, type GymClimb } from '@vekt/shared';
import { NO_FILTER, activeCount, cleared, filterClimbs, keepListed, matches, orderRows, progressIds, pruneFilter, readFilter, shownIds, writeFilter, type ClimbFilter } from './climbFilter';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
const RED = '#e53935';
const BLUE = '#1e88e5';

const climb = (id: string, over: Partial<GymClimb> = {}): GymClimb => ({
  id, wallId: 'w', setId: 's', grade: 'V3', gradeNumeric: 3, holdColor: RED, holdColor2: null, spatialIndex: 0, isFeature: false, faName: null, setAt: null, tags: [], ...over,
});
const ctx = { sent: undefined, now: NOW };
const withF = (over: Partial<ClimbFilter>): ClimbFilter => ({ ...NO_FILTER, ...over });
const ids = (l: GymClimb[]) => l.map((c) => c.id);

describe('matches', () => {
  it('NO_FILTER keeps everything, including V?', () => {
    expect(matches(climb('a', { grade: 'V?', gradeNumeric: null }), NO_FILTER, ctx)).toBe(true);
  });
  it('V? is kept with no range and dropped once a bound is set', () => {
    const unknown = climb('a', { grade: 'V?', gradeNumeric: null });
    expect(matches(unknown, withF({ gradeMin: 3 }), ctx)).toBe(false);
    expect(matches(unknown, withF({ gradeMax: 5 }), ctx)).toBe(false);
  });
  it('grade range is inclusive', () => {
    const f = withF({ gradeMin: 2, gradeMax: 4 });
    expect([1, 2, 4, 5].map((g) => matches(climb('a', { gradeNumeric: g }), f, ctx))).toEqual([false, true, true, false]);
  });
  it('colours match the first or the second hold colour, by name', () => {
    const two = climb('a', { holdColor: RED, holdColor2: BLUE });
    expect(matches(two, withF({ colors: [holdName(BLUE)] }), ctx)).toBe(true);
    expect(matches(two, withF({ colors: [holdName(RED)] }), ctx)).toBe(true);
    expect(matches(climb('b'), withF({ colors: [holdName(BLUE)] }), ctx)).toBe(false);
  });
  it('unsent drops sent climbs; with sent undefined it keeps everything', () => {
    const f = withF({ unsent: true });
    expect(matches(climb('a'), f, { sent: new Set(['a']), now: NOW })).toBe(false);
    expect(matches(climb('b'), f, { sent: new Set(['a']), now: NOW })).toBe(true);
    expect(matches(climb('a'), f, ctx)).toBe(true);
  });
  it('newOnly keeps 6 days, drops 8 days and null', () => {
    const f = withF({ newOnly: true });
    expect(matches(climb('a', { setAt: NOW - 6 * DAY }), f, ctx)).toBe(true);
    expect(matches(climb('b', { setAt: NOW - 7 * DAY }), f, ctx)).toBe(true);
    expect(matches(climb('c', { setAt: NOW - 8 * DAY }), f, ctx)).toBe(false);
    expect(matches(climb('d', { setAt: null }), f, ctx)).toBe(false);
  });
  it('tags match on any chosen tag', () => {
    const c = climb('a', { tags: ['crimp', 'slab'] });
    expect(matches(c, withF({ tags: ['dyno', 'slab'] }), ctx)).toBe(true);
    expect(matches(c, withF({ tags: ['dyno'] }), ctx)).toBe(false);
  });
  it('features always match', () => {
    const feat = climb('f', { isFeature: true, gradeNumeric: null, setAt: null });
    const f = withF({ gradeMin: 5, colors: ['Nothing'], unsent: true, newOnly: true, tags: ['x'] });
    expect(matches(feat, f, { sent: new Set(['f']), now: NOW })).toBe(true);
  });
  it('all choices must hold together', () => {
    const f = withF({ gradeMin: 3, newOnly: true });
    expect(matches(climb('a', { setAt: NOW }), f, ctx)).toBe(true);
    expect(matches(climb('b', { setAt: null }), f, ctx)).toBe(false);
  });
});

describe('filterClimbs', () => {
  it('keeps the order', () => {
    const list = [climb('c', { gradeNumeric: 5 }), climb('a', { gradeNumeric: 1 }), climb('b', { gradeNumeric: 4 })];
    expect(ids(filterClimbs(list, withF({ gradeMin: 4 }), ctx))).toEqual(['c', 'b']);
  });
});

describe('activeCount', () => {
  it('counts each narrowing choice once, a range as one, order never', () => {
    expect(activeCount(NO_FILTER, true)).toBe(0);
    expect(activeCount(withF({ gradeMin: 1, gradeMax: 4, colors: ['a', 'b'], newOnly: true, tags: ['x'], order: 'grade' }), true)).toBe(4);
    expect(activeCount(withF({ gradeMax: 4 }), true)).toBe(1);
  });
  it('unsent counts only when signed in', () => {
    expect(activeCount(withF({ unsent: true }), false)).toBe(0);
    expect(activeCount(withF({ unsent: true }), true)).toBe(1);
  });
});

describe('orderRows', () => {
  const list = [climb('a', { gradeNumeric: 4, spatialIndex: 0 }), climb('n', { gradeNumeric: null, spatialIndex: 1 }), climb('b', { gradeNumeric: 2, spatialIndex: 3 }), climb('c', { gradeNumeric: 2, spatialIndex: 2 })];
  it('wall is by spatialIndex', () => expect(ids(orderRows(list, 'wall'))).toEqual(['a', 'n', 'c', 'b']));
  it('grade is ascending, nulls last, ties by spatialIndex', () => expect(ids(orderRows(list, 'grade'))).toEqual(['c', 'b', 'a', 'n']));
  it('does not change the input', () => { const copy = [...list]; orderRows(list, 'grade'); expect(list).toEqual(copy); });
});

describe('storage', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (initial: Record<string, string> = {}) => {
    const store = new Map(Object.entries(initial));
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    return store;
  };
  const KEY = 'vekt.climbFilter.sst';

  it('round-trips per gym', () => {
    const store = stub();
    const f = withF({ gradeMin: 2, gradeMax: 5, colors: ['Blue'], unsent: true, newOnly: true, tags: ['slab'], order: 'grade' });
    writeFilter('sst', f);
    expect(store.has(KEY)).toBe(true);
    expect(readFilter('sst')).toEqual(f);
    expect(readFilter('other')).toEqual(NO_FILTER);
  });
  it('writing NO_FILTER removes the key', () => {
    const store = stub();
    writeFilter('sst', withF({ newOnly: true }));
    writeFilter('sst', NO_FILTER);
    expect(store.has(KEY)).toBe(false);
  });
  it('corrupt JSON, non-objects and an old shape give NO_FILTER', () => {
    stub({ [KEY]: '{nope' });
    expect(readFilter('sst')).toEqual(NO_FILTER);
    stub({ [KEY]: '[1,2]' });
    expect(readFilter('sst')).toEqual(NO_FILTER);
    stub({ [KEY]: 'null' });
    expect(readFilter('sst')).toEqual(NO_FILTER);
    stub({ [KEY]: '{"colors":"blue"}' });
    expect(readFilter('sst')).toEqual(NO_FILTER);
  });
  it('falls back per field and drops unknown keys', () => {
    stub({ [KEY]: JSON.stringify({ gradeMin: 'x', gradeMax: 4, colors: ['Blue', 7], unsent: 'yes', newOnly: true, tags: 'a', order: 'sideways', extra: 1 }) });
    expect(readFilter('sst')).toEqual(withF({ gradeMax: 4, colors: ['Blue'], newOnly: true }));
  });
  it('swaps gradeMin > gradeMax', () => {
    stub({ [KEY]: JSON.stringify({ gradeMin: 6, gradeMax: 2 }) });
    expect(readFilter('sst')).toEqual(withF({ gradeMin: 2, gradeMax: 6 }));
  });
  it('a thrown localStorage never throws', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } });
    expect(readFilter('sst')).toEqual(NO_FILTER);
    expect(() => writeFilter('sst', withF({ newOnly: true }))).not.toThrow();
    expect(() => writeFilter('sst', NO_FILTER)).not.toThrow();
  });
  it('no localStorage at all gives NO_FILTER', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(readFilter('sst')).toEqual(NO_FILTER);
  });
});

describe('pruneFilter', () => {
  it('drops colours and tags no current climb has', () => {
    const list = [climb('a', { holdColor: RED, holdColor2: BLUE, tags: ['slab'] })];
    const f = withF({ colors: [holdName(BLUE), 'Nope'], tags: ['slab', 'gone'], gradeMin: 2, newOnly: true });
    expect(pruneFilter(f, list)).toEqual(withF({ colors: [holdName(BLUE)], tags: ['slab'], gradeMin: 2, newOnly: true }));
  });
});

describe('pruneFilter with features', () => {
  it('ignores feature climbs: a colour or tag only a feature has is dropped', () => {
    const list = [climb('a', { holdColor: RED }), climb('f', { isFeature: true, holdColor: BLUE, tags: ['slab'] })];
    const f = withF({ colors: [holdName(BLUE), holdName(RED)], tags: ['slab'] });
    expect(pruneFilter(f, list)).toEqual(withF({ colors: [holdName(RED)], tags: [] }));
  });
});

describe('shownIds and progressIds', () => {
  const list = [climb('a', { holdColor: BLUE }), climb('b', { holdColor: BLUE }), climb('c', { holdColor: BLUE }), climb('d', { holdColor: RED })];
  const f = withF({ colors: [holdName(BLUE)], unsent: true });
  const sent = new Set(['a', 'd']);
  it('signed out, a previous sign-in\'s sends never narrow anything', () => {
    expect([...shownIds(list, f, { signedIn: false, sent, now: NOW })!]).toEqual(['a', 'b', 'c']);
  });
  it('signed in, unsent drops the sent ones', () => {
    expect([...shownIds(list, f, { signedIn: true, sent, now: NOW })!]).toEqual(['b', 'c']);
  });
  it('is undefined when nothing narrows (unsent alone, signed out)', () => {
    expect(shownIds(list, withF({ unsent: true }), { signedIn: false, sent, now: NOW })).toBeUndefined();
  });
  it('progress ignores the Unsent choice but keeps the others', () => {
    expect([...progressIds(list, f, { signedIn: true, sent, now: NOW })!]).toEqual(['a', 'b', 'c']);
    expect(progressIds(list, withF({ unsent: true }), { signedIn: true, sent, now: NOW })).toBeUndefined();
  });
});

describe('keepListed', () => {
  const all = [climb('a'), climb('b'), climb('c')];
  it('adds kept climbs the filter dropped, in the wall\'s order', () => {
    expect(ids(keepListed([all[1]!], all, new Set(['a'])))).toEqual(['a', 'b']);
  });
  it('returns the shown list untouched when nothing is kept', () => {
    const shown = [all[1]!];
    expect(keepListed(shown, all, new Set())).toBe(shown);
  });
});

describe('cleared', () => {
  it('drops the narrowing choices and keeps the order', () => {
    expect(cleared(withF({ colors: ['Blue'], unsent: true, order: 'grade' }))).toEqual(withF({ order: 'grade' }));
  });
});
