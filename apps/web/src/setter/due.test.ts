import { describe, expect, it } from 'vitest';
import { dueLabel } from './due';

const wall = (over: Partial<{ daysLeft: number | null; ageDays: number | null; rotationWeeks: number; limitWeeks: number; setDate: number | null }>) => ({
  id: 'w',
  name: 'W',
  setDate: 1 as number | null,
  ageDays: 3 as number | null,
  rotationWeeks: 8,
  ownRotation: null,
  stretchSize: 1,
  daysLeft: 20 as number | null,
  climbs: 4,
  pendingDate: null,
  ...over,
});

// On an 8-week wall a set `age` days old has 56 - age days left.
const aged = (age: number) => wall({ ageDays: age, daysLeft: 56 - age });

describe('dueLabel', () => {
  it('nothing up: no colour', () => expect(dueLabel(wall({ setDate: null, ageDays: null, daysLeft: null }))).toEqual({ text: 'Nothing up', tone: 'none' }));
  it('no rotation', () => expect(dueLabel(wall({ rotationWeeks: 0, daysLeft: null }))).toEqual({ text: 'No rotation', tone: 'none' }));
  it('muted while under half the rotation', () => {
    expect(dueLabel(aged(3))).toEqual({ text: '53 days left', tone: 'ok' });
    expect(dueLabel(aged(27))).toEqual({ text: '29 days left', tone: 'ok' });
  });
  it('bold from half the rotation (the chip is orange)', () => {
    expect(dueLabel(aged(28))).toEqual({ text: '28 days left', tone: 'soon' });
    expect(dueLabel(aged(55))).toEqual({ text: '1 day left', tone: 'soon' });
  });
  it('red from the rotation', () => {
    expect(dueLabel(aged(56))).toEqual({ text: 'Due today', tone: 'over' });
    expect(dueLabel(aged(57))).toEqual({ text: '1 day over', tone: 'over' });
    expect(dueLabel(aged(65))).toEqual({ text: '9 days over', tone: 'over' });
  });
  it('a rope wall stays orange past its aim and turns red at its limit', () => {
    const rope = (age: number) => wall({ ageDays: age, rotationWeeks: 12, limitWeeks: 16, daysLeft: 84 - age });
    expect(dueLabel(rope(90))).toEqual({ text: '6 days over', tone: 'soon' });
    expect(dueLabel(rope(112))).toEqual({ text: '28 days over', tone: 'over' });
  });
});
