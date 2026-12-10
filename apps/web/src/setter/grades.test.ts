import { describe, expect, it } from 'vitest';
import { ROPE_GRADES } from '@vekt/shared';
import { GRADES, climbName, gradeLabel, gradesFor } from './grades';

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

describe('rope walls', () => {
  it('labels route grades on the 5.x scale', () => {
    expect(gradeLabel(8, 'rope')).toBe('5.10b');
    expect(gradeLabel(null, 'rope')).toBe('5.?');
  });
  it('lists 5.Intro to 5.14d for a rope wall and V0 to V17 for a boulder wall', () => {
    expect(gradesFor('rope').map((g) => gradeLabel(g, 'rope'))).toEqual([...ROPE_GRADES]);
    expect(gradesFor('boulder')).toEqual(GRADES);
  });
});

describe('climbName', () => {
  const colors = new Map([['red', { name: 'Red' }]]);
  it('names a climb by colour, grade and wall, the colour as the colour list has it', () => {
    expect(climbName({ colorId: 'red', grade: 4 }, colors, 'boulder', 'Hummingbird 7')).toBe('Red V4 on Hummingbird 7');
  });
  it('leaves out a colour it doesn’t know', () => {
    expect(climbName({ colorId: null, grade: 4 }, colors, 'boulder', 'Hummingbird 7')).toBe('V4 on Hummingbird 7');
    expect(climbName({ colorId: 'gone', grade: 4 }, colors, 'boulder', 'Hummingbird 7')).toBe('V4 on Hummingbird 7');
  });
});
