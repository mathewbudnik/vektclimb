import { describe, expect, it } from 'vitest';
import type { GymClimb } from '@vekt/shared';
import { twinNumbers } from './twins';

const climb = (id: string, grade: string, holdColor: string, holdColor2: string | null = null): GymClimb => ({
  id, wallId: 'w', setId: 's', grade, gradeNumeric: 2, holdColor, holdColor2, spatialIndex: 0, isFeature: false, faName: null, setAt: null, tags: [],
});

describe('twinNumbers', () => {
  it('numbers only the climbs that share grade and holds, by pin position', () => {
    const got = twinNumbers([
      climb('a', 'V2', '#7f0f7e'),
      climb('b', 'V3', '#7f0f7e'),
      climb('c', 'V2', '#7F0F7E'),
      climb('d', 'V2', '#ffd400'),
      climb('e', 'V2', '#7f0f7e'),
    ]);
    expect([...got]).toEqual([['a', 1], ['c', 3], ['e', 5]]);
  });
  it('a second hold colour makes a different climb', () => {
    expect(twinNumbers([climb('a', 'V2', '#7f0f7e', '#ffffff'), climb('b', 'V2', '#7f0f7e')]).size).toBe(0);
  });
});
