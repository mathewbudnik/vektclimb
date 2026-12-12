// Plain words for setting and viewing a problem: the picker's help, one line per refused rule or failed save, and the role summary.
import type { RoleProblem, SprayRole } from '@vekt/shared';
import type { Notice } from './problemPick';

export const pickHelp = 'Tap a hold to give it the role you picked. Tap it again to remove it. Double-tap for a foot hold. Pinch or use the zoom buttons to zoom.';
export const leavePrompt = "Leave without saving? This problem isn't saved yet.";
export const holdGoneNote = "A hold you picked was taken off the wall: it's been removed from your pick.";
export const noHolds = "This wall has no holds marked yet. Ask the gym's staff to mark them.";
export const notYours = 'You can only edit problems you set.';
export const hiddenLine = 'The gym hid this problem.';
export const stylesMax = '3 styles at most.';
export const needsConnection = "You're offline. This needs a connection.";
export const stillSaving = 'Still saving your last change.';
export const notPublished = "This wall isn't open for problems yet.";
export const LEGEND = ['Start', 'Hand', 'Foot', 'Finish'] as const;

const ROLE_PROBLEMS: Record<RoleProblem, string> = {
  no_start: 'Pick a start hold.',
  too_many_starts: 'Start holds: 2 at most.',
  no_finish: 'Pick a finish hold.',
  too_many_finishes: 'Finish holds: 2 at most.',
  too_few: 'Pick at least 2 holds.',
  too_many: 'A problem can have up to 60 holds.',
  duplicate: 'Each hold can have one role.',
};
export const roleProblem = (r: RoleProblem): string => ROLE_PROBLEMS[r];

const NOTICES: Record<Notice, string> = {
  start_full: 'Start holds: 2 at most. Tap one to remove it first.',
  finish_full: 'Finish holds: 2 at most. Tap one to remove it first.',
  too_many: 'A problem can have up to 60 holds.',
};
export const notice = (n: Notice): string => NOTICES[n];

const holds = (n: number): string => (n === 1 ? '1 hold' : `${n} holds`);

/** One phrase per role: Start and Finish always, Hands and Feet only when there are some. */
export function roleSummary(n: Record<SprayRole, number>): string[] {
  const out = [n.start === 1 ? 'Start: 1 hold, both hands' : `Start: ${holds(n.start)}`];
  if (n.hand > 0) out.push(`Hands: ${holds(n.hand)}`);
  if (n.foot > 0) out.push(`Feet: ${holds(n.foot)}`);
  out.push(`Finish: ${holds(n.finish)}`);
  return out;
}
export const roleSummaryText = (n: Record<SprayRole, number>): string => roleSummary(n).join(' · ');

/** Why the setter's own problem has no Delete once someone else has sent it. */
export const hasSends = "Others have sent this problem, so it can't be deleted. You can still change the name, grade and description.";
/** The same reason on the holds step of an edit. */
export const holdsLocked = "Others have sent this problem, so its holds can't be changed. You can still change the name, grade and description.";

export const removedLine = (n: number): string => (n === 1 ? '1 hold on this problem was taken off the wall.' : `${n} holds on this problem were taken off the wall.`);
export const droppedLine = (n: number): string => (n === 1 ? '1 hold was taken off the wall and has been left out.' : `${n} holds were taken off the wall and have been left out.`);

const FIELDS: Record<string, string> = { name: 'name', description: 'description', footRule: 'foot rule' };
const CONNECTION = "Couldn't save. Check your connection and try again.";
export const SIGN_IN_LINE = 'Sign in to set a problem.';
export const TEXT_CANT_SAVE = "That text can't be saved. Remove symbols or hidden characters.";

/** A refused or failed write. The worker puts `reason`, `limit` and `field` beside the code; ApiError adds the status. */
export function saveError(e: unknown): string {
  const o = (typeof e === 'object' && e !== null ? e : {}) as { code?: unknown; status?: unknown; reason?: unknown; limit?: unknown; field?: unknown };
  // No code and no status: the request never got an answer.
  if (typeof o.code !== 'string' && typeof o.status !== 'number') return CONNECTION;
  if (o.status === 401 || o.code === 'unauthorized' || o.code === 'profile_incomplete') return SIGN_IN_LINE;
  switch (o.code) {
    case 'problem_changed':
      return 'This problem was changed on another phone after you opened it.';
    case 'has_sends':
      return hasSends;
    case 'not_current':
      return "This wall has a newer photo now. Holds on this problem can't be changed.";
    case 'text_not_allowed':
      return `That ${(typeof o.field === 'string' && FIELDS[o.field]) || 'text'} isn't allowed. Change it and try again.`;
    case 'invalid':
      if (o.reason === 'hold_gone') return 'A hold you picked was just taken off the wall. Check your holds and try again.';
      if (o.reason === 'duplicate_number') return 'Two holds have the same number. Turn Number the holds off and on again, then save.';
      if (o.reason === 'link') return "Links aren't allowed in problems.";
      if (o.reason === 'shape') return typeof o.field === 'string' && FIELDS[o.field] ? `The ${FIELDS[o.field]} can't be saved. Remove symbols or hidden characters.` : TEXT_CANT_SAVE;
      return "Couldn't save that change. Check your picks and details and try again.";
    case 'rate_limited':
      if (o.limit === 'day') return "You've set 20 problems today. Try again tomorrow.";
      if (o.limit === 'drafts') return 'You have 10 drafts on this wall. Publish or delete one first.';
      if (o.limit === 'hour') return 'Too many changes in the last hour. Try again later.';
      if (o.limit === 'photo') return 'This wall has 2,000 problems, the most it can hold.';
      return "Couldn't save. Try again in a moment.";
    case 'suspended':
      return "Your account can't set problems right now.";
    case 'id_taken':
      return 'This problem was already saved from another place. Find it under Problems, in Yours, below the wall photo.';
    case 'too_large':
      return 'This problem is too big to save. Remove some holds or text.';
    case 'hidden':
      return 'Staff hid this problem. You can delete it but not change it.';
    case 'not_staff':
      return "Only this gym's staff can do that.";
    case 'not_found':
      return 'This problem was removed.';
    default:
      return o.status === 404 ? 'This problem was removed.' : o.status === 413 ? 'This problem is too big to save. Remove some holds or text.' : "Couldn't save. Try again in a moment.";
  }
}
