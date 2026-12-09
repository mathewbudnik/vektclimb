import { describe, expect, it } from 'vitest';
import { ageLabel } from './due';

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

describe('ageLabel', () => {
  it('nothing up', () => expect(ageLabel(wall({ setDate: null, ageDays: null, daysLeft: null }))).toEqual({ text: 'Nothing up', tone: 'muted' }));
  it('a slow wall says its age and that it has no rotation', () => expect(ageLabel(wall({ rotationWeeks: 0, ageDays: 70, daysLeft: null }))).toEqual({ text: '10 weeks up, no rotation', tone: 'muted' }));
  it('says how long the set has been up, muted while fresh', () => {
    expect(ageLabel(wall({ ageDays: 3 }))).toEqual({ text: '3 days up', tone: 'muted' });
    expect(ageLabel(wall({ ageDays: 27 }))).toEqual({ text: '3 weeks up', tone: 'muted' });
  });
  it('bold once the age colour shows', () => {
    expect(ageLabel(wall({ ageDays: 28 }))).toEqual({ text: '4 weeks up', tone: 'strong' });
    expect(ageLabel(wall({ ageDays: 65 }))).toEqual({ text: '9 weeks up', tone: 'strong' });
  });
  it('never words a deadline', () => {
    for (const ageDays of [0, 30, 56, 57, 120]) expect(ageLabel(wall({ ageDays })).text).not.toMatch(/due|over|left|late/i);
  });
});
