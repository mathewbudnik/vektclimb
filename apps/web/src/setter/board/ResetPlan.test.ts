// Reset plan's words and menu rows: what a setter is told before anything goes.
import { describe, expect, it } from 'vitest';
import type { ResetWall } from '@vekt/shared';
import { SetterError } from '../api';
import { leftOver, leftOverRows, namesOf, notAllowed, resetAsk, resetRefusal, resetRows } from './ResetPlan';

const wall = (wallId: string, name: string, over: Partial<ResetWall> = {}): ResetWall => ({
  wallId, name, setId: `p-${wallId}`, date: '2026-12-18', boulders: 0, sections: 0, holders: [], up: 12, restore: null, inPlastic: false, allowed: true, ...over,
});
const h7 = wall('a', 'Hummingbird 7', { up: 0, restore: { setId: 's7', climbs: 11 }, boulders: 5, sections: 1, holders: ['Sam'] });
const h8 = wall('b', 'Hummingbird 8', { up: 0, restore: { setId: 's8', climbs: 12 }, boulders: 7, sections: 2, holders: ['Pat', 'Sam'] });

describe('the names', () => {
  it('walls of one structure share its name', () => {
    expect(namesOf(['Hummingbird 7'])).toBe('Hummingbird 7');
    expect(namesOf(['Hummingbird 7', 'Hummingbird 8'])).toBe('Hummingbird 7 and 8');
    expect(namesOf(['Hummingbird 7', 'Hummingbird 8', 'Hummingbird 9'])).toBe('Hummingbird 7, 8 and 9');
    expect(namesOf(['Hummingbird 7', 'Comp Wall 13', 'Cave'])).toBe('Hummingbird 7, Comp Wall 13 and Cave');
  });
});

describe('the question', () => {
  it('bare walls: the old climbs go back up, with the real numbers and who is told', () => {
    expect(resetAsk([h7, h8])).toBe(
      'Reset the plan for Hummingbird 7 and 8?\n\nHummingbird 7 and 8 go back to their old climbs: 23 go back up. 12 placed boulders are removed. Pat and Sam are told.\n\nClimbers keep their sends. XP paid when the old climbs came down is taken back, and paid when the set really ends.',
    );
  });

  it('an untouched plan with its climbs still up loses only the plan', () => {
    expect(resetAsk([wall('a', 'Comp Wall 13')])).toBe('Reset the plan for Comp Wall 13?\n\nThe 12 climbs up now stay up. No boulders have been placed.');
  });

  it('a section held with nothing placed, one boulder, and a plan already sent to Plastic', () => {
    expect(resetAsk([wall('a', 'Arch 1', { sections: 1, holders: ['Sam'], up: 1 })])).toContain('The 1 climb up now stays up. No boulders have been placed, but a section is taken. Sam is told.');
    expect(resetAsk([wall('a', 'Arch 1', { boulders: 1, sections: 1, inPlastic: true })])).toContain('1 placed boulder is removed. The plan was already sent to Plastic, and that copy stays there.');
  });

  it('a bare wall whose plan is already gone asks about the climbs, not a plan', () => {
    expect(resetAsk([{ ...h7, setId: null, date: null, boulders: 0, sections: 0, holders: [] }])).toBe(
      'Put the old climbs back on Hummingbird 7?\n\n11 go back up.\n\nClimbers keep their sends. XP paid when the old climbs came down is taken back, and paid when the set really ends.',
    );
  });

  it('a plan on a bare wall with nothing to bring back says so', () => {
    expect(resetAsk([wall('a', 'Arch 1', { up: 0 })])).toBe('Reset the plan for Arch 1?\n\nArch 1 has no climbs up and stays that way. No boulders have been placed.');
  });

  it('never says due or overdue', () => {
    expect(resetAsk([h7, h8, wall('c', 'Cave')])).not.toMatch(/due/i);
  });
});

describe('the refusals', () => {
  it('says why a setter may not, and who holds what', () => {
    const held = wall('a', 'Hummingbird 7', { allowed: false, boulders: 2, holders: ['Sam'] });
    expect(notAllowed([held])).toBe('Sam holds part of Hummingbird 7, so a head setter has to reset it.');
    expect(notAllowed([{ ...h7, allowed: false, holders: [] }])).toBe('Hummingbird 7 has no climbs up, so a head setter has to put the old ones back.');
  });

  it('a wall that moved on is told plainly', () => {
    expect(resetRefusal(new SetterError(409, 'published'))).toMatch(/new set is already up/);
    expect(resetRefusal(new SetterError(409, 'publishing'))).toMatch(/being published/);
    expect(resetRefusal(new SetterError(409, 'changed'))).toMatch(/changed/);
    expect(resetRefusal(new Error('x'))).toBe('That didn’t go through. Try again.');
  });
});

describe('the rows', () => {
  const today = '2026-12-18';
  const left = [wall('c', 'Cave', { date: '2026-12-16' }), wall('d', 'Arch 1', { setId: null, date: null, up: 0, restore: { setId: 's', climbs: 9 } })];
  it('left over: an earlier day’s plan and a bare wall; not the day on screen, nor a plan still to come', () => {
    expect(leftOver([h7, ...left, wall('e', 'Arch 2', { date: '2026-12-20' })], today, today).map((w) => w.wallId)).toEqual(['c', 'd']);
  });
  it('one row for the plan on screen, one more only when other walls are left over', () => {
    expect(resetRows(0, 0)).toEqual([]);
    expect(resetRows(2, 0)).toEqual([{ id: 'reset', label: 'Reset plan', detail: '2 walls', icon: 'history' }]);
    expect(resetRows(1, 2).map((r) => [r.id, r.detail])).toEqual([['reset', '1 wall'], ['reset-others', '2 walls']]);
  });
  it('lists each wall left over with why, and all of them at once when there are more', () => {
    expect(leftOverRows(left)).toEqual([
      { id: 'reset:c', label: 'Cave', detail: 'Planned Wed 16 Dec' },
      { id: 'reset:d', label: 'Arch 1', detail: 'No climbs up' },
      { id: 'reset:all', label: 'Reset both walls', icon: 'history' },
    ]);
    expect(leftOverRows(left.slice(0, 1))).toHaveLength(1);
  });
});
