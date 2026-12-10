import { describe, expect, it } from 'vitest';
import type { ClimbComment, ClimbCommentsPage } from '@vekt/shared';
import { ApiError } from '../session';
import {
  COUNTER_FROM,
  CONNECTION_LINE,
  FILTERED_LINE,
  commentErrorFor,
  counterText,
  headingText,
  menuActions,
  nextCursorOf,
  postedInto,
  removedFrom,
  rowsOf,
  singleFlight,
  type CommentPages,
} from './comments';

const c = (id: string, over: Partial<ClimbComment> = {}): ClimbComment => ({
  id,
  author: { userId: 'u2', name: 'Sam' } as ClimbComment['author'],
  body: `body ${id}`,
  at: 1,
  own: false,
  ...over,
});
const page = (ids: string[], total: number, nextCursor: string | null): ClimbCommentsPage => ({ items: ids.map((i) => c(i)), total, nextCursor });
const pages = (...ps: ClimbCommentsPage[]): CommentPages => ({ pages: ps, pageParams: ps.map((_, i) => (i === 0 ? '' : `p${i}`)) });

describe('commentErrorFor', () => {
  it('says the plain filter line for 400 comment_not_allowed, with no word in it', () => {
    expect(commentErrorFor(new ApiError(400, 'comment_not_allowed'))).toBe("That comment can't be posted. Change the wording and try again.");
    expect(FILTERED_LINE).toBe("That comment can't be posted. Change the wording and try again.");
  });
  it('maps 429, suspended and retired', () => {
    expect(commentErrorFor(new ApiError(429, 'rate_limited'))).toBe('Too many comments. Try again in a bit.');
    expect(commentErrorFor(new ApiError(403, 'suspended'))).toBe('Comments are paused on your account.');
    expect(commentErrorFor(new ApiError(409, 'climb_retired'))).toBe('This climb is no longer on the wall.');
  });
  it('falls back to the connection line for anything else', () => {
    expect(commentErrorFor(new ApiError(500, 'failed'))).toBe(CONNECTION_LINE);
    expect(commentErrorFor(new ApiError(400, 'invalid'))).toBe(CONNECTION_LINE);
    expect(commentErrorFor(new ApiError(403, 'profile_incomplete'))).toBe(CONNECTION_LINE);
    expect(commentErrorFor(new TypeError('Failed to fetch'))).toBe("Couldn't post. Check your connection and try again.");
  });
});

describe('counterText', () => {
  it('shows only past 400', () => {
    expect(COUNTER_FROM).toBe(400);
    expect(counterText(0)).toBeNull();
    expect(counterText(400)).toBeNull();
    expect(counterText(401)).toBe('401 / 500');
    expect(counterText(480)).toBe('480 / 500');
    expect(counterText(500)).toBe('500 / 500');
  });
});

describe('headingText', () => {
  it('counts, singular, and plain at zero', () => {
    expect(headingText(0)).toBe('Comments');
    expect(headingText(1)).toBe('1 comment');
    expect(headingText(21)).toBe('21 comments');
  });
});

describe('menuActions', () => {
  it('own: Delete only; others: report, block, report climber', () => {
    expect(menuActions({ own: true })).toEqual(['Delete']);
    expect(menuActions({ own: false })).toEqual(['Report comment', 'Block', 'Report climber']);
  });
});

describe('merge helpers', () => {
  it('rowsOf flattens pages in order and drops repeated ids', () => {
    expect(rowsOf(pages(page(['a', 'b'], 4, 'x'), page(['b', 'c'], 4, null))).map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(rowsOf(undefined)).toEqual([]);
  });
  it('postedInto prepends to page 0 and bumps total once', () => {
    const d = pages(page(['a'], 1, null));
    const n = postedInto(d, c("new"))!;
    expect(n.pages[0]!.items.map((r) => r.id)).toEqual(['new', 'a']);
    expect(n.pages[0]!.total).toBe(2);
    expect(n.pages[0]!.nextCursor).toBeNull();
    expect(postedInto(n, c('new'))).toBe(n); // the same comment twice changes nothing
    expect(d.pages[0]!.items).toHaveLength(1); // input untouched
  });
  it('postedInto on no data is a no-op', () => expect(postedInto(undefined, c('x'))).toBeUndefined());
  it('removedFrom drops the row from whichever page and lowers total on every page', () => {
    const d = pages(page(['a', 'b'], 3, 'x'), page(['c'], 3, null));
    const n = removedFrom(d, 'c')!;
    expect(rowsOf(n).map((r) => r.id)).toEqual(['a', 'b']);
    expect(n.pages.map((p) => p.total)).toEqual([2, 2]);
  });
  it('removedFrom an absent id changes nothing', () => {
    const d = pages(page(['a'], 1, null));
    expect(removedFrom(d, 'zzz')).toBe(d);
  });
  it('nextCursorOf reads the last page, undefined when done', () => {
    expect(nextCursorOf(page(['a'], 1, 'k'))).toBe('k');
    expect(nextCursorOf(page(['a'], 1, null))).toBeUndefined();
  });
});

describe('singleFlight', () => {
  it('refuses a second start until the first ends', () => {
    const f = singleFlight();
    expect(f.start()).toBe(true);
    expect(f.start()).toBe(false);
    f.end();
    expect(f.start()).toBe(true);
  });
});
