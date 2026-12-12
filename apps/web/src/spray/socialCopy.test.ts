import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import * as c from './socialCopy';

const err = (status: number, code: string, extra: Record<string, string> = {}) => Object.assign(new ApiError(status, code), extra);

describe('counts and log words', () => {
  it('sendsLine joins sends and likes, with plurals and no likes at 0', () => {
    expect(c.sendsLine(0, 0)).toBe('No sends yet');
    expect(c.sendsLine(1, 0)).toBe('1 send');
    expect(c.sendsLine(12, 0)).toBe('12 sends');
    expect(c.sendsLine(0, 1)).toBe('No sends yet · 1 like');
    expect(c.sendsLine(1, 1)).toBe('1 send · 1 like');
    expect(c.sendsLine(12, 4)).toBe('12 sends · 4 likes');
  });
  it('has the button words', () => {
    expect(c.logButtons).toEqual({ sentIt: 'Sent it', flash: 'Flash', attempt: 'Attempt' });
    expect(c.logGroup).toBe('Log this problem');
    expect(c.iSentIt).toBe('I sent it');
    expect([c.like, c.liked]).toEqual(['Like', 'Liked']);
  });
  it('words the sent line and the queued line', () => {
    expect(c.sentLine('send')).toBe('Sent');
    expect(c.sentLine('flash')).toBe('Flashed');
    expect(c.sentOn('2026-12-09')).toBe('Sent on Wed 9 Dec');
    expect(c.queued).toBe("Saved on this phone. It sends when you're back online.");
  });
  it('words the vote step', () => {
    expect(c.voteAsk).toBe('How hard did it feel?');
    expect(c.skip).toBe('Skip');
    expect(c.voteSaved).toBe('Vote saved');
  });
});

describe('your logs', () => {
  it('logRow', () => {
    expect(c.logRow({ result: 'flash', tries: 1, day: '2026-12-09' })).toBe('Flashed · Wed 9 Dec');
    expect(c.logRow({ result: 'send', tries: null, day: '2026-12-09' })).toBe('Sent · Wed 9 Dec');
    expect(c.logRow({ result: 'send', tries: 3, day: '2026-12-09' })).toBe('Sent · 3rd try · Wed 9 Dec');
    expect(c.logRow({ result: 'attempt', tries: 1, day: '2026-12-08' })).toBe('Attempt · 1 try · Tue 8 Dec');
    expect(c.logRow({ result: 'attempt', tries: 2, day: '2026-12-08' })).toBe('Attempt · 2 tries · Tue 8 Dec');
    expect(c.waiting).toBe('Waiting to send');
  });
  it('the undo and edit words', () => {
    expect(c.undoAsk('send')).toBe('Undo this send?');
    expect(c.undoAsk('flash')).toBe('Undo this send?');
    expect(c.undoAsk('attempt')).toBe('Undo this attempt?');
    expect([c.undo, c.keep, c.edit, c.save, c.cancel]).toEqual(['Undo', 'Keep it', 'Edit', 'Save', 'Cancel']);
  });
});

describe('crowd grade and history', () => {
  it('setAs and crowdLine', () => {
    expect(c.setAs(4)).toBe('Set as V4');
    expect(c.setAs(null)).toBe('Set as V?');
    expect(c.crowdLine({ grade: 5, votes: 7 })).toBe('Climbers say V5 · 7 votes');
    expect(c.crowdLine({ grade: 5, votes: 1 })).toBe('Climbers say V5 · 1 vote');
    expect(c.crowdLine({ grade: null, votes: 2 })).toBe('2 of 3 votes in');
    expect(c.crowdLine({ grade: null, votes: 0 })).toBeNull();
    // A voter's own vote is in `votes` but not in the 3 the number needs.
    expect(c.crowdLine({ grade: null, votes: 3 }, true)).toBe('2 others voted so far');
    expect(c.crowdLine({ grade: null, votes: 2 }, true)).toBe('1 other voted so far');
    expect(c.crowdLine({ grade: null, votes: 1 }, true)).toBeNull();
  });
  it('historyRow', () => {
    const at = Date.UTC(2026, 11, 3, 18);
    expect(c.historyRow({ grade: 4, at }, true)).toBe('Set as V4 · 3 Dec');
    expect(c.historyRow({ grade: 5, at: Date.UTC(2026, 11, 9, 18) }, false)).toBe('Changed to V5 · 9 Dec');
    expect(c.historyHeading).toBe('Grade history');
  });
});

describe('activity and comments', () => {
  it('activityParts', () => {
    const base = { person: { userId: 'u1', name: 'Sam' }, day: '2026-12-09', first: false };
    expect(c.activityParts({ ...base, result: 'flash', tries: 1 }, '2026-12-09')).toEqual({ name: 'Sam', what: 'flashed it', when: 'today' });
    expect(c.activityParts({ ...base, result: 'send', tries: 5 }, '2026-12-10')).toEqual({ name: 'Sam', what: 'sent it · 5th try', when: 'yesterday' });
    expect(c.activityParts({ ...base, result: 'send', tries: null, first: true }, '2026-12-20')).toEqual({ name: 'Sam', what: 'sent it · 1st ascent', when: 'Wed 9 Dec' });
    expect(c.activityEmpty).toBe('No sends yet. Be the first.');
  });
  it('comment words', () => {
    expect(c.commentsTab(0)).toBe('Comments');
    expect(c.commentsTab(3)).toBe('Comments (3)');
    expect(c.edited).toBe('Edited');
    expect(c.deleteAsk).toBe('Delete this comment?');
    expect(c.hiddenNoLog).toBe('The gym hid this problem. Nobody can log or comment on it.');
  });
});

describe('errors', () => {
  it('logError', () => {
    expect(c.logError(err(429, 'rate_limited', { limit: 'log' }))).toBe('Too many logs in the last hour. Try again later.');
    expect(c.logError(err(400, 'bad_day'))).toBe('Pick a day from the last 12 weeks, not before the problem was set.');
    expect(c.logError(err(409, 'problem_hidden'))).toBe(c.hiddenNoLog);
    expect(c.logError(err(403, 'own_problem'))).toBe('You set this problem, so its grade is yours.');
    expect(c.logError(err(403, 'no_send'))).toBe('Log a send first, then vote.');
    expect(c.logError(new TypeError('offline'))).toBe("Couldn't save. Check your connection and try again.");
    expect(c.logError(err(500, 'failed'))).toBe("Couldn't save. Check your connection and try again.");
    expect(c.logError(err(403, 'suspended'))).toBe("Your account can't log or vote right now.");
    expect(c.logError(err(403, 'profile_incomplete'))).toBe('Finish your profile to log.');
    expect(c.logError(err(409, 'problem_held'))).toBe('This problem is on hold. Nobody can log or comment on it right now.');
    expect(c.logError(err(409, 'not_published'))).toBe("This problem isn't published yet.");
    expect(c.logError(err(404, 'not_found'))).toBe("This problem isn't available.");
    expect(c.logError(err(400, 'invalid', { reason: 'shape' }))).toBe("That can't be saved. Check what you entered and try again.");
  });
  it('commentError reuses the climb lines and adds links', () => {
    expect(c.commentError(err(400, 'invalid', { reason: 'link' }))).toBe("Links aren't allowed.");
    expect(c.commentError(err(400, 'comment_not_allowed'))).toBe("That comment can't be posted. Change the wording and try again.");
    expect(c.commentError(err(409, 'problem_hidden'))).toBe(c.hiddenNoLog);
    expect(c.commentError(err(409, 'problem_held'))).toBe('This problem is on hold. Nobody can log or comment on it right now.');
    expect(c.commentError(err(409, 'not_published'))).toBe("This problem isn't published yet.");
    expect(c.commentError(err(404, 'not_found'))).toBe("This problem isn't available.");
    expect(c.commentError(new TypeError('x'))).toBe("Couldn't post. Check your connection and try again.");
  });
});

describe('vote words', () => {
  it('has Vote, Change vote and Remove my vote', () => {
    expect([c.voteButton, c.changeVote, c.removeVote]).toEqual(['Vote', 'Change vote', 'Remove my vote']);
    expect(c.sentUnsaved).toBe("Published. Your send couldn't be saved on this phone. Open the problem and tap Sent it.");
  });
});

describe('filters and session row', () => {
  it('has the filter words', () => {
    expect(c.yourClimbing).toBe('Your climbing');
    expect(c.sentFilters).toEqual([
      { value: 'any', label: 'Any' },
      { value: 'unsent', label: 'Not sent' },
      { value: 'sent', label: 'Sent' },
    ]);
    expect(c.likedOnly).toBe('Liked only');
  });
  it('names the session row link', () => {
    expect(c.openProblem('V5', 'Spray wall · Steep')).toBe('V5 on Spray wall · Steep, open the problem');
  });
});
