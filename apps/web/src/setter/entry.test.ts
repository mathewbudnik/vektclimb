import { describe, expect, it } from 'vitest';
import type { SetterClimb } from '@vekt/shared';
import { editOf } from './api';
import { doneEdit, tagLabel } from './entry';

const climb: SetterClimb = {
  id: 'c1', setId: 's1', wallId: 'w1', colorId: 'col1', grade: 4, status: 1, setterIds: ['a', 'b'], tags: ['terrain-slab'],
  risk: 1, intensity: 2, complexity: 3, notes: 'keep', name: 'Pinch me', gem: true, benchmark: true, points: 300, pin: [1, 2],
  dateSet: 1_700_000_000_000, live: false, stripped: false, version: 7, claimedBy: 'a', stretch: 0, pos: 1,
};

describe('doneEdit', () => {
  it('takes the new spot and tags, and copies everything else from the climb', () => {
    const edit = doneEdit(climb, { pin: [5, 6], tags: ['holds-crimp', 'movement-dyno'] });
    expect(edit).toEqual({ ...editOf(climb), pin: [5, 6], tags: ['holds-crimp', 'movement-dyno'], status: 5 });
    expect(edit.version).toBe(7);
  });
  it('makes a not-yet-complete climb Complete (5)', () => {
    expect(doneEdit({ ...climb, status: 1 }, { pin: null, tags: [] }).status).toBe(5);
  });
  it('leaves a climb already past Complete where it is', () => {
    expect(doneEdit({ ...climb, status: 6 }, { pin: null, tags: [] }).status).toBe(6);
    expect(doneEdit({ ...climb, status: 5 }, { pin: null, tags: [] }).status).toBe(5);
  });
  it('allows no spot at all', () => {
    expect(doneEdit(climb, { pin: null, tags: [] }).pin).toBeNull();
  });
});

describe('tagLabel', () => {
  it('drops the strand prefix', () => {
    expect(tagLabel('holds-crimp')).toBe('crimp');
    expect(tagLabel('movement-drop-knee')).toBe('drop knee');
  });
});
