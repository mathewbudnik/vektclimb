import type { SprayComment, SprayCommentsPage, SpraySocial } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { VOTE_GRADES, canFlash, editedIn, logBody, voteControls, wholeNumber, optimisticLike, postedInto, radioStep, removedFrom, rowsOf, tickOf, withLike, withVote } from './socialState';

const social = (over: Partial<SpraySocial['you']> = {}, rest: Partial<SpraySocial> = {}): SpraySocial => ({
  you: { logs: [], sent: false, flashed: false, liked: false, vote: null, canVote: false, ...over },
  sends: 2,
  likes: 3,
  comments: 0,
  crowd: { grade: null, votes: 0, spread: null },
  history: [],
  ...rest,
});
const CID = '00000000-0000-4000-8000-000000000001';
const log = { id: 'l1', clientId: CID, result: 'send' as const, tries: null, day: '2026-12-09', at: 1, note: null };

describe('logBody', () => {
  // 2026-12-10 05:30 UTC is 23:30 on the 9th in Houston; an hour later it is the 10th.
  const MON_NIGHT = Date.UTC(2026, 11, 10, 5, 30);
  const AFTER_MIDNIGHT = Date.UTC(2026, 11, 10, 6, 30);
  it('always carries the gym day of the tap, so a queued log lands on that day', () => {
    expect(logBody({ clientId: CID, result: 'send', when: 'today', now: MON_NIGHT })).toEqual({ clientId: CID, result: 'send', day: '2026-12-09' });
    expect(logBody({ clientId: CID, result: 'send', when: 'today', now: AFTER_MIDNIGHT })).toEqual({ clientId: CID, result: 'send', day: '2026-12-10' });
  });
  it('an earlier day is sent as picked', () => {
    expect(logBody({ clientId: CID, result: 'attempt', when: '2026-12-08', now: AFTER_MIDNIGHT })).toEqual({ clientId: CID, result: 'attempt', day: '2026-12-08' });
  });
});

describe('voteControls', () => {
  const you = (over = {}) => social({ canVote: true, ...over }).you;
  it('offers Vote, or Change vote and Remove my vote once voted, only to a climber who can vote', () => {
    expect(voteControls(you())).toEqual({ label: 'Vote', canRemove: false });
    expect(voteControls(you({ vote: 5 }))).toEqual({ label: 'Change vote', canRemove: true });
    expect(voteControls(you({ canVote: false }))).toBeNull();
  });
});

describe('wholeNumber', () => {
  it('keeps digits only', () => {
    expect(wholeNumber('3')).toBe('3');
    expect(wholeNumber('2.5')).toBe('25');
    expect(wholeNumber('-1e3')).toBe('13');
    expect(wholeNumber('')).toBe('');
  });
});

describe('canFlash', () => {
  it('only with no log of yours, sent or waiting', () => {
    expect(canFlash(undefined, [])).toBe(true);
    expect(canFlash(social(), [])).toBe(true);
    expect(canFlash(social({ logs: [log] }), [])).toBe(false);
    expect(canFlash(social({ logs: [{ ...log, result: 'attempt' }] }), [])).toBe(false);
    expect(canFlash(social(), [{ userId: 'u', problemId: 'p', body: { clientId: CID, result: 'attempt' }, at: 1 }])).toBe(false);
  });
});

describe('tickOf', () => {
  it('names the line, and asks the vote unless the problem is yours or already voted', () => {
    expect(tickOf({ result: 'send', own: false, voted: false })).toEqual({ line: 'Sent', askVote: true });
    expect(tickOf({ result: 'flash', own: false, voted: false })).toEqual({ line: 'Flashed', askVote: true });
    expect(tickOf({ result: 'send', own: true, voted: false })).toEqual({ line: 'Sent', askVote: false });
    expect(tickOf({ result: 'send', own: false, voted: true })).toEqual({ line: 'Sent', askVote: false });
    expect(tickOf({ result: 'attempt', own: false, voted: false })).toBeNull();
  });
});

describe('like and vote state', () => {
  it('flips the like at once, and not twice', () => {
    expect(optimisticLike(social(), true)).toMatchObject({ you: { liked: true }, likes: 4 });
    expect(optimisticLike(social({ liked: true }), true)).toMatchObject({ you: { liked: true }, likes: 3 });
    expect(optimisticLike(social({ liked: true }), false)).toMatchObject({ you: { liked: false }, likes: 2 });
    expect(optimisticLike(social(), false)).toMatchObject({ likes: 3 });
  });
  it('takes the server answer for like and vote', () => {
    expect(withLike(social(), { liked: true, likes: 9 })).toMatchObject({ you: { liked: true }, likes: 9 });
    const crowd = { grade: 5, votes: 3, spread: null };
    expect(withVote(social({ canVote: true }), { vote: 5, crowd })).toMatchObject({ you: { vote: 5 }, crowd });
  });
});

describe('vote chips', () => {
  it('are V0 to V17', () => {
    expect(VOTE_GRADES[0]).toBe(0);
    expect(VOTE_GRADES.at(-1)).toBe(17);
    expect(VOTE_GRADES).toHaveLength(18);
  });
  it('arrows move and wrap, other keys do nothing', () => {
    expect(radioStep(0, 'ArrowRight', 18)).toBe(1);
    expect(radioStep(17, 'ArrowRight', 18)).toBe(0);
    expect(radioStep(0, 'ArrowLeft', 18)).toBe(17);
    expect(radioStep(5, 'ArrowDown', 18)).toBe(6);
    expect(radioStep(5, 'ArrowUp', 18)).toBe(4);
    expect(radioStep(5, 'a', 18)).toBeNull();
  });
});

const c = (id: string, over: Partial<SprayComment> = {}): SprayComment => ({ id, author: { userId: 'u', name: 'Sam' }, body: id, at: 1, editedAt: null, own: true, ...over });
const pages = (...ids: string[][]): { pages: SprayCommentsPage[]; pageParams: string[] } => ({
  pages: ids.map((g, i) => ({ items: g.map((x) => c(x)), total: ids.flat().length, nextCursor: i < ids.length - 1 ? 'n' : null })),
  pageParams: ids.map(() => ''),
});

describe('comment pages', () => {
  it('lists rows once, in order', () => {
    expect(rowsOf(pages(['a', 'b'], ['b', 'c'])).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(rowsOf(undefined)).toEqual([]);
  });
  it('puts a post first and raises the total, once', () => {
    const next = postedInto(pages(['a']), c('z'));
    expect(rowsOf(next).map((x) => x.id)).toEqual(['z', 'a']);
    expect(next?.pages[0]?.total).toBe(2);
    expect(postedInto(next, c('z'))).toBe(next);
  });
  it('drops a delete and lowers the total', () => {
    const next = removedFrom(pages(['a', 'b']), 'a');
    expect(rowsOf(next).map((x) => x.id)).toEqual(['b']);
    expect(next?.pages[0]?.total).toBe(1);
    const same = pages(['a']);
    expect(removedFrom(same, 'nope')).toBe(same);
  });
  it('swaps an edited comment in place', () => {
    const next = editedIn(pages(['a', 'b']), c('b', { body: 'new', editedAt: 5 }));
    expect(rowsOf(next).map((x) => x.body)).toEqual(['a', 'new']);
    expect(rowsOf(next)[1]?.editedAt).toBe(5);
  });
});
