import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import * as c from './browseCopy';

const card = { name: 'Quiet Otter', grade: 4, footRule: { key: 'marked', text: null }, setter: { userId: 'u1', name: 'Sam' }, status: 'published' as const, hidden: false };

describe('browseCopy', () => {
  it('heading and views', () => {
    expect(c.heading(null)).toBe('Problems');
    expect(c.heading(23)).toBe('Problems · 23');
    expect(c.heading(0)).toBe('Problems · 0');
    expect(c.views).toEqual([{ value: 'all', label: 'All' }, { value: 'mine', label: 'Yours' }]);
    expect(c.searchLabel).toBe('Search by name');
    expect(c.sortLabels).toEqual({ new: 'Newest', easy: 'Easiest first', hard: 'Hardest first', activity: 'Recent activity' });
  });
  it('filters button and setter chip', () => {
    expect(c.filtersButton(0)).toBe('Filters');
    expect(c.filtersButton(3)).toBe('Filters, 3 on');
    expect(c.setterChip('Sam')).toBe('Set by Sam');
  });
  it('showCount', () => {
    expect(c.showCount(null)).toBe('Show problems');
    expect(c.showCount(0)).toBe('No problems match');
    expect(c.showCount(1)).toBe('Show 1 problem');
    expect(c.showCount(23)).toBe('Show 23 problems');
  });
  it('states', () => {
    expect(c.emptyWall).toBe('No problems on this wall yet.');
    expect(c.emptyFilter).toBe('No problems match these filters.');
    expect(c.emptyYours).toBe('Problems you set on this wall show here.');
    expect(c.clearFilters).toBe('Clear filters');
    expect(c.loading).toBe('Loading problems');
    expect(c.loadError).toBe("Couldn't load the problems.");
    expect(c.tryAgain).toBe('Try again');
    expect(c.showMore).toBe('Show more');
    expect(c.moreError).toBe("Couldn't load more. Try again.");
    expect(c.offlineCached).toBe("You're offline. Showing what was loaded earlier.");
    expect(c.offlineMissing).toBe("You're offline. These problems need a connection.");
  });
  it('card words', () => {
    expect(c.goneLine(1)).toBe('1 hold taken off');
    expect(c.goneLine(3)).toBe('3 holds taken off');
    expect(c.draft).toBe('Draft');
    expect(c.hidden).toBe('Hidden by the gym');
    expect(c.anon).toBe('A climber');
    expect(c.cardName(card)).toBe('Quiet Otter, V4, Marked feet only, set by Sam');
    expect(c.cardName({ ...card, grade: null, footRule: { key: 'custom', text: 'Red feet' }, setter: null, status: 'draft' })).toBe('Quiet Otter, V?, Red feet, set by A climber, draft');
    expect(c.cardName({ ...card, benchmark: true })).toBe('Quiet Otter, V4, Marked feet only, set by Sam, benchmark');
    expect(c.cardName({ ...card, hidden: true })).toBe('Quiet Otter, V4, Marked feet only, set by Sam, hidden by the gym');
    expect(c.cardName({ ...card, sent: true, sends: 1 })).toBe('Quiet Otter, V4, Marked feet only, set by Sam, sent by you, 1 send');
    expect(c.cardName({ ...card, sends: 12 })).toBe('Quiet Otter, V4, Marked feet only, set by Sam, 12 sends');
  });
  it('dateLine drops the year for this year', () => {
    const now = new Date(2026, 11, 10).getTime();
    expect(c.dateLine(new Date(2026, 11, 12).getTime(), now)).toBe('12 Dec');
    expect(c.dateLine(new Date(2025, 11, 12).getTime(), now)).toBe('12 Dec 2025');
    expect(c.dateLine(new Date(2026, 0, 3).getTime(), now)).toBe('3 Jan');
  });
  it('navigation words', () => {
    expect(c.prev).toBe('Previous problem');
    expect(c.next).toBe('Next problem');
    expect(c.moreBy('Sam')).toBe('More by Sam');
  });
  it('presets', () => {
    expect(c.presetsHeading).toBe('Foot rules for this gym');
    expect(c.presetsBuiltIn).toBe('Always offered: Marked feet only, Any feet, Feet follow hands, No feet.');
    expect(c.presetAdd).toBe('Add');
    expect(c.presetInput).toBe('New foot rule');
    expect(c.presetRemoveAsk('Red feet')).toBe('Remove Red feet? Problems that use it keep their text.');
  });
  it('presetError', () => {
    const e = (code: string, reason?: string) => Object.assign(new ApiError(400, code), reason ? { reason } : {});
    expect(c.presetError(e('name_taken'))).toBe('This gym already has that foot rule.');
    expect(c.presetError(e('preset_limit'))).toBe('A gym can have 8 foot rules. Remove one first.');
    expect(c.presetError(e('rate_limited'))).toBe('Too many changes to foot rules. Try again later.');
    expect(c.presetError(e('invalid', 'link'))).toBe("Links aren't allowed.");
    expect(c.presetError(e('link'))).toBe("Links aren't allowed.");
    expect(c.presetError(e('text_not_allowed'))).toBe("That foot rule isn't allowed. Change it and try again.");
    expect(c.presetError(e('failed'))).toBe("Couldn't save. Check your connection and try again.");
    expect(c.presetError(new TypeError('x'))).toBe("Couldn't save. Check your connection and try again.");
    expect(c.presetError(e('invalid', 'shape'))).toBe("Couldn't save. Check your connection and try again.");
  });
});

describe('the hold filter words (S6)', () => {
  it('are the ones the sheet, the chip and the picker use', () => {
    expect([c.holdRow, c.pickHold, c.holdChip, c.clearHold, c.pickerTitle, c.pickerHint, c.pickerShow, c.pickerCancel]).toEqual([
      'Problems using a hold', 'Pick a hold', 'Uses the hold you picked', 'Clear', 'Pick a hold', 'Tap a hold on the photo.', 'Show problems using this hold', 'Cancel',
    ]);
  });
});
