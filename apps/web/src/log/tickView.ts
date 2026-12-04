// What the tick moment may claim, decided from the server's per-send answer and nothing else.
// Points and XP show only for what the server granted; offline or slow, no number shows at all.
import type { LogAccepted, LogReason } from '@vekt/shared';
import type { BountyBeat } from '../map/bountyCopy';
import type { TakeStatus } from './takeLine';
import type { LogOutcome } from './useLogQueue';

/** How long the tick moment waits for the server's answer before it says "counts once synced". */
export const TICK_WAIT_MS = 1500;

export type TickView =
  | { kind: 'saving' }
  /** Offline, or the server hasn't answered yet: saved, and no number is promised. */
  | { kind: 'queued' }
  | { kind: 'failed' }
  | {
      kind: 'synced';
      climbs: number;
      /** Null when nothing earned points. */
      points: number | null;
      /** What the server paid in XP, sends that took no territory included; 0 when it paid none. Null when the server didn't say. */
      xp: number | null;
      /** Some sends took territory and some didn't: "1 of 2 took no territory". Null otherwise (noteStatus covers none). */
      note: string | null;
      /** What the server paid in bounties for this log, once it has answered. Absent when none. */
      bounties?: BountyBeat[];
      /** A first-ascent-open climb whose send the server counted. Absent otherwise. */
      firstAscent?: true;
    };

/** A held send counts later, and a repeat adds nothing, so neither earns territory now. */
const earns = (a: LogAccepted) => a.countsForTerritory && a.reason !== 'held' && a.kind !== 'repeat';

/** What to do about an unconfirmed location, shared with the wall sheet's notice. */
export const LOCATION_FIX = 'To take territory, allow location for VEKT and log from inside the gym.';

const NO_CHECK_IN: readonly (LogReason | undefined)[] = ['unverified', 'stale', 'outside_hours'];

/** Why nothing took territory, as the sheet's status and detail; null when some send earns it. First match wins. */
export function noteStatus(accepted: readonly LogAccepted[]): TakeStatus | null {
  if (accepted.length === 0 || accepted.some(earns)) return null;
  const every = (test: (a: LogAccepted) => boolean) => accepted.every(test);
  if (every((a) => NO_CHECK_IN.includes(a.reason))) return { status: 'Saved', detail: 'Walls need a same-day check-in' };
  if (every((a) => a.kind === 'repeat')) return { status: 'Repeat', detail: 'Already sent' };
  if (every((a) => a.reason === 'old_set')) return { status: 'Saved', detail: 'That set has been replaced' };
  if (every((a) => a.reason === 'ungraded' || a.kind === 'ungraded')) return { status: 'Saved', detail: 'Ungraded climbs take no wall' };
  if (every((a) => a.reason === 'held')) return { status: 'Pending', detail: 'Counts in 24 hours' };
  return { status: 'Saved', detail: 'No change to the wall' };
}

/** Some sends took territory and some didn't: how many didn't, as a plain fact. Null otherwise. */
function partialNote(accepted: readonly LogAccepted[]): string | null {
  const unpaid = accepted.filter((a) => !earns(a)).length;
  return unpaid > 0 && unpaid < accepted.length ? `${unpaid} of ${accepted.length} took no territory` : null;
}

/** The predicted take line stands while the answer is pending, and only if the server counted something; queued, failed and not-counted logs show none. */
export const showsTakeLine = (view: TickView): boolean => view.kind === 'saving' || (view.kind === 'synced' && view.points !== null);

/** "Bounty climb" stands while the answer is pending (saving or queued), with no number. */
export const showsBountyClimb = (view: TickView): boolean => view.kind === 'saving' || view.kind === 'queued';

/** `firstAscents`: client ids of sends on a climb that was first-ascent-open when logged. */
export function tickView(outcome: LogOutcome | undefined, waited: boolean, firstAscents: readonly string[] = []): TickView {
  if (!outcome) return waited ? { kind: 'queued' } : { kind: 'saving' };
  if (outcome.status === 'queued') return { kind: 'queued' };
  if (outcome.status === 'failed') return { kind: 'failed' };
  const { accepted } = outcome;
  if (accepted.length === 0) return { kind: 'failed' }; // every send was refused
  const paying = accepted.filter(earns);
  const points = paying.length > 0 ? paying.reduce((s, a) => s + a.points, 0) : null;
  // XP is paid per new climb whether or not it took territory, so it shows whenever the server says.
  const xpKnown = accepted.every((a) => a.xp !== undefined);
  const bounties = (outcome.bounties ?? []).map(({ kind, xp, sealed }) => ({ kind, xp, sealed }));
  // The XP row and level bar count the bounty XP too, so they match the bounty rows.
  const xp = xpKnown ? accepted.reduce((s, a) => s + (a.xp ?? 0), 0) + bounties.reduce((s, b) => s + b.xp, 0) : null;
  const firstAscent = paying.some((a) => firstAscents.includes(a.clientId));
  return {
    kind: 'synced',
    climbs: accepted.length,
    points,
    xp,
    note: partialNote(accepted),
    ...(bounties.length > 0 ? { bounties } : {}),
    ...(firstAscent ? { firstAscent: true as const } : {}),
  };
}
