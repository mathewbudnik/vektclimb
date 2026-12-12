import { describe, expect, it } from 'vitest';
import { holdGoneNote, droppedLine, hiddenLine, leavePrompt, noHolds, notYours, pickHelp, removedLine, roleProblem, roleSummary, roleSummaryText, saveError, stylesMax, notice, notPublished, LEGEND } from './problemsCopy';

const err = (code: string, extra: Record<string, unknown> = {}) => Object.assign(new Error(code), { code, ...extra });

describe('problemsCopy', () => {
  it('has the exact fixed strings', () => {
    expect(pickHelp).toBe('Tap a hold to give it the role you picked. Tap it again to remove it. Double-tap for a foot hold. Pinch or use the zoom buttons to zoom.');
    expect(leavePrompt).toBe("Leave without saving? This problem isn't saved yet.");
    expect(noHolds).toBe("This wall has no holds marked yet. Ask the gym's staff to mark them.");
    expect(notYours).toBe('You can only edit problems you set.');
    expect(hiddenLine).toBe('The gym hid this problem.');
    expect(stylesMax).toBe('3 styles at most.');
    expect(holdGoneNote).toBe("A hold you picked was taken off the wall: it's been removed from your pick.");
    expect(notPublished).toBe("This wall isn't open for problems yet.");
    expect(LEGEND).toEqual(['Start', 'Hand', 'Foot', 'Finish']);
  });
  it('words every role problem', () => {
    expect(roleProblem('no_start')).toBe('Pick a start hold.');
    expect(roleProblem('too_many_starts')).toBe('Start holds: 2 at most.');
    expect(roleProblem('no_finish')).toBe('Pick a finish hold.');
    expect(roleProblem('too_many_finishes')).toBe('Finish holds: 2 at most.');
    expect(roleProblem('too_few')).toBe('Pick at least 2 holds.');
    expect(roleProblem('too_many')).toBe('A problem can have up to 60 holds.');
    expect(roleProblem('duplicate')).toBe('Each hold can have one role.');
  });
  it('words every refused tap', () => {
    expect(notice('start_full')).toBe('Start holds: 2 at most. Tap one to remove it first.');
    expect(notice('finish_full')).toBe('Finish holds: 2 at most. Tap one to remove it first.');
    expect(notice('too_many')).toBe('A problem can have up to 60 holds.');
  });
  it('summarises the roles, leaving out empty hand and foot', () => {
    expect(roleSummary({ start: 1, hand: 0, foot: 0, finish: 1 })).toEqual(['Start: 1 hold, both hands', 'Finish: 1 hold']);
    expect(roleSummary({ start: 2, hand: 4, foot: 2, finish: 1 })).toEqual(['Start: 2 holds', 'Hands: 4 holds', 'Feet: 2 holds', 'Finish: 1 hold']);
    expect(roleSummary({ start: 0, hand: 1, foot: 1, finish: 2 })).toEqual(['Start: 0 holds', 'Hands: 1 hold', 'Feet: 1 hold', 'Finish: 2 holds']);
    expect(roleSummaryText({ start: 2, hand: 4, foot: 2, finish: 1 })).toBe('Start: 2 holds · Hands: 4 holds · Feet: 2 holds · Finish: 1 hold');
  });
  it('words removed and dropped holds with plurals', () => {
    expect(removedLine(1)).toBe('1 hold on this problem was taken off the wall.');
    expect(removedLine(3)).toBe('3 holds on this problem were taken off the wall.');
    expect(droppedLine(1)).toBe('1 hold was taken off the wall and has been left out.');
    expect(droppedLine(2)).toBe('2 holds were taken off the wall and have been left out.');
  });
  it('words every save error', () => {
    expect(saveError(err('problem_changed'))).toBe('This problem was changed on another phone after you opened it.');
    expect(saveError(err('not_current'))).toBe("This wall has a newer photo now. Holds on this problem can't be changed.");
    expect(saveError(err('invalid', { reason: 'hold_gone' }))).toBe('A hold you picked was just taken off the wall. Check your holds and try again.');
    expect(saveError(err('text_not_allowed', { field: 'name' }))).toBe("That name isn't allowed. Change it and try again.");
    expect(saveError(err('text_not_allowed', { field: 'description' }))).toBe("That description isn't allowed. Change it and try again.");
    expect(saveError(err('text_not_allowed', { field: 'footRule' }))).toBe("That foot rule isn't allowed. Change it and try again.");
    expect(saveError(err('invalid', { reason: 'duplicate_number' }))).toBe('Two holds have the same number. Turn Number the holds off and on again, then save.');
    expect(saveError(err('invalid', { reason: 'link' }))).toBe("Links aren't allowed in problems.");
    expect(saveError(err('rate_limited', { limit: 'day' }))).toBe("You've set 20 problems today. Try again tomorrow.");
    expect(saveError(err('rate_limited', { limit: 'drafts' }))).toBe('You have 10 drafts on this wall. Publish or delete one first.');
    expect(saveError(err('rate_limited', { limit: 'hour' }))).toBe('Too many changes in the last hour. Try again later.');
    expect(saveError(err('rate_limited', { limit: 'photo' }))).toBe('This wall has 2,000 problems, the most it can hold.');
    expect(saveError(err('hidden', { status: 403 }))).toBe('Staff hid this problem. You can delete it but not change it.');
    expect(saveError(err('suspended'))).toBe("Your account can't set problems right now.");
    expect(saveError(err('id_taken'))).toBe('This problem was already saved from another place. Find it under Problems, in Yours, below the wall photo.');
    expect(saveError(new TypeError('x'))).toBe("Couldn't save. Check your connection and try again.");
    expect(saveError(err('invalid', { reason: 'shape' }))).toBe("That text can't be saved. Remove symbols or hidden characters.");
    expect(saveError(err('invalid', { reason: 'shape', field: 'name' }))).toBe("The name can't be saved. Remove symbols or hidden characters.");
    expect(saveError(err('unauthorized', { status: 401 }))).toBe('Sign in to set a problem.');
    expect(saveError(err('failed', { status: 401 }))).toBe('Sign in to set a problem.');
    expect(saveError(err('not_found', { status: 404 }))).toBe('This problem was removed.');
    expect(saveError(err('failed', { status: 404 }))).toBe('This problem was removed.');
    expect(saveError(err('too_large', { status: 413 }))).toBe('This problem is too big to save. Remove some holds or text.');
    expect(saveError(err('not_staff', { status: 403 }))).toBe("Only this gym's staff can do that.");
    // A server answer is never worded as a connection problem.
    expect(saveError(err('failed', { status: 500 }))).not.toContain('connection');
    expect(saveError(err('invalid', { reason: 'status' }))).not.toContain('connection');
  });
  it('uses no game words and no due wording', () => {
    const all = [pickHelp, leavePrompt, noHolds, notYours, hiddenLine, stylesMax, notPublished].join(' ');
    expect(all).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|due|overdue)\b/i);
  });
});

describe('S5 lines', () => {
  it('words has_sends', async () => {
    const c = await import('./problemsCopy');
    expect(c.hasSends).toBe("Others have sent this problem, so it can't be deleted. You can still change the name, grade and description.");
    expect(c.holdsLocked).toBe("Others have sent this problem, so its holds can't be changed. You can still change the name, grade and description.");
    expect(c.saveError({ status: 409, code: 'has_sends' })).toBe(c.hasSends);
  });
});
