import { describe, expect, it } from 'vitest';
import { nextBody, optimisticMine, spreadLine, spreadRows, starsLine } from './rating';

describe('starsLine', () => {
  it('is null before the viewer has rated', () => expect(starsLine(null)).toBeNull());
  it('shows the average from 3 votes', () => {
    expect(starsLine({ votes: 7, average: 4.24 })).toBe('Average 4.2 from 7 climbers');
    expect(starsLine({ votes: 3, average: 5 })).toBe('Average 5.0 from 3 climbers');
  });
  it('counts below 3', () => {
    expect(starsLine({ votes: 2, average: null })).toBe('2 of 3 votes in');
    expect(starsLine({ votes: 1, average: null })).toBe('1 of 3 votes in');
  });
});

describe('spreadRows and spreadLine', () => {
  it('scales bars to the largest count', () => {
    const rows = spreadRows({ votes: 8, softer: 2, asSet: 4, harder: 2 });
    expect(rows?.map((r) => [r.label, r.count, r.pct])).toEqual([['Softer', 2, 50], ['As set', 4, 100], ['Harder', 2, 50]]);
  });
  it('is null while hidden, with the count line instead', () => {
    const g = { votes: 2, softer: null, asSet: null, harder: null };
    expect(spreadRows(g)).toBeNull();
    expect(spreadLine(g)).toBe('2 of 3 votes in');
    expect(spreadLine(null)).toBeNull();
    expect(spreadRows(null)).toBeNull();
  });
  it('titles the rows once shown, and survives all zeros', () => {
    const g = { votes: 3, softer: 0, asSet: 0, harder: 0 };
    expect(spreadLine(g)).toBe("Climbers' votes");
    expect(spreadRows(g)?.every((r) => r.pct === 0)).toBe(true);
  });
});

describe('nextBody', () => {
  const mine = { stars: 4, gradeVote: 1 };
  it('sets a part and keeps the other', () => {
    expect(nextBody(null, { stars: 3 })).toEqual({ stars: 3, gradeVote: null });
    expect(nextBody(mine, { stars: 2 })).toEqual({ stars: 2, gradeVote: 1 });
    expect(nextBody(mine, { gradeVote: -1 })).toEqual({ stars: 4, gradeVote: -1 });
  });
  it('clears a part when the saved one is tapped again', () => {
    expect(nextBody(mine, { stars: 4 })).toEqual({ stars: null, gradeVote: 1 });
    expect(nextBody(mine, { gradeVote: 1 })).toEqual({ stars: 4, gradeVote: null });
    expect(nextBody({ stars: null, gradeVote: 0 }, { gradeVote: 0 })).toEqual({ stars: null, gradeVote: null });
  });
  it('treats a 0 vote as a value, not empty', () => expect(nextBody({ stars: null, gradeVote: 0 }, { gradeVote: 0 }).gradeVote).toBeNull());
});

describe('optimisticMine', () => {
  it('is null when both parts are empty', () => expect(optimisticMine({ stars: null, gradeVote: null })).toBeNull());
  it('keeps what was chosen', () => expect(optimisticMine({ stars: 2, gradeVote: null })).toEqual({ stars: 2, gradeVote: null }));
});
