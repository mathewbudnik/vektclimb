import { SPRAY_HEAT_BINS, heatBin } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import * as c from './resetCopy';

const at = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 18);

describe('days in the gym time zone', () => {
  it('prints the day, month and year', () => {
    expect(c.dayLine(at(2026, 12, 3))).toBe('3 Dec 2026');
    // 1 Dec 2026, 01:00 UTC is still 30 Nov in Houston.
    expect(c.dayLine(Date.UTC(2026, 11, 1, 1))).toBe('30 Nov 2026');
  });
  it('a range prints the year once when both ends share it, and on both when they do not', () => {
    expect(c.rangeLine(at(2026, 11, 3), at(2026, 12, 1))).toBe('3 Nov to 1 Dec 2026');
    expect(c.rangeLine(at(2025, 12, 28), at(2026, 1, 3))).toBe('28 Dec 2025 to 3 Jan 2026');
  });
});

describe('the reset warning', () => {
  it('names the wall and all three numbers, with the closing line', () => {
    expect(c.resetWarning('40° wall', { problems: 7, sends: 31, drafts: 2 })).toEqual([
      'Publishing this photo resets 40° wall.',
      '7 problems on the current photo move to Past versions, with their 31 logged sends. Climbers can still open and log them there.',
      "2 drafts on the current photo can't be published after this.",
      "Holds need marking again on the new photo, unless you copy them from the last photo. This can't be undone.",
    ]);
  });
  it('uses singulars', () => {
    const l = c.resetWarning('W', { problems: 1, sends: 1, drafts: 1 });
    expect(l[1]).toBe('1 problem on the current photo moves to Past versions, with its 1 logged send. Climbers can still open and log it there.');
    expect(l[2]).toBe("1 draft on the current photo can't be published after this.");
  });
  it('leaves out the drafts line at 0 drafts, the sends clause at 0 sends and the problems line at 0 problems', () => {
    expect(c.resetWarning('W', { problems: 3, sends: 0, drafts: 0 })).toEqual([
      'Publishing this photo resets W.',
      '3 problems on the current photo move to Past versions. Climbers can still open and log them there.',
      "Holds need marking again on the new photo, unless you copy them from the last photo. This can't be undone.",
    ]);
    const only = c.resetWarning('W', { problems: 0, sends: 0, drafts: 2 });
    expect(only).toHaveLength(3);
    expect(only[1]).toBe("2 drafts on the current photo can't be published after this.");
  });
  it('has the two buttons and no AI one-liners or due wording', () => {
    expect([c.publishAndReset, c.cancel]).toEqual(['Publish and reset', 'Cancel']);
    const all = JSON.stringify([c.resetWarning('W', { problems: 2, sends: 2, drafts: 2 }), c.pastEmpty, c.pastPhotoNote(1), c.oldProblemLine(1), c.oldDraftLine]);
    expect(all).not.toMatch(/\bdue\b|overdue|days left/i);
  });
});

describe('Past versions', () => {
  const row = { version: 1, publishedAt: at(2026, 11, 3), replacedAt: at(2026, 12, 1) as number | null, current: false, problemCount: 4 };
  it('link and title', () => {
    expect(c.pastLink(2)).toBe('Past versions (2)');
    expect(c.pastTitle).toBe('Past versions');
  });
  it('an old row has the dates and the problem count', () => {
    expect(c.pastRow(row)).toBe('Photo 1 · 3 Nov to 1 Dec 2026 · 4 problems');
    expect(c.pastRow({ ...row, problemCount: 1 })).toBe('Photo 1 · 3 Nov to 1 Dec 2026 · 1 problem');
    expect(c.pastRow({ ...row, problemCount: 0 })).toBe('Photo 1 · 3 Nov to 1 Dec 2026 · No problems');
  });
  it('the current row says Now', () => {
    expect(c.pastRow({ ...row, version: 3, replacedAt: null, current: true })).toBe('Photo 3 · Now · 4 problems');
  });
  it('the empty line, the photo page lines and the missing page', () => {
    expect(c.pastEmpty).toBe('This wall has no past versions with problems.');
    expect(c.pastPhotoTitle(at(2026, 11, 3), at(2026, 12, 1))).toBe('Photo from 3 Nov to 1 Dec 2026');
    expect(c.pastPhotoNote(at(2026, 12, 1))).toBe('The wall was reset on 1 Dec 2026. These problems are kept as they were set.');
    expect(c.pastMissing).toBe("This past version isn't available.");
    expect(c.backToWall).toBe('Back to the wall');
  });
  it('the alt text of a photo has its dates', () => {
    expect(c.pastAlt('40° wall', at(2026, 11, 3), at(2026, 12, 1))).toBe('Photo of 40° wall from 3 Nov to 1 Dec 2026');
  });
});

describe('the problem page', () => {
  it('says it is on the photo from before the reset', () => {
    expect(c.oldProblemLine(at(2026, 12, 1))).toBe("This problem is on the wall's photo from before the reset on 1 Dec 2026. Its holds may have changed since.");
    expect(c.seeWallNow).toBe('See the wall now');
    expect(c.oldDraftLine).toBe("This draft is on the photo from before the reset, so it can't be published. You can still edit its text or delete it.");
  });
  it('a problem with no replaced date still has a line', () => {
    expect(c.oldProblemLine(null)).toBe("This problem is on the wall's photo from before the reset. Its holds may have changed since.");
  });
});

describe('the hold use heatmap', () => {
  it('toggle, legend and loading words', () => {
    expect([c.showHoldUse, c.hideHoldUse, c.legendTitle, c.heatLoading, c.heatError, c.heatTryAgain, c.showThese]).toEqual([
      'Show hold use', 'Hide hold use', 'Problems using each hold', 'Loading hold use', "Couldn't load hold use.", 'Try again', 'Show these problems',
    ]);
  });
  it('the legend has five entries in words that match the shared bins', () => {
    expect(c.heatLegend).toEqual(['None', '1–2', '3–5', '6–10', '11 or more']);
    expect(c.heatLegend).toHaveLength(SPRAY_HEAT_BINS.length);
    // Each label's first number is the bin's lower edge.
    c.heatLegend.slice(1).forEach((l, i) => expect(heatBin(Number.parseInt(l, 10))).toBe(i + 1));
  });
  it('the readout leaves zero roles out', () => {
    expect(c.heatReadout([3, 7, 1, 1])).toBe('In 12 problems: 3 start, 7 hand, 1 foot, 1 finish.');
    expect(c.heatReadout([0, 1, 0, 0])).toBe('In 1 problem: 1 hand.');
    expect(c.heatReadout(null)).toBe('Not in any published problem.');
    expect(c.heatReadout([0, 0, 0, 0])).toBe('Not in any published problem.');
  });
  it('the summary counts holds, unused holds and the most used', () => {
    expect(c.heatSummary(300, 12, 41)).toBe('300 holds. 12 are not in any published problem. The most used is in 41 problems.');
    expect(c.heatSummary(1, 1, 0)).toBe('1 hold. 1 is not in any published problem.');
    expect(c.heatSummary(2, 0, 1)).toBe('2 holds. The most used is in 1 problem.');
    expect(c.heatSummary(0, 0, 0)).toBe('No holds are marked on this photo.');
  });
});
