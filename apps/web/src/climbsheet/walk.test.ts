import { beforeEach, describe, expect, it } from 'vitest';
import { arrive, endWalk, leave, settle, stepBack } from './walk';

/** A climb sheet drawn for `id`, as ClimbSheet does: arrive at the first draw, settle once it is up. */
function open(id: string) {
  const a = arrive<string>(id);
  settle(id, a.through);
  return a;
}

describe('the walk through people from climb to climb', () => {
  beforeEach(() => endWalk());

  it('a climb opened off a person page has Back to the climb it came from, which opens on its pages', () => {
    open('A');
    leave({ id: 'A', stack: ['person'], scrolls: [0] }, 'B');
    const b = open('B');
    expect(b.came?.id).toBe('A');
    stepBack(b.came!);
    const a = open('A');
    expect(a.back?.stack).toEqual(['person']);
    expect(a.came).toBeUndefined();
  });

  it('the same climb tapped on the map after Escape or the browser Back has no Back to the old walk', () => {
    open('A');
    leave({ id: 'A', stack: ['person'], scrolls: [0] }, 'B');
    open('B');
    // Escape (the host's close) or the browser's Back: the sheet is gone without its own onClose.
    const again = open('B');
    expect(again.came).toBeUndefined();
    expect(again.back).toBeNull();
  });

  it('two steps walk back one at a time', () => {
    open('A');
    leave({ id: 'A', stack: ['person'], scrolls: [0] }, 'B');
    open('B');
    leave({ id: 'B', stack: ['person'], scrolls: [0] }, 'C');
    const c = open('C');
    stepBack(c.came!);
    const b = open('B');
    expect(b.back?.id).toBe('B');
    expect(b.came?.id).toBe('A');
    stepBack(b.came!);
    expect(open('A').back?.id).toBe('A');
  });

  it('a Back that never arrived (its sheet not drawn) leaves no resume for a later open of that climb', () => {
    open('A');
    leave({ id: 'A', stack: ['person'], scrolls: [0] }, 'B');
    const b = open('B');
    stepBack(b.came!);
    // Something else opens instead (a link), then A is tapped on the map later.
    open('X');
    expect(open('A').back).toBeNull();
  });
});
