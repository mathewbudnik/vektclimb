import { describe, expect, it, vi } from 'vitest';
import type { ClimbComment, ClimbCommentsPage } from '@vekt/shared';
import { ApiError } from '../session';
import {
  COUNTER_FROM,
  CONNECTION_LINE,
  FILTERED_LINE,
  commentErrorFor,
  editedComposer,
  loadErrorLine,
  sessionCommentError,
  counterText,
  headingText,
  menuActions,
  nextCursorOf,
  postedInto,
  removedFrom,
  rowsOf,
  singleFlight,
  withCommentId,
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
  it('maps 429 and the other server refusals to plain lines', () => {
    expect(commentErrorFor(new ApiError(429, 'rate_limited'))).toBe('Too many comments. Try again in a bit.');
    expect(commentErrorFor(new ApiError(403, 'suspended'))).toBe("Your account can't post right now.");
    expect(commentErrorFor(new ApiError(403, 'profile_incomplete'))).toBe('Finish your profile to comment.');
    expect(commentErrorFor(new ApiError(404, 'climb_not_found'))).toBe("This climb isn't available.");
    expect(commentErrorFor(new ApiError(409, 'climb_retired'))).toBe('This climb is retired. Comments are read-only.');
    expect(commentErrorFor(new ApiError(400, 'invalid'))).toBe("That comment can't be posted.");
  });
  it('uses the connection line only for network failures and 5xx', () => {
    expect(commentErrorFor(new ApiError(500, 'failed'))).toBe(CONNECTION_LINE);
    expect(commentErrorFor(new ApiError(503, 'failed'))).toBe(CONNECTION_LINE);
    expect(commentErrorFor(new TypeError('Failed to fetch'))).toBe("Couldn't post. Check your connection and try again.");
  });
});

describe('sessionCommentError', () => {
  it('keeps the 429 line and the old fallback, but names server refusals', () => {
    expect(sessionCommentError(new ApiError(429, 'rate_limited'))).toBe('Too many comments. Try again in a bit.');
    expect(sessionCommentError(new ApiError(400, 'comment_not_allowed'))).toBe(FILTERED_LINE);
    expect(sessionCommentError(new ApiError(403, 'suspended'))).toBe("Your account can't post right now.");
    expect(sessionCommentError(new ApiError(500, 'failed'))).toBe('Couldn’t post. Try again.');
    expect(sessionCommentError(new TypeError('offline'))).toBe('Couldn’t post. Try again.');
  });
});

describe('loadErrorLine', () => {
  it('says to finish the profile on 403 profile_incomplete, no retry', () => {
    expect(loadErrorLine(new ApiError(403, 'profile_incomplete'))).toEqual({ text: 'Finish your profile to see comments.', retry: false });
  });
  it('otherwise offers a retry', () => {
    expect(loadErrorLine(new ApiError(500, 'failed'))).toEqual({ text: "Couldn't load comments.", retry: true });
    expect(loadErrorLine(undefined)).toEqual({ text: "Couldn't load comments.", retry: true });
  });
});

describe('editedComposer', () => {
  it('clears the error line when the text changes', () => {
    expect(editedComposer({ text: 'a', error: "That comment can't be posted." }, 'ab')).toEqual({ text: 'ab', error: '' });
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

describe('withCommentId: the client id a comment post carries (CommentBodySchema.id)', () => {
  const fail = (e: unknown) => async () => {
    throw e;
  };
  it('keeps the id across retries of the same text to the same place, and mints a new one once it posted', async () => {
    const seen: string[] = [];
    const take = (id: string) => (seen.push(id), Promise.resolve(id));
    await withCommentId('climb:a', 'hi', (id) => (seen.push(id), fail(new TypeError('offline'))())).catch(() => {});
    await withCommentId('climb:a', ' hi ', take);
    await withCommentId('climb:a', 'hi', take);
    expect(seen[1]).toBe(seen[0]);
    expect(seen[2]).not.toBe(seen[1]);
  });
  it('another text or another place gets its own id', async () => {
    const seen: string[] = [];
    const lost = (id: string) => (seen.push(id), fail(new TypeError('offline'))());
    await withCommentId('climb:b', 'one', lost).catch(() => {});
    await withCommentId('climb:b', 'two', lost).catch(() => {});
    await withCommentId('session:b', 'one', lost).catch(() => {});
    expect(new Set(seen).size).toBe(3);
  });
  it('a 409 duplicate_id drops the id (it is spent) and says so, so the next try posts afresh', async () => {
    const post = vi.fn((_id: string): Promise<never> => Promise.reject(new ApiError(409, 'duplicate_id')));
    await expect(withCommentId('climb:c', 'x', post)).rejects.toBeInstanceOf(ApiError);
    await withCommentId('climb:c', 'x', post).catch(() => {});
    expect(post.mock.calls[1]![0]).not.toBe(post.mock.calls[0]![0]);
    expect(commentErrorFor(new ApiError(409, 'duplicate_id'))).toBe(CONNECTION_LINE);
  });
});
