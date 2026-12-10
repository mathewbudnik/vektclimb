import { SETTER_TAGS } from '@vekt/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BROWSE } from './browseFilter';
import { forgetVisits, rememberVisit, showSetter, startVisit } from './browseSession';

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
