import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import { latestGate, nextBody, optimisticMine, saveErrorFor, spreadLine, spreadRows, starsLine, SHOWS_ONCE } from './rating';

describe('starsLine', () => {
  it('is null before the viewer has rated', () => expect(starsLine(null)).toBeNull());
  it('shows the average once 3 others have voted, with no count', () => {
    expect(starsLine({ average: 4.24, othersNeeded: 0 })).toBe('Average 4.2');
    expect(starsLine({ average: 5, othersNeeded: 0 })).toBe('Average 5.0');
  });
  it('says when it shows, never how many are in', () => {
    expect(SHOWS_ONCE).toBe('Shows once 3 other climbers have voted');
    expect(starsLine({ average: null, othersNeeded: 2 })).toBe(SHOWS_ONCE);
    expect(starsLine({ average: null, othersNeeded: 1 })).toBe(SHOWS_ONCE);
  });
});

describe('spreadRows and spreadLine', () => {
  it('scales bars to the largest count', () => {
    const rows = spreadRows({ othersNeeded: 0, softer: 2, asSet: 4, harder: 2 });
    expect(rows?.map((r) => [r.label, r.count, r.pct])).toEqual([['Softer', 2, 50], ['As set', 4, 100], ['Harder', 2, 50]]);
  });
  it('is null while hidden, with the shows-once line instead', () => {
    const g = { othersNeeded: 2, softer: null, asSet: null, harder: null };
    expect(spreadRows(g)).toBeNull();
    expect(spreadLine(g)).toBe(SHOWS_ONCE);
    expect(spreadLine(null)).toBeNull();
    expect(spreadRows(null)).toBeNull();
  });
  it('titles the rows once shown, and survives all zeros', () => {
    const g = { othersNeeded: 0, softer: 0, asSet: 0, harder: 0 };
    expect(spreadLine(g)).toBe("Climbers' votes");
    expect(spreadRows(g)?.every((r) => r.pct === 0)).toBe(true);
  });
});

describe('nextBody: a tap sends only the part that changed', () => {
  const mine = { stars: 4, gradeVote: 1 };
  it('sends the tapped part alone', () => {
    expect(nextBody(null, { stars: 3 })).toEqual({ stars: 3 });
    expect(nextBody(mine, { stars: 2 })).toEqual({ stars: 2 });
    expect(nextBody(mine, { gradeVote: -1 })).toEqual({ gradeVote: -1 });
  });
  it('clears a part when the saved one is tapped again', () => {
    expect(nextBody(mine, { stars: 4 })).toEqual({ stars: null });
    expect(nextBody(mine, { gradeVote: 1 })).toEqual({ gradeVote: null });
    expect(nextBody({ stars: null, gradeVote: 0 }, { gradeVote: 0 })).toEqual({ gradeVote: null });
  });
});

describe('optimisticMine', () => {
  it('is null when both parts end empty', () => {
    expect(optimisticMine(null, { stars: null })).toBeNull();
    expect(optimisticMine({ stars: 3, gradeVote: null }, { stars: null })).toBeNull();
  });
  it('merges the changed part over what is saved', () => {
    expect(optimisticMine({ stars: 3, gradeVote: 1 }, { stars: 5 })).toEqual({ stars: 5, gradeVote: 1 });
    expect(optimisticMine(null, { gradeVote: 0 })).toEqual({ stars: null, gradeVote: 0 });
  });
});

describe('latestGate: only the newest request may write', () => {
  it('says only the last id is latest', () => {
    const gate = latestGate();
    const a = gate.next();
    const b = gate.next();
    expect(gate.isLatest(a)).toBe(false);
    expect(gate.isLatest(b)).toBe(true);
  });
});

describe('saveErrorFor', () => {
  it('names the reason by status', () => {
    expect(saveErrorFor(new ApiError(409, 'grade_hidden'))).toBe("Grades aren't open for voting on this climb yet.");
    expect(saveErrorFor(new ApiError(403, 'no_send'))).toBe('You need a send of this climb to rate it.');
    expect(saveErrorFor(new ApiError(429, 'rate_limited'))).toBe('Too many changes. Try again in a little while.');
  });
  it('keeps the connection line for a network error or anything else', () => {
    const line = "Couldn't save. Check your connection and try again.";
    expect(saveErrorFor(new TypeError('Failed to fetch'))).toBe(line);
    expect(saveErrorFor(new ApiError(500, 'boom'))).toBe(line);
  });
});
