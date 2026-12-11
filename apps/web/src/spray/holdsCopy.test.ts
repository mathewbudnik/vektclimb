import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import { checkFailed, copiedLine, copyHoldsButton, copyHoldsNote, holdCheckHeadline, holdCheckLines, keepEditing, saveAnyway, shouldWarn, zoomHint, holdCount, leavePrompt, loadTheirsConfirm, restorePrompt, saveError, unsaved, viewerHelp } from './holdsCopy';

const err = (status: number, code: string, extra: Record<string, unknown> = {}) => Object.assign(new ApiError(status, code), extra);

describe('counts', () => {
  it('holdCount', () => {
    expect(holdCount(0)).toBe('0 holds');
    expect(holdCount(1)).toBe('1 hold');
    expect(holdCount(50)).toBe('50 holds');
  });
  it('unsaved', () => {
    expect(unsaved(1)).toBe('1 unsaved change');
    expect(unsaved(3)).toBe('3 unsaved changes');
  });
});

describe('saveError', () => {
  it('words every code', () => {
    expect(saveError(err(409, 'holds_changed', { version: 4 }))).toBe('Someone else saved holds on this photo after you opened it.');
    expect(saveError(err(409, 'not_current'))).toBe('This wall has a newer photo now. Holds can only be marked on the current photo.');
    expect(saveError(err(409, 'not_published'))).toBe('Publish this photo before marking holds.');
    expect(saveError(err(400, 'invalid', { index: 2, reason: 'crosses' }))).toBe('Hold 3 crosses over itself. Move its points apart and save again.');
    expect(saveError(err(400, 'invalid', { index: 0, reason: 'small' }))).toBe('Hold 1 is too small. Make it bigger and save again.');
    expect(saveError(err(400, 'invalid', { index: 9, reason: 'large' }))).toBe('Hold 10 is too big. Make it smaller and save again.');
    expect(saveError(err(400, 'invalid', { index: -1, reason: 'too_many' }))).toBe('A photo can have up to 600 holds.');
    expect(saveError(err(400, 'invalid', { index: 1, reason: 'range' }))).toBe("Some holds couldn't be saved. Undo the last change and try again.");
    expect(saveError(err(400, 'invalid'))).toBe("Some holds couldn't be saved. Undo the last change and try again.");
    expect(saveError(err(413, 'too_large'))).toBe('A photo can have up to 600 holds.');
    expect(saveError(err(429, 'rate_limited'))).toBe('This gym has saved holds 60 times in the last hour. Try again later.');
    expect(saveError(err(403, 'not_staff'))).toBe("Only this gym's staff can mark holds.");
    expect(saveError(err(403, 'suspended'))).toBe("Your account can't save holds right now.");
  });
  it('anything else reads as a connection problem and says the work is still on the phone', () => {
    const line = "Couldn't save. Check your connection and try again. Your changes are still on this phone.";
    expect(saveError(new TypeError('Failed to fetch'))).toBe(line);
    expect(saveError(err(500, 'failed'))).toBe(line);
    expect(saveError(null)).toBe(line);
  });
});

describe('prompts and help', () => {
  it('has the exact strings', () => {
    expect(restorePrompt).toBe('You have unsaved holds on this phone from earlier. Restore them?');
    expect(leavePrompt).toBe("You have changes that aren't saved yet. They stay on this phone, and you can restore them next time.");
    expect(loadTheirsConfirm).toBe('Load their holds? Your unsaved changes on this phone will be lost.');
    expect(viewerHelp('view')).toBe('Pinch or use the zoom buttons to zoom. Drag to move around.');
    expect(viewerHelp('edit')).toBe('Pinch or use the zoom buttons to zoom. Drag to move around. Tap the photo to add a hold. Tap a hold to change it.');
  });
  it('has the zoom hint', () => {
    expect(zoomHint).toBe('Zoom in to move a single point.');
  });
  it('uses no game words and no "due"', () => {
    const all = [restorePrompt, leavePrompt, loadTheirsConfirm, viewerHelp('edit'), saveError(err(409, 'holds_changed'))].join(' ');
    expect(all).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|due|overdue)\b/i);
  });
});

describe('the removed-hold check', () => {
  const none = { total: 0, drafts: 0, others: 0, problems: [] };
  const row = (n: number) => ({ id: `p${n}`, name: `Otter ${n}`, grade: 3, sends: n, holds: 2 });
  it('warns when any of the three is above 0', () => {
    expect(shouldWarn(none)).toBe(false);
    expect(shouldWarn({ ...none, total: 1 })).toBe(true);
    expect(shouldWarn({ ...none, drafts: 1 })).toBe(true);
    expect(shouldWarn({ ...none, others: 1 })).toBe(true);
  });
  it('the headline counts the removed holds and the problems that use them', () => {
    expect(holdCheckHeadline(2, 3)).toBe("You're taking off 2 holds used by 3 problems. The problems stay, with those holds shown as taken off the wall.");
    expect(holdCheckHeadline(1, 1)).toBe("You're taking off 1 hold used by 1 problem. The problems stay, with those holds shown as taken off the wall.");
    // Only drafts or problems you can't see use them: no count of listed problems.
    expect(holdCheckHeadline(2, 0)).toBe("You're taking off 2 holds. The problems that use them stay, with those holds shown as taken off the wall.");
  });
  it('lines for total only: one row per problem, then nothing else', () => {
    expect(holdCheckLines({ ...none, total: 1, problems: [row(1)] })).toEqual(['Otter 1 · V3 · 1 send · uses 2 of them']);
  });
  it('a problem with no grade and 0 sends reads plainly', () => {
    expect(holdCheckLines({ ...none, total: 1, problems: [{ ...row(0), grade: null }] })).toEqual(['Otter 0 · V? · 0 sends · uses 2 of them']);
  });
  it('adds And {more} more when the list is shorter than the total', () => {
    expect(holdCheckLines({ ...none, total: 5, problems: [row(1), row(2)] })).toEqual(['Otter 1 · V3 · 1 send · uses 2 of them', 'Otter 2 · V3 · 2 sends · uses 2 of them', 'And 3 more.']);
  });
  it('drafts only', () => {
    expect(holdCheckLines({ ...none, drafts: 2 })).toEqual(['2 drafts also use them.']);
    expect(holdCheckLines({ ...none, drafts: 1 })).toEqual(['1 draft also uses them.']);
  });
  it("others only: problems you can't see", () => {
    expect(holdCheckLines({ ...none, others: 2 })).toEqual(["2 more problems you can't see use them."]);
    expect(holdCheckLines({ ...none, others: 1 })).toEqual(["1 more problem you can't see uses them."]);
  });
  it('all three together, in order', () => {
    expect(holdCheckLines({ total: 3, drafts: 1, others: 2, problems: [row(1)] })).toEqual([
      'Otter 1 · V3 · 1 send · uses 2 of them',
      'And 2 more.',
      '1 draft also uses them.',
      "2 more problems you can't see use them.",
    ]);
  });
  it('the words of the buttons, the failed check and copying outlines', () => {
    expect([saveAnyway, keepEditing, checkFailed]).toEqual(['Save anyway', 'Keep editing', "Couldn't check which problems use these holds."]);
    expect([copyHoldsButton, copyHoldsNote]).toEqual(['Copy holds from the last photo', 'Use this only if the new photo was taken from the same spot. You can undo it.']);
    expect(copiedLine(120)).toBe('Copied 120 holds. Check each one, then save.');
    expect(copiedLine(1)).toBe('Copied 1 hold. Check each one, then save.');
  });
});
