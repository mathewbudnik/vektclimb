// What the tick moment may claim, decided from the server's per-send answer and nothing else.
// Points and XP show only for what the server granted; offline or slow, no number shows at all.
import type { LogAccepted, LogReason } from '@vekt/shared';
import type { BountyBeat } from '../map/bountyCopy';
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
      /** What the server paid in XP, sends that took no territory included. Null when none, or the server didn't say. */
      xp: number | null;
      /** Why some or all of it earned nothing, in plain words. */
      note: string | null;
      /** What the server paid in bounties for this log, once it has answered. Absent when none. */
      bounties?: BountyBeat[];
      /** A first-ascent-open climb whose send the server counted. Absent otherwise. */
      firstAscent?: true;
    };

/** A held send counts later, so it earns nothing yet. */
const earns = (a: LogAccepted) => a.countsForTerritory && a.reason !== 'held';

const BECAUSE: Record<Exclude<LogReason, 'held'>, string> = {
  outside_hours: 'the gym’s closed',
  unverified: 'your phone didn’t confirm you’re at the gym',
  stale: 'the tap was too long ago',
  old_set: 'that set has been replaced',
  ungraded: 'the climb has no grade',
};

/** What to do about an unconfirmed location, shared with the wall sheet's notice. */
export const LOCATION_FIX = 'To take territory, allow location for VEKT and log from inside the gym.';

const ORDER: LogReason[] = ['stale', 'old_set', 'outside_hours', 'unverified', 'ungraded', 'held'];

function noteFor(accepted: LogAccepted[]): string | null {
  const unpaid = accepted.filter((a) => !earns(a));
  if (unpaid.length === 0) return null;
  const reason = ORDER.find((r) => unpaid.some((a) => a.reason === r));
  if (!reason) return null;
  const all = unpaid.length === accepted.length;
  if (reason === 'held') {
    return all ? 'Saved. A send this far above your tier waits a day before it takes territory.' : `${unpaid.length} held for a day before taking territory.`;
  }
  const because = BECAUSE[reason];
  const fix = reason === 'unverified' ? ` ${LOCATION_FIX}` : '';
  if (all) return `Saved. ${because.charAt(0).toUpperCase()}${because.slice(1)}, so ${accepted.length === 1 ? 'this doesn’t' : 'these don’t'} count for territory.${fix}`;
  return `${unpaid.length} of ${accepted.length} didn’t count for territory: ${because}.${fix}`;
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
  // The XP tile and level bar count the bounty XP too, so they match the "Bounty!" line above them.
  const xp = xpKnown ? accepted.reduce((s, a) => s + (a.xp ?? 0), 0) + bounties.reduce((s, b) => s + b.xp, 0) : null;
  const firstAscent = paying.some((a) => firstAscents.includes(a.clientId));
  return {
    kind: 'synced',
    climbs: accepted.length,
    points,
    xp: xp && xp > 0 ? xp : null,
    note: noteFor(accepted),
    ...(bounties.length > 0 ? { bounties } : {}),
    ...(firstAscent ? { firstAscent: true as const } : {}),
  };
}
