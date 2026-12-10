import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import { climbsLine, deleteError, deleteErrorLine, followErrorLine, moreLine, postError, setLine } from './copy';

const FALLBACK = "Couldn't post. Check your connection and try again.";

describe('postError', () => {
  it.each([
    [new ApiError(400, 'post_not_allowed'), "That post has words that aren't allowed. Change them and try again."],
    [new ApiError(400, 'invalid'), 'Posts can be 1 to 500 characters, with no hidden characters.'],
    [new ApiError(429, 'rate_limited'), 'This gym has posted 10 times in the last day. Try again later.'],
    [new ApiError(403, 'suspended'), "Your account can't post right now."],
    [new ApiError(403, 'not_staff'), "Only this gym's staff can post here."],
    [new ApiError(500, 'failed'), FALLBACK],
    [new TypeError('Failed to fetch'), FALLBACK],
    ['nope', FALLBACK],
  ])('%#', (e, line) => expect(postError(e)).toBe(line));
});

describe('lines', () => {
  it('delete error', () => expect(deleteError).toBe("Couldn't delete. Check your connection and try again."));
  it('set line', () => {
    expect(setLine({ wallName: 'Arch' })).toBe('New set on the Arch');
    expect(setLine({ wallName: 'Comp Wall 15' })).toBe('New set on Comp Wall 15');
  });
  it('climbs', () => {
    expect(climbsLine(1)).toBe('1 climb');
    expect(climbsLine(12)).toBe('12 climbs');
  });
  it('more', () => expect(moreLine(63, 60)).toBe('And 3 more on the map'));
});

describe('deleteErrorLine', () => {
  it.each([
    [new ApiError(403, 'not_staff'), "You can't post to this gym page."],
    [new ApiError(404, 'not_found'), 'That post is already gone.'],
    [new ApiError(500, 'failed'), "Couldn't delete. Check your connection and try again."],
    [new TypeError('Failed to fetch'), "Couldn't delete. Check your connection and try again."],
  ])('%#', (e, line) => expect(deleteErrorLine(e)).toBe(line));
});

describe('followErrorLine', () => {
  it('words the cap, and everything else as a retry', () => {
    expect(followErrorLine(new ApiError(409, 'too_many'))).toBe('You follow 20 gyms already. Unfollow one first.');
    expect(followErrorLine(new ApiError(500, 'failed'))).toBe("Couldn't save. Try again.");
    expect(followErrorLine(new TypeError('offline'))).toBe("Couldn't save. Try again.");
  });
});
