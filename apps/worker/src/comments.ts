// The one entry point both kinds of comment (on a session, on a climb) call before they write.
import type { Context } from 'hono';
import { refuseIfSuspended } from './auth';
import type { Env } from './index';
import { isClean } from './moderation';

/**
 * Suspension first (throws the 403), then the word filter. Returns the 400 to send when the comment is not allowed, else null.
 * The refusal names no word and echoes none: it would teach the filter.
 */
export async function guardCommentPost(c: Context<{ Bindings: Env }>, playerId: string, body: string): Promise<Response | null> {
  await refuseIfSuspended(c, playerId);
  if (!isClean(body, 'comment')) return c.json({ error: 'comment_not_allowed' }, 400);
  return null;
}
