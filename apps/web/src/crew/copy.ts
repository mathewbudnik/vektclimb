import { CREW_MAX_MEMBERS, monthName, nextMonth, plusDays, weekdayDate, type CrewMonth } from '@vekt/shared';

/** A held-wall count with its unit, for the roster and the sentence. */
export const wallCount = (n: number) => (n === 0 ? 'No walls yet' : `${n} ${n === 1 ? 'wall' : 'walls'}`);

/** One line for every empty seat, or null when the crew is full. */
export const openSeatsLine = (open: number) => (open > 0 ? `${open} open ${open === 1 ? 'seat' : 'seats'}.` : null);

type Held = { wall: string; tier: string; by: string; userId: string };

/** Distinct walls and distinct tiers in the held list: a wall held in two tiers is one wall. */
export function heldSummary(held: Held[]) {
  return { walls: new Set(held.map((h) => h.wall)).size, tiers: new Set(held.map((h) => h.tier)).size };
}

/** Distinct walls one member holds, matched by id: names can repeat, and a private or held name reads "A climber". */
export const wallsHeldBy = (held: Held[], userId: string) => new Set(held.filter((h) => h.userId === userId).map((h) => h.wall)).size;

/** The code in a crew's invite link (`?join=ABC234`), read from the address itself: the router would turn 234567 into a number. */
export function inviteCodeIn(search: string): string | null {
  const code = new URLSearchParams(search).get('join')?.trim().toUpperCase() ?? '';
  return /^[A-Z2-9]{6}$/.test(code) ? code : null;
}

/** The link that invites to a crew: the site's address in the apps (as lists/copy.ts listShareUrl). It names nobody. */
export const crewInviteUrl = (code: string, env: { native: boolean; origin: string; apiBase: string }): string => `${env.native ? env.apiBase : env.origin}/you?join=${code}`;

/** What the crew sees of you: said before anybody starts or joins one. */
export const CREW_SEES = 'Your crew sees your name, what you sent and on which days, even if your account is private. Private sessions stay private.';

export const daysText = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
export const climbersText = (n: number) => `${n} ${n === 1 ? 'climber' : 'climbers'}`;
export const placesLeft = (n: number) => `${n} ${n === 1 ? 'place' : 'places'} left`;

/** "January", from "2027-01". */
export const monthWord = (month: string) => monthName(`${month}-01`).split(' ')[0]!;

/** Under a crew member's name; undefined before their first day of the month. */
export function climbedText(lastDay: string | null, today: string): string | undefined {
  if (lastDay === null) return undefined;
  if (lastDay === today) return 'Climbed today';
  return lastDay === plusDays(today, -1) ? 'Climbed yesterday' : `Climbed ${weekdayDate(lastDay)}`;
}

/** The line under the bar: the day it was reached, else when the month ends or ended. Null with no goal. */
export function goalLine({ goal, reachedOn, over, month, today }: Pick<CrewMonth, 'goal' | 'reachedOn' | 'over' | 'month' | 'today'>): string | null {
  if (goal === null) return null;
  if (reachedOn) return `Reached ${weekdayDate(reachedOn)}`;
  const end = plusDays(nextMonth(month, 1), -1);
  if (over) return `Ended ${weekdayDate(end)}`;
  // Six days or fewer: the weekday alone can only be the one coming.
  return `Ends ${end <= plusDays(today, 6) ? weekdayDate(end).split(',')[0] : weekdayDate(end)}`;
}

/** What leaving does: a leaver's days leave the total with them, and the last one out closes the crew. */
export function leaveQuestion({ name, size, members }: Pick<CrewMonth, 'name' | 'size' | 'members'>): string {
  if (size === 1) return `Leave ${name}? You are the last one, so it closes.`;
  const mine = members.find((m) => m.you)?.days ?? 0;
  return `Leave ${name}?${mine ? ` Your ${daysText(mine)} ${mine === 1 ? 'leaves' : 'leave'} the total with you.` : ''}`;
}

/** The goal page's sentence. A goal can change until its month starts; one picked once the month is on stays. */
export const goalSentence = (month: string, today: string) =>
  `How often will each of you climb? ${today.slice(0, 7) === month ? 'It stays the same until the month ends.' : `You can change this until ${weekdayDate(`${month}-01`)}.`}`;

const ERRORS: Record<string, string> = {
  name_not_allowed: 'That name is not allowed. Try another.',
  invalid: "Use only letters, numbers, spaces and . ' _ -",
  invite_not_found: 'No crew has that code.',
  crew_full: `That crew is full, ${CREW_MAX_MEMBERS} of ${CREW_MAX_MEMBERS}.`,
  already_in_crew: 'You are already in a crew.',
  rate_limited: 'Too many tries. Wait an hour.',
  already_picked: 'The goal for that month can no longer be picked.',
  alone: 'A goal needs at least two climbers.',
};
/** A refused create, join or goal in words, most as the old forms say them (feed/CrewJoin.tsx). `code`: the server's, null when it was not reached. */
export const crewError = (code: string | null) => (code === null ? 'No connection. Try again.' : (ERRORS[code] ?? 'Could not save. Try again.'));
