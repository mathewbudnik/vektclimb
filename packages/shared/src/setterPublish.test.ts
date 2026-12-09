import { describe, expect, it } from 'vitest';
import { OFFERED_STATUSES, STATUS_NAMES } from './setter';
import { problemsText, publishCheck } from './setterPublish';

const ready = { status: 5, grade: 4, colorId: 'orange', pin: [10, 20] as [number, number] };

describe('statuses', () => {
  it('offered statuses are Not set and Complete', () => {
    expect(OFFERED_STATUSES.map((s) => STATUS_NAMES[s])).toEqual(['Not set', 'Complete']);
  });
});

describe('publishCheck', () => {
  it('passes a Complete climb with a grade, a colour and a spot', () => expect(publishCheck(ready)).toEqual([]));
  it('names a climb that is not Complete', () => expect(publishCheck({ ...ready, status: 1 })).toEqual(['not_complete']));
  it('counts an older finished status (checked off) as Complete', () => expect(publishCheck({ ...ready, status: 6 })).toEqual([]));
  it('names a missing grade', () => expect(publishCheck({ ...ready, grade: null })).toEqual(['no_grade']));
  it('names a missing colour', () => expect(publishCheck({ ...ready, colorId: null })).toEqual(['no_colour']));
  it('names a missing spot', () => expect(publishCheck({ ...ready, pin: null })).toEqual(['no_spot']));
  it('lists every problem, in a fixed order', () => {
    expect(publishCheck({ status: 1, grade: null, colorId: null, pin: null })).toEqual(['not_complete', 'no_grade', 'no_colour', 'no_spot']);
  });
  it('a retired colour is still a colour', () => expect(publishCheck({ ...ready, colorRetired: true })).toEqual([]));
  it('style is not required', () => expect(publishCheck({ ...ready, ...{ tags: [] } })).toEqual([]));
});

describe('problemsText', () => {
  it('reads as the crew would say it', () => {
    expect(problemsText(['not_complete'])).toBe('not Complete');
    expect(problemsText(['no_grade', 'no_spot'])).toBe('no grade, no spot');
  });
});
