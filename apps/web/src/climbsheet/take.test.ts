import { describe, expect, it } from 'vitest';
import type { ClimbRating } from '@vekt/shared';
import { averageLine, hashPushesTake, opensOnTake, rateEvent, takeOpenedByAddress, starsText, takeLine, takeMode, takeRow, voteNote, votesText } from './take';

const rating = (over: Partial<ClimbRating> = {}): ClimbRating => ({ canRate: true, canVoteGrade: true, mine: null, stars: null, grade: null, ...over });
const base = { signedIn: true, canLog: true, rating: rating(), offline: false, sentHere: true, live: true };

describe('takeMode', () => {
  it('opens the stars and grade rows for a climber the server lets rate (a live send)', () => {
    expect(takeMode(base)).toEqual({ kind: 'open', rating: rating() });
  });
  it('keeps the worker rule: no live send on the server, no rating, whatever the phone thinks', () => {
    expect(takeMode({ ...base, rating: rating({ canRate: false }), sentHere: false }).kind).toBe('notSent');
    // Logged here (held, posting or queued) but not on the server yet: wait, do not offer a PUT the server refuses.
    expect(takeMode({ ...base, rating: rating({ canRate: false }), sentHere: true }).kind).toBe('saving');
  });
  it('does not ask for a send a taken-down climb can no longer get; its senders still rate it', () => {
    expect(takeMode({ ...base, rating: rating({ canRate: false }), sentHere: false, live: false }).kind).toBe('takenDown');
    expect(takeMode({ ...base, live: false })).toEqual({ kind: 'open', rating: rating() });
  });
  it('asks a signed-out viewer to sign in, and an unfinished profile to finish it, before anything else', () => {
    expect(takeMode({ ...base, signedIn: false, canLog: false, rating: null }).kind).toBe('signedOut');
    expect(takeMode({ ...base, canLog: false, rating: rating({ canRate: false }) }).kind).toBe('finishProfile');
  });
  it('waits for the page, or says it needs a connection', () => {
    expect(takeMode({ ...base, rating: undefined }).kind).toBe('loading');
    expect(takeMode({ ...base, rating: undefined, offline: true }).kind).toBe('offline');
  });
});

describe('takeLine', () => {
  it('is one plain line per mode', () => {
    expect(takeLine('signedOut')).toBe('Sign in to rate climbs.');
    expect(takeLine('finishProfile')).toBe('Finish your profile to rate climbs.');
    expect(takeLine('notSent')).toBe('Log a send to rate this climb.');
    expect(takeLine('saving')).toBe('Saving your send. You can rate it once it is saved.');
    expect(takeLine('takenDown')).toBe('This climb has been taken down. Only climbers who sent it can rate it.');
  });
  it('ends the wait with what happened: the send is still on the phone', () => {
    expect(takeLine('saving', true)).toBe('Your send is saved on this phone. You can rate it once it syncs.');
  });
});

describe('averageLine (owner rule: the average from 3 ratings, for everyone)', () => {
  it('shows the average and the count from 3 ratings', () => {
    expect(averageLine({ average: 4.2, count: 18 })).toBe('Average 4.2 from 18 ratings');
    expect(averageLine({ average: 4, count: 3 })).toBe('Average 4.0 from 3 ratings');
  });
  it('below 3 (the server sends null) says when it shows, never how many are in', () => {
    expect(averageLine(null)).toBe('The average shows once 3 climbers have rated it.');
    expect(averageLine(undefined)).toBe('The average shows once 3 climbers have rated it.');
    // A count under the floor (an older server) is not shown either.
    expect(averageLine({ average: 5, count: 2 })).toBe('The average shows once 3 climbers have rated it.');
  });
});

describe('takeRow', () => {
  it('reads Rate this climb until the climber has given anything', () => {
    expect(takeRow(null)).toEqual({ title: 'Rate this climb' });
    expect(takeRow(undefined)).toEqual({ title: 'Rate this climb' });
    expect(takeRow({ stars: null, gradeVote: null })).toEqual({ title: 'Rate this climb' });
  });
  it('then Your take with the stars and the grade feel', () => {
    expect(takeRow({ stars: 4, gradeVote: 1 })).toEqual({ title: 'Your take', value: '4 stars · Harder' });
    expect(takeRow({ stars: 1, gradeVote: null })).toEqual({ title: 'Your take', value: '1 star' });
    expect(takeRow({ stars: null, gradeVote: 0 })).toEqual({ title: 'Your take', value: 'As set' });
    expect(takeRow({ stars: null, gradeVote: -1 })).toEqual({ title: 'Your take', value: 'Softer' });
  });
  it('starsText and votesText', () => {
    expect(starsText(1)).toBe('1 star');
    expect(starsText(5)).toBe('5 stars');
    expect(votesText(1)).toBe('1 vote');
    expect(votesText(0)).toBe('0 votes');
  });
});

describe('voteNote', () => {
  it('is nothing before the climber has voted', () => expect(voteNote(null)).toBeNull());
  it('says when the votes show while the server hides them', () => {
    expect(voteNote({ softer: null, asSet: null, harder: null, othersNeeded: 2 })).toBe('The votes show once 3 other climbers have voted.');
  });
  it('is nothing once the counts show (they sit on the rows)', () => {
    expect(voteNote({ softer: 1, asSet: 4, harder: 2, othersNeeded: 0 })).toBeNull();
  });
});

describe('#rate', () => {
  it('is an event: #rate with the history entry it came in, nothing without #rate', () => {
    expect(rateEvent('rate', 'k1')).toBe('rate:k1');
    expect(rateEvent('rate')).toBe('rate:');
    expect(rateEvent('', 'k1')).toBe('');
    expect(rateEvent('comments', 'k1')).toBe('');
  });
  it('opens the sheet on the page', () => {
    expect(opensOnTake(rateEvent('rate', 'k1'))).toBe(true);
    expect(opensOnTake(rateEvent('', 'k1'))).toBe(false);
  });
  it('pushes the page when a #rate arrives while the sheet is open, and again for a later one', () => {
    expect(hashPushesTake('', 'rate:k2', false)).toBe(true);
    expect(hashPushesTake('rate:k1', 'rate:k2', false)).toBe(true);
  });
  it('Back from the page leaves the address on #rate: the same entry does not bring it back', () => {
    expect(hashPushesTake('rate:k1', 'rate:k1', false)).toBe(false);
  });
  it('does nothing when the page is on top already, or when the address loses #rate', () => {
    expect(hashPushesTake('', 'rate:k2', true)).toBe(false);
    expect(hashPushesTake('rate:k1', '', false)).toBe(false);
  });
});

describe('one Back from a climb opened straight on Your take', () => {
  it('counts Your take as the address\'s own page, so it gets no history entry of its own', () => {
    expect(takeOpenedByAddress(rateEvent('rate', 'k1'), false)).toBe(1);
  });
  it('counts nothing without #rate, or when the sheet opens again on pages it already had', () => {
    expect(takeOpenedByAddress(rateEvent('', 'k1'), false)).toBe(0);
    expect(takeOpenedByAddress(rateEvent('rate', 'k1'), true)).toBe(0);
  });
});
