import { describe, expect, it } from 'vitest';
import type { SetterClimb } from '@vekt/shared';
import { SetterError } from './api';
import { joinNames, listed, notSetLine, setEditBody, setTitle, setEditMessage, statusChoices, statusMessage, wallBack } from './wallList';

const climb = (id: string, status: number) => ({ id, status }) as SetterClimb;

describe('statusChoices', () => {
  it('offers Not set and Complete', () => {
    expect(statusChoices(1).map((c) => c.name)).toEqual(['Not set', 'Complete']);
    expect(statusChoices(5).map((c) => c.status)).toEqual([1, 5]);
  });
  it('keeps an older status the climb already has, in order, under its old name', () => {
    expect(statusChoices(3).map((c) => [c.status, c.name])).toEqual([[1, 'Not set'], [3, 'Status 3'], [5, 'Complete']]);
    expect(statusChoices(7).map((c) => c.name)).toEqual(['Not set', 'Complete', 'Cut short']);
  });
});

describe('listed', () => {
  const all = [climb('a', 1), climb('b', 5), climb('c', 7), climb('d', 3)];
  it('hides status 5 and up', () => expect(listed(all, true).map((c) => c.id)).toEqual(['a', 'd']));
  it('shows everything otherwise', () => expect(listed(all, false)).toHaveLength(4));
});

describe('setEditBody', () => {
  const pending = { name: 'Old', notes: null, status: 'pending' as const };
  it('trims, turns blank notes into null and leaves the date out when it did not move', () => {
    expect(setEditBody(pending, { name: ' New ', notes: '  ', date: '2026-12-08', was: '2026-12-08' })).toEqual({ name: 'New', notes: null });
  });
  it('sends the date of a pending set when it moved', () => {
    expect(setEditBody(pending, { name: 'Old', notes: 'Hi', date: '2026-12-09', was: '2026-12-08' })).toEqual({ name: 'Old', notes: 'Hi', setDate: '2026-12-09' });
  });
  it('never sends a date for a set that is up', () => {
    expect(setEditBody({ ...pending, status: 'current' }, { name: 'Old', notes: '', date: '2026-12-09', was: '2026-12-08' })).toEqual({ name: 'Old', notes: null });
  });
});

describe('messages', () => {
  it('names the set edit refusals', () => {
    expect(setEditMessage(new SetterError(409, 'not_pending'))).toBe('That set is already up; its date can’t change.');
    expect(setEditMessage(new Error('x'))).toBe('That didn’t save. Try again.');
  });
  it('names the status refusals', () => {
    expect(statusMessage(new SetterError(409, 'stale'))).toBe('Someone else changed this climb. Here’s the latest.');
    expect(statusMessage(new SetterError(403, 'not_yours', [], 'Zachary'))).toBe('This one is Zachary’s.');
    expect(statusMessage(new SetterError(500, 'boom'))).toBe('That didn’t save. Try again.');
  });
});

describe('wording helpers', () => {
  it('joins names with commas and a final and', () => {
    expect(joinNames(['Sam'])).toBe('Sam');
    expect(joinNames(['Sam', 'Jo'])).toBe('Sam and Jo');
    expect(joinNames(['Sam', 'Jo', 'Zac'])).toBe('Sam, Jo and Zac');
  });
  it('says why a set can’t go up yet: what its climbs still need, nothing once each has a grade and a color', () => {
    const c = (grade: number | null, colorId: string | null) => ({ grade, colorId });
    expect(notSetLine([c(3, 'r'), c(4, 'b')])).toBeNull();
    expect(notSetLine([])).toBeNull();
    expect(notSetLine([c(3, 'r'), c(null, 'b')])).toBe('1 climb needs a grade');
    expect(notSetLine([c(3, null), c(4, null)])).toBe('2 climbs need a color');
    expect(notSetLine([c(null, null), c(4, 'r')])).toBe('1 climb left to set');
    expect(notSetLine([c(null, 'r'), c(4, null)])).toBe('2 climbs left to set');
  });
  it('drops the date the worker puts on a set name', () => {
    expect(setTitle('Wave Wall 4 2026-12-14')).toBe('Wave Wall 4');
    expect(setTitle('Spring refresh')).toBe('Spring refresh');
  });
});

describe('wallBack', () => {
  it('goes back to the planned set a planned climb came from', () => {
    expect(wallBack('sst', 'w1', 's2', 's2')).toEqual({ to: '/setter/sst/wall/w1', search: { set: 's2' } });
  });
  it('goes to the wall as it opens for a climb in the set that is up', () => {
    expect(wallBack('sst', 'w1', 's1', 's2')).toEqual({ to: '/setter/sst/wall/w1' });
    expect(wallBack('sst', 'w1', 's1', undefined)).toEqual({ to: '/setter/sst/wall/w1' });
  });
});
