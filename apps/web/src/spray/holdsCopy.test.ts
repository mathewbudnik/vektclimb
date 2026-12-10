import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import { zoomHint, holdCount, leavePrompt, loadTheirsConfirm, restorePrompt, saveError, unsaved, viewerHelp } from './holdsCopy';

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
