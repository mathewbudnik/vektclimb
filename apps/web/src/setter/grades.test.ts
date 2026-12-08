import { describe, expect, it } from 'vitest';
import { GRADES, gradeLabel } from './grades';

describe('gradeLabel', () => {
  it('shows V? for no grade and V{n} otherwise', () => {
    expect(gradeLabel(null)).toBe('V?');
    expect(gradeLabel(4)).toBe('V4');
  });
  it('lists V0 to V17', () => {
    expect(GRADES[0]).toBe(0);
    expect(GRADES.at(-1)).toBe(17);
  });
});
