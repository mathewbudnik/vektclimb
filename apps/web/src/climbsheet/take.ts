// "Your take" inside the climb sheet (owner 2026-12-15: rating and grade opinion are an optional layer after a log,
// Kaya-style; the petal flick stays the only fast path). The page's words and decisions, pure so they are tested here:
// what the page offers the viewer, the line under the stars, the quiet row that opens it, and when #rate opens it.
// The server's rule on who may rate stands: a climber with a live send (ClimbRating.canRate).
import { RATING_MIN_VOTES, type ClimbPage, type ClimbRating } from '@vekt/shared';
import { GRADE_OPTIONS } from '../climb/RatingPanel';
import { RATING_MIN } from '../design/sheetKit';

/** What the page offers. `open`: the stars and the grade rows. Anything else says why not, in one plain line. */
export type TakeMode =
  | { kind: 'loading' }
  | { kind: 'offline' }
  | { kind: 'signedOut' }
  | { kind: 'finishProfile' }
  /** Logged here or on the map, and the server does not have the send yet: rating opens once it does. */
  | { kind: 'saving' }
  | { kind: 'notSent' }
  /** Taken down with no send here: it can't be logged any more, so only climbers who sent it may rate it. */
  | { kind: 'takenDown' }
  | { kind: 'open'; rating: ClimbRating };

export function takeMode(o: {
  signedIn: boolean;
  canLog: boolean;
  /** The climb page's ratings block; undefined while the page has not loaded. */
  rating: ClimbRating | null | undefined;
  offline: boolean;
  /** A send of this climb that this phone knows about (the server's list, or one held or queued here). */
  sentHere: boolean;
  /** Still on the wall (ClimbPage.live). */
  live: boolean;
}): TakeMode {
  if (!o.signedIn) return { kind: 'signedOut' };
  if (!o.canLog) return { kind: 'finishProfile' };
  if (o.rating?.canRate) return { kind: 'open', rating: o.rating };
  if (o.rating === undefined) return { kind: o.offline ? 'offline' : 'loading' };
  if (o.sentHere) return { kind: 'saving' };
  return { kind: o.live ? 'notSent' : 'takenDown' };
}

/** While a send is saving, the page asks for the climb again this often, at most WAIT_TRIES times. */
export const WAIT_MS = 2000;
export const WAIT_TRIES = 10;

/** The plain line for every mode but `open`; `gaveUp` once the waits ran out (the send is queued on the phone). */
export function takeLine(kind: Exclude<TakeMode['kind'], 'open'>, gaveUp = false): string {
  switch (kind) {
    case 'loading':
      return 'Loading';
    case 'offline':
      return 'Details show when you’re online.';
    case 'signedOut':
      return 'Sign in to rate climbs.';
    case 'finishProfile':
      return 'Finish your profile to rate climbs.';
    case 'saving':
      return gaveUp ? 'Your send is saved on this phone. You can rate it once it syncs.' : 'Saving your send. You can rate it once it is saved.';
    case 'notSent':
      return 'Log a send to rate this climb.';
    case 'takenDown':
      return 'This climb has been taken down. Only climbers who sent it can rate it.';
  }
}

/**
 * Under the stars: the climbers' average once at least RATING_MIN have rated it (owner rule 2026-12-14, for everyone),
 * else when it shows. Never how many have rated below that (the server sends no count).
 */
export function averageLine(crowd: ClimbPage['crowdStars']): string {
  if (crowd && crowd.count >= RATING_MIN) return `Average ${crowd.average.toFixed(1)} from ${crowd.count} ratings`;
  return `The average shows once ${RATING_MIN} climbers have rated it.`;
}

/** "4 stars", "1 star". */
export const starsText = (n: number): string => `${n} ${n === 1 ? 'star' : 'stars'}`;

/** A grade row's count once the climbers' votes show: "4 votes", "1 vote". */
export const votesText = (n: number): string => `${n} ${n === 1 ? 'vote' : 'votes'}`;

/**
 * Under the grade rows once the climber has voted, while the server still hides the counts (fewer than 3 other
 * climbers have voted; the viewer never counts toward their own 3). Null before a vote, and once the counts show.
 */
export function voteNote(g: ClimbRating['grade']): string | null {
  if (!g || g.othersNeeded === 0) return null;
  return `The votes show once ${RATING_MIN_VOTES} other climbers have voted.`;
}

/**
 * The quiet row in the climb sheet once the climber has logged the climb: "Rate this climb" until they have given
 * anything, then "Your take" with what they gave ("4 stars · Harder").
 */
export function takeRow(mine: ClimbRating['mine'] | undefined): { title: string; value?: string } {
  const parts = [mine?.stars ? starsText(mine.stars) : null, GRADE_OPTIONS.find((o) => o.vote === mine?.gradeVote)?.label ?? null].filter((p): p is string => p !== null);
  return parts.length ? { title: 'Your take', value: parts.join(' · ') } : { title: 'Rate this climb' };
}

/**
 * The address's #rate as an event (the map's "Add details" opens /climb/<id>#rate): '' without #rate, else #rate with
 * the history entry it came in, so a later navigation to #rate counts again and the same entry never counts twice.
 */
export const rateEvent = (hash: string, entry?: string): string => (hash === 'rate' ? `rate:${entry ?? ''}` : '');

/** The climb sheet opens with Your take already pushed when its address ends in #rate. */
export const opensOnTake = (event: string): boolean => event !== '';

/**
 * How many pages the address itself opened (map/backLayers.ts `opened`): Your take, when #rate opened the sheet on it.
 * That page shares the address's history entry, so one Back from it leaves for the map. A sheet opened again on pages
 * it had before (`restored`) keeps the entries those pages already have.
 */
export const takeOpenedByAddress = (event: string, restored: boolean): 0 | 1 => (opensOnTake(event) && !restored ? 1 : 0);

/**
 * A new #rate while the sheet is open (the map's "Add details" for the climb already open) pushes the page, unless it is
 * on top already. Back from the page leaves the address on #rate: that same event must not bring the page back.
 */
export const hashPushesTake = (prev: string, next: string, takeOnTop: boolean): boolean => next !== prev && opensOnTake(next) && !takeOnTop;
