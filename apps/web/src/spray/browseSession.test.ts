import { SETTER_TAGS } from '@vekt/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BROWSE } from './browseFilter';
import { forgetVisits, rememberSpot, rememberVisit, showList, showSetter, spotOf, startVisit } from './browseSession';

const known = { presets: null, tags: SETTER_TAGS };

beforeEach(() => {
  forgetVisits();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
});

describe('browse visits', () => {
  it('starts from the remembered filters when the wall was not seen this session', () => {
    expect(startVisit('w1', known)).toEqual({ state: DEFAULT_BROWSE, setterName: null });
  });
  it('gives back what the list had when the page is opened again, search and setter included', () => {
    const state = { ...DEFAULT_BROWSE, q: 'crimp', setter: 'u9' };
    rememberVisit('w1', state, 'Sam');
    expect(startVisit('w1', known)).toEqual({ state, setterName: 'Sam' });
    expect(startVisit('w2', known).state).toEqual(DEFAULT_BROWSE);
  });
  it('showSetter puts the setter on the list for the wall, with the other filters cleared and the sort kept', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, sort: 'hard', view: 'mine', gmin: 3, vq: false, q: 'x' }, null);
    showSetter('w1', { id: 'u9', name: 'Sam' }, known);
    expect(startVisit('w1', known)).toEqual({ state: { ...DEFAULT_BROWSE, sort: 'hard', setter: 'u9' }, setterName: 'Sam' });
  });
  it('showSetter works for a wall not visited yet', () => {
    showSetter('w3', { id: 'u2', name: 'Kim' }, known);
    expect(startVisit('w3', known)).toEqual({ state: { ...DEFAULT_BROWSE, setter: 'u2' }, setterName: 'Kim' });
  });
});

describe('showList (S7)', () => {
  const L = '00000000-0000-4000-8000-000000000001';
  it('puts one list on the wall, with the other filters cleared and the sort kept', () => {
    rememberVisit('w1', { ...DEFAULT_BROWSE, sort: 'hard', view: 'mine', gmin: 3, vq: false, q: 'x', bench: true }, null);
    showList('w1', { inList: L }, known);
    expect(startVisit('w1', known)).toEqual({ state: { ...DEFAULT_BROWSE, sort: 'hard', inList: L }, setterName: null });
  });
  it('puts Saved on the wall', () => {
    showList('w2', 'saved', known);
    expect(startVisit('w2', known).state).toEqual({ ...DEFAULT_BROWSE, saved: true });
  });
  it('a new photo does not drop the list', () => {
    showList('w1', { inList: L }, known);
    rememberVisit('w1', startVisit('w1', known).state, null, 'p1');
    expect(startVisit('w1', known, undefined, 'p2').state.inList).toBe(L);
  });
});

describe('where the wall sheet was left', () => {
  it('gives back the height and the scroll the sheet had, for this session only', () => {
    expect(spotOf('w1')).toBeUndefined();
    rememberSpot('w1', { detent: 'full', top: 1840 });
    expect(spotOf('w1')).toEqual({ detent: 'full', top: 1840 });
    expect(spotOf('w2')).toBeUndefined();
    forgetVisits();
    expect(spotOf('w1')).toBeUndefined();
  });
  it('a new list for the wall (More by, a list) starts at the top', () => {
    rememberSpot('w1', { detent: 'full', top: 900 });
    showSetter('w1', { id: 'u9', name: 'Sam' }, known);
    expect(spotOf('w1')).toBeUndefined();
    rememberSpot('w1', { detent: 'full', top: 900 });
    showList('w1', 'saved', known);
    expect(spotOf('w1')).toBeUndefined();
  });
});
