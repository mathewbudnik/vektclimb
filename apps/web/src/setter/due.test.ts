import { describe, expect, it } from 'vitest';
import { dueLabel } from './due';

const wall = (over: Partial<{ daysLeft: number | null; rotationWeeks: number; setDate: number | null }>) => ({
  id: 'w',
  name: 'W',
  setDate: 1 as number | null,
  ageDays: 3,
  rotationWeeks: 8,
  ownRotation: null,
  stretchSize: 1,
  daysLeft: 20 as number | null,
  climbs: 4,
  pendingDate: null,
  ...over,
});

describe('dueLabel', () => {
  it('nothing up', () => expect(dueLabel(wall({ setDate: null, daysLeft: null }))).toEqual({ text: 'Nothing up', tone: 'over' }));
  it('no rotation', () => expect(dueLabel(wall({ rotationWeeks: 0, daysLeft: null }))).toEqual({ text: 'No rotation', tone: 'none' }));
  it('over', () => expect(dueLabel(wall({ daysLeft: -9 }))).toEqual({ text: '9 days over', tone: 'over' }));
  it('one day over', () => expect(dueLabel(wall({ daysLeft: -1 }))).toEqual({ text: '1 day over', tone: 'over' }));
  it('due today and soon', () => {
    expect(dueLabel(wall({ daysLeft: 0 }))).toEqual({ text: 'Due today', tone: 'soon' });
    expect(dueLabel(wall({ daysLeft: 7 }))).toEqual({ text: '7 days left', tone: 'soon' });
  });
  it('ok', () => expect(dueLabel(wall({ daysLeft: 12 }))).toEqual({ text: '12 days left', tone: 'ok' }));
});
