import { theIfNamed } from '@vekt/shared';
import { ApiError } from '../session';

export const LINK = 'Report a missing climb';
export const TITLE = 'Report a missing climb';
/** The last row of the climb sheet's other climbs on a wall (map-first). */
export const ROW = 'A climb is missing';
export const intro = (wallName: string): string => `Tell the gym team a climb on ${theIfNamed(wallName)} isn't in the app.`;
export const NOTE_LABEL = 'Note (optional)';
export const NOTE_PLACEHOLDER = 'Color, grade, where on the wall';
export const THANKS = 'Thanks. Sent to the gym team.';

/** One plain line for a failed send. Anything unknown, offline included, reads as a connection problem. */
export function sendError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'note_not_allowed') return "That note has words that aren't allowed. Change them and try again.";
    if (e.code === 'invalid' && e.field === 'note') return 'Notes can be up to 200 characters, with no hidden characters.';
    if (e.code === 'rate_limited') return "You've sent a lot of these. Try again later.";
    if (e.status === 403 && e.code === 'suspended') return "Your account can't send reports right now.";
    if (e.code === 'wall_not_found' || e.code === 'gym_not_found') return "This wall isn't in the app anymore.";
  }
  return "Couldn't send. Check your connection and try again.";
}
