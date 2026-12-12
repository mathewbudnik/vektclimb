// Plain words for logging, voting, liking and commenting on a spray problem. Pure: no React, no game wording.
import { addDays } from '../log/checkIn';
import { SPRAY_CROWD_MIN, gradeLabelOf, type SprayActivityPage, type SprayLog, type SprayLogResult } from '@vekt/shared';
import { commentErrorFor } from '../climb/comments';
import { GYM_TZ } from '../feed/cards/parts';
import { whenLabel } from '../log/LogWhenPicker';
import { ordinal } from '../log/TickRows';

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** "12 sends · 4 likes". Likes are left out at 0. */
export const sendsLine = (sends: number, likes: number): string => [sends === 0 ? 'No sends yet' : plural(sends, 'send'), ...(likes > 0 ? [plural(likes, 'like')] : [])].join(' · ');

export const logGroup = 'Log this problem';
export const logButtons = { sentIt: 'Sent it', flash: 'Flash', attempt: 'Attempt' } as const;
export const iSentIt = 'I sent it';
export const voteButton = 'Vote';
export const changeVote = 'Change vote';
export const removeVote = 'Remove my vote';
export const sentUnsaved = "Published. Your send couldn't be saved on this phone. Open the problem and tap Sent it.";
export const like = 'Like';
export const liked = 'Liked';

export const sentLine = (result: SprayLogResult): string => (result === 'flash' ? 'Flashed' : 'Sent');
export const sentOn = (day: string): string => `Sent on ${whenLabel(day)}`;
export const queued = "Saved on this phone. It sends when you're back online.";

export const voteAsk = 'How hard did it feel?';
export const skip = 'Skip';
export const voteSaved = 'Vote saved';

type RowLog = Pick<SprayLog, 'result' | 'tries' | 'day'>;
const tryWord = (n: number): string => `${ordinal(n)} try`;
/** "Flashed · Wed 9 Dec", "Sent · 3rd try · Wed 9 Dec", "Attempt · 2 tries · Tue 8 Dec". */
export function logRow(l: RowLog): string {
  const what = l.result === 'flash' ? 'Flashed' : l.result === 'send' ? (l.tries == null ? 'Sent' : `Sent · ${tryWord(l.tries)}`) : `Attempt · ${plural(l.tries ?? 1, 'try', 'tries')}`;
  return `${what} · ${whenLabel(l.day)}`;
}
export const waiting = 'Waiting to send';
export const yourLogs = 'Your logs';

export const undoAsk = (result: SprayLogResult): string => (result === 'attempt' ? 'Undo this attempt?' : 'Undo this send?');
export const undo = 'Undo';
export const keep = 'Keep it';
export const edit = 'Edit';
export const save = 'Save';
export const cancel = 'Cancel';

export const setAs = (grade: number | null): string => `Set as ${gradeLabelOf(grade, 'boulder')}`;
/**
 * "Climbers say V5 · 7 votes", or "2 of 3 votes in" with no number yet. null with no votes. The number needs 3 votes other than the
 * viewer's own, so a voter (`voted`) is told how many others have voted: "2 others voted so far".
 */
export function crowdLine(c: { grade: number | null; votes: number }, voted = false): string | null {
  if (c.grade !== null) return `Climbers say ${gradeLabelOf(c.grade, 'boulder')} · ${plural(c.votes, 'vote')}`;
  if (voted) return c.votes > 1 ? `${plural(c.votes - 1, 'other')} voted so far` : null;
  return c.votes > 0 ? `${c.votes} of ${SPRAY_CROWD_MIN} votes in` : null;
}
const shortDay = (at: number): string => {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: GYM_TZ, day: 'numeric', month: 'short' }).formatToParts(at);
  const part = (t: string) => f.find((p) => p.type === t)?.value ?? '';
  return `${part('day')} ${part('month')}`;
};
/** "Set as V4 · 3 Dec" for the first row, "Changed to V5 · 9 Dec" after it. */
export const historyRow = (h: { grade: number | null; at: number }, first: boolean): string => `${first ? 'Set as' : 'Changed to'} ${gradeLabelOf(h.grade, 'boulder')} · ${shortDay(h.at)}`;
export const historyHeading = 'Grade history';

type Row = SprayActivityPage['items'][number];
/** One Activity row: who, what they did ("sent it · 5th try"), and when ("today", "yesterday" or the day). */
export function activityParts(a: Pick<Row, 'person' | 'result' | 'tries' | 'day' | 'first'>, today: string): { name: string; what: string; when: string } {
  const what = [a.result === 'flash' ? 'flashed it' : 'sent it', ...(a.result !== 'flash' && a.tries != null ? [tryWord(a.tries)] : []), ...(a.first ? ['1st ascent'] : [])].join(' · ');
  const when = a.day === today ? 'today' : a.day === addDays(today, -1) ? 'yesterday' : whenLabel(a.day);
  return { name: a.person.name, what, when };
}
export const activityEmpty = 'No sends yet. Be the first.';

export const activityTab = 'Activity';
export const commentsTab = (n: number): string => (n === 0 ? 'Comments' : `Comments (${n})`);
export const edited = 'Edited';
export const deleteAsk = 'Delete this comment?';
export const hiddenNoLog = 'The gym hid this problem. Nobody can log or comment on it.';

const field = (e: unknown, k: 'code' | 'reason' | 'limit'): string => (typeof e === 'object' && e !== null && typeof (e as Record<string, unknown>)[k] === 'string' ? ((e as Record<string, string>)[k] as string) : '');
const HELD = 'This problem is on hold. Nobody can log or comment on it right now.';
const NOT_PUBLISHED = "This problem isn't published yet.";
const UNAVAILABLE = "This problem isn't available.";
const status = (e: unknown): number => (typeof e === 'object' && e !== null && typeof (e as { status?: unknown }).status === 'number' ? (e as { status: number }).status : 0);
const CONNECTION = "Couldn't save. Check your connection and try again.";

/** A failed log, vote or like: the plain reason. */
export function logError(e: unknown): string {
  switch (field(e, 'code')) {
    case 'rate_limited':
      return field(e, 'limit') === 'like' || field(e, 'limit') === 'vote' ? 'Too many changes in the last hour. Try again later.' : 'Too many logs in the last hour. Try again later.';
    case 'bad_day':
      return 'Pick a day from the last 12 weeks, not before the problem was set.';
    case 'problem_hidden':
      return hiddenNoLog;
    case 'own_problem':
      return 'You set this problem, so its grade is yours.';
    case 'no_send':
      return 'Log a send first, then vote.';
    case 'suspended':
      return "Your account can't log or vote right now.";
    case 'profile_incomplete':
      return 'Finish your profile to log.';
    case 'problem_held':
      return HELD;
    case 'not_published':
      return NOT_PUBLISHED;
    case 'invalid':
      return "That can't be saved. Check what you entered and try again.";
    default:
      return status(e) === 404 ? UNAVAILABLE : CONNECTION;
  }
}

/** A failed comment post, edit or delete: the climb page's lines, plus links and a hidden problem. */
export function commentError(e: unknown): string {
  if (field(e, 'code') === 'invalid' && field(e, 'reason') === 'link') return "Links aren't allowed.";
  if (field(e, 'code') === 'problem_hidden') return hiddenNoLog;
  if (field(e, 'code') === 'problem_held') return HELD;
  if (field(e, 'code') === 'not_published') return NOT_PUBLISHED;
  if (status(e) === 404 && field(e, 'code') !== 'no_comment') return UNAVAILABLE;
  return commentErrorFor(e);
}

export const yourClimbing = 'Your climbing';
export const sentFilters = [
  { value: 'any', label: 'Any' },
  { value: 'unsent', label: 'Not sent' },
  { value: 'sent', label: 'Sent' },
] as const;
export const likedOnly = 'Liked only';
export const openProblem = (grade: string, wall: string): string => `${grade} on ${wall}, open the problem`;
