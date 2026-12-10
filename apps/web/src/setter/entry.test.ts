import { describe, expect, it } from 'vitest';
import type { SetterClimb } from '@vekt/shared';
import { editOf } from './api';
import { afterSwap, doneEdit, heldBy, isDirty, spotOf, statusEdit, tagNotice } from './entry';
import { tagName } from './tags';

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
    expect(doneEdit({ ...climb, status: 7 }, { pin: null, tags: [] }).status).toBe(7);
    expect(doneEdit({ ...climb, status: 5 }, { pin: null, tags: [] }).status).toBe(5);
  });
  it('done keeps the computed spot', () => {
    // nothing tapped in the sheet: Done sends the spot the climb has, the one the app worked out
    expect(doneEdit(climb, { pin: spotOf(climb, null), tags: climb.tags }).pin).toEqual([1, 2]);
    // moved left or right while the sheet was open: the climb re-read carries its new spot, and that is what goes
    const moved = { ...climb, pos: 2, pin: [8, 2] as [number, number], version: 8 };
    expect(doneEdit(moved, { pin: spotOf(moved, null), tags: moved.tags }).pin).toEqual([8, 2]);
    // a tap in the sheet (under More) wins
    expect(doneEdit(moved, { pin: spotOf(moved, [5, 6]), tags: moved.tags }).pin).toEqual([5, 6]);
    expect(isDirty(moved, { pin: spotOf(moved, null), tags: moved.tags, more: {} })).toBe(false);
  });
  it('allows no spot at all', () => {
    expect(doneEdit(climb, { pin: null, tags: [] }).pin).toBeNull();
  });
  it('puts the finisher on a climb nobody is named on, and leaves named setters as they are', () => {
    expect(doneEdit({ ...climb, setterIds: [] }, { pin: null, tags: [] }, 'me').setterIds).toEqual(['me']);
    expect(doneEdit(climb, { pin: null, tags: [] }, 'me').setterIds).toEqual(['a', 'b']);
    expect(doneEdit({ ...climb, setterIds: [] }, { pin: null, tags: [] }, undefined).setterIds).toEqual([]);
  });
});

describe('a skill id the tag list lacks', () => {
  it('drops the strand prefix', () => {
    expect(tagName([], 'holds-crimp')).toBe('crimp');
    expect(tagName([], 'movement-drop-knee')).toBe('drop knee');
  });
});

describe('heldBy', () => {
  const base = { claimedBy: 'jo', pending: true, myId: 'sam', admin: false };
  it('names the holder when a setter opens someone else\'s slot in a pending set', () => expect(heldBy(base)).toBe('jo'));
  it('lets the holder, an admin, a free slot and a live set through', () => {
    expect(heldBy({ ...base, myId: 'jo' })).toBeNull();
    expect(heldBy({ ...base, admin: true })).toBeNull();
    expect(heldBy({ ...base, claimedBy: null })).toBeNull();
    expect(heldBy({ ...base, pending: false })).toBeNull();
  });
});

describe('isDirty', () => {
  const now = { pin: climb.pin, tags: [...climb.tags], more: {} };
  it('is false until something changes', () => expect(isDirty(climb, now)).toBe(false));
  it('sees a new spot, a tag change or a More edit', () => {
    expect(isDirty(climb, { ...now, pin: [9, 9] })).toBe(true);
    expect(isDirty(climb, { ...now, tags: ['holds-jug'] })).toBe(true);
    expect(isDirty(climb, { ...now, more: { notes: 'x' } })).toBe(true);
  });
});

describe('tagNotice', () => {
  it('counts what was tagged', () => expect(tagNotice({ changed: ['a', 'b'], skipped: [] })).toBe('2 tagged.'));
  it('names each skip reason', () => {
    expect(tagNotice({ changed: ['a', 'b'], skipped: [{ reason: 'not_yours' }, { reason: 'stale' }, { reason: 'not_found' }] })).toBe(
      '2 tagged. 1 skipped: they’re someone else’s. 1 changed while you were tagging: try those again. 1 couldn’t be found.',
    );
  });
  it('leaves out the tagged part when nothing was tagged', () => expect(tagNotice({ changed: [], skipped: [{ reason: 'not_yours' }] })).toBe('1 skipped: they’re someone else’s.'));
  it('calls an unknown reason a skip', () => expect(tagNotice({ changed: [], skipped: [{ reason: 'odd' }] })).toBe('1 skipped.'));
  it('says so when nothing changed and nothing was skipped', () => expect(tagNotice({ changed: [], skipped: [] })).toBe('Those already had it.'));
});

describe('statusEdit', () => {
  const nobody = { ...climb, setterIds: [] };
  it('names the finisher on Complete when nobody is on the climb, as Done does', () => {
    expect(statusEdit(nobody, 5, 'me')).toMatchObject({ status: 5, setterIds: ['me'], version: 7 });
  });
  it('leaves the setters alone when there are some, or for any other status', () => {
    expect(statusEdit(climb, 5, 'me').setterIds).toEqual(['a', 'b']);
    expect(statusEdit(nobody, 6, 'me').setterIds).toEqual([]);
    expect(statusEdit(nobody, 5).setterIds).toEqual([]);
  });
});

describe('afterSwap', () => {
  it('keeps the unsaved rows, so the sheet stays dirty and Done still saves them', () => {
    const more = { notes: 'left start is low', risk: 2 };
    expect(afterSwap(more)).toEqual(more);
    // The swap gave the climb a new grade and version; the unsaved note rides on top of them.
    const swapped = { ...climb, grade: 6, version: 8 };
    expect(isDirty(swapped, { pin: swapped.pin, tags: swapped.tags, more: afterSwap(more) })).toBe(true);
    expect({ ...swapped, ...afterSwap(more) }).toMatchObject({ grade: 6, version: 8, notes: 'left start is low', risk: 2 });
  });
  it('drops an unsaved colour or grade, which would hide the pair the swap just set', () => {
    expect(afterSwap({ grade: 4, colorId: 'col1', notes: 'x' })).toEqual({ notes: 'x' });
  });
});
