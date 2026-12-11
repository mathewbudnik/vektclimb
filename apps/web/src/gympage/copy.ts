// Words for the gym page. Plain and game-free.
import { theIfNamed } from '@vekt/shared';
import { ApiError } from '../session';

const POST_FALLBACK = "Couldn't post. Check your connection and try again.";
export const deleteError = "Couldn't delete. Check your connection and try again.";

/** The line under a post when Delete fails. */
export function deleteErrorLine(e: unknown): string {
  if (e instanceof ApiError && e.status === 403 && e.code === 'not_staff') return "You can't post to this gym page.";
  if (e instanceof ApiError && e.status === 404) return 'That post is already gone.';
  return deleteError;
}

/** The line under the post box when a post fails. The typed text stays in the box. */
export function postError(e: unknown): string {
  if (!(e instanceof ApiError)) return POST_FALLBACK;
  switch (e.code) {
    case 'post_not_allowed':
      return "That post has words that aren't allowed. Change them and try again.";
    case 'invalid':
      return 'Posts can be 1 to 500 characters, with no hidden characters.';
    case 'rate_limited':
      return 'This gym has posted 10 times in the last day. Try again later.';
    case 'suspended':
      return "Your account can't post right now.";
    case 'not_staff':
      return "Only this gym's staff can post here.";
    default:
      return POST_FALLBACK;
  }
}

export const followError = "Couldn't save. Try again.";
export const followTooMany = "You follow 20 gyms already. Unfollow one first.";
export const pushLine = 'New sets at gyms you follow show in your inbox.';

/** The line under the Follow button when a save fails. The button keeps its old state. */
export function followErrorLine(e: unknown): string {
  return e instanceof ApiError && e.status === 409 && e.code === 'too_many' ? followTooMany : followError;
}

export const setLine = (item: { wallName: string }): string => `New set on ${theIfNamed(item.wallName)}`;
export const climbsLine = (n: number): string => (n === 1 ? '1 climb' : `${n} climbs`);
export const moreLine = (total: number, shown: number): string => `And ${total - shown} more on the map`;
