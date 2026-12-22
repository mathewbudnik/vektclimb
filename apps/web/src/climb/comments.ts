// Pure helpers for the comments on a climb page (K8): the plain error lines, the heading and counter text, what the
// "..." menu offers, and how pages of comments merge. No React, so they test on their own.
import { COMMENT_MAX, type ClimbComment, type ClimbCommentsPage } from '@vekt/shared';
import { ApiError } from '../session';

export const FILTERED_LINE = "That comment can't be posted. Change the wording and try again.";
export const CONNECTION_LINE = "Couldn't post. Check your connection and try again.";

/** The plain reason a post failed. Never repeats the comment or says which word was refused. */
export function commentErrorFor(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 400 && e.code === 'comment_not_allowed') return FILTERED_LINE;
    if (e.status === 400 && e.code === 'invalid') return "That comment can't be posted.";
    if (e.status === 429) return 'Too many comments. Try again in a bit.';
    if (e.status === 403 && e.code === 'suspended') return "Your account can't post right now.";
    if (e.status === 403 && e.code === 'profile_incomplete') return 'Finish your profile to comment.';
    if (e.status === 404 && e.code === 'climb_not_found') return "This climb isn't available.";
    if (e.status === 409 && e.code === 'climb_retired') return 'This climb is retired. Comments are read-only.';
  }
  return CONNECTION_LINE;
}

/** The session screen's line: server refusals as above, anything else (network, 5xx) keeps its plain "try again". */
export const sessionCommentError = (e: unknown): string =>
  e instanceof ApiError && e.status >= 400 && e.status < 500 ? commentErrorFor(e) : 'Couldn’t post. Try again.';

/** Ids of comments not yet known to have posted, by place and text. */
const unposted = new Map<string, string>();

/**
 * Posts with the client's own id for the comment (CommentBodySchema.id): the same text to the same place (`target`)
 * keeps its id until it posts, so a retry whose answer was lost posts once (the server answers 200 with the stored
 * comment). A 409 duplicate_id means the id is spent (that comment is gone): it is dropped, so the next try posts afresh.
 */
export async function withCommentId<T>(target: string, body: string, post: (id: string) => Promise<T>): Promise<T> {
  const key = `${target}\n${body.trim()}`;
  let id = unposted.get(key);
  if (!id) unposted.set(key, (id = crypto.randomUUID()));
  try {
    const posted = await post(id);
    unposted.delete(key);
    return posted;
  } catch (e) {
    if (e instanceof ApiError && e.status === 409 && e.code === 'duplicate_id') unposted.delete(key);
    throw e;
  }
}

/** What the list shows when it can't load: no retry for an unfinished profile (retrying changes nothing). */
export function loadErrorLine(e: unknown): { text: string; retry: boolean } {
  if (e instanceof ApiError && e.status === 403 && e.code === 'profile_incomplete') return { text: 'Finish your profile to see comments.', retry: false };
  return { text: "Couldn't load comments.", retry: true };
}

/** The composer after the text changes: the old error line goes. */
export const editedComposer = (_prev: { text: string; error: string }, text: string) => ({ text, error: '' });

/** The counter shows only once the text is long enough to matter. */
export const COUNTER_FROM = 400;
export const counterText = (length: number): string | null => (length > COUNTER_FROM ? `${length} / ${COMMENT_MAX}` : null);

export const headingText = (total: number): string => (total === 0 ? 'Comments' : `${total} ${total === 1 ? 'comment' : 'comments'}`);

export type CommentAction = 'Delete' | 'Report comment' | 'Block' | 'Report climber';

/** What a comment's "..." offers: your own can be deleted; someone else's can be reported, or its author blocked. */
export const menuActions = (c: Pick<ClimbComment, 'own'>): CommentAction[] =>
  c.own ? ['Delete'] : ['Report comment', 'Block', 'Report climber'];

export type CommentPages = { pages: ClimbCommentsPage[]; pageParams: string[] };

/** Every row in page order, a repeated id shown once (a new comment can shift a page boundary). */
export function rowsOf(data: CommentPages | undefined): ClimbComment[] {
  if (!data) return [];
  const seen = new Set<string>();
  return data.pages
    .flatMap((p) => p.items)
    .filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}

const withTotals = (data: CommentPages, total: number, firstItems?: ClimbComment[], dropId?: string): CommentPages => ({
  ...data,
  pages: data.pages.map((p, i) => ({
    ...p,
    total,
    items: i === 0 && firstItems ? firstItems : dropId ? p.items.filter((c) => c.id !== dropId) : p.items,
  })),
});

/** The list with a new comment at the top and the total one higher. The same id twice changes nothing. */
export function postedInto(data: CommentPages | undefined, c: ClimbComment): CommentPages | undefined {
  if (!data || data.pages.length === 0) return data;
  if (rowsOf(data).some((r) => r.id === c.id)) return data;
  return withTotals(data, (data.pages[0]?.total ?? 0) + 1, [c, ...data.pages[0]!.items]);
}

/** The list without one comment and the total one lower. An id that isn't there changes nothing. */
export function removedFrom(data: CommentPages | undefined, id: string): CommentPages | undefined {
  if (!data || !rowsOf(data).some((r) => r.id === id)) return data;
  return withTotals(data, Math.max(0, (data.pages[0]?.total ?? 1) - 1), undefined, id);
}

export const nextCursorOf = (last: ClimbCommentsPage): string | undefined => last.nextCursor ?? undefined;

/** One request at a time: a second tap while the first is out is refused. */
export function singleFlight() {
  let busy = false;
  return {
    start: () => (busy ? false : ((busy = true), true)),
    end: () => {
      busy = false;
    },
  };
}
