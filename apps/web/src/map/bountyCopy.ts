// The words bounties wear on the phone (territory-bounties spec). A sealed amount never appears here
// until the viewer has claimed it: the server sends `rewardXp: null` until then, and this never guesses.
import type { Bounty, ClimbScoutDTO, GymWall } from '@vekt/shared';

/** One reward the server paid for a send, as the tick moment plays it. */
export type BountyBeat = { kind: 'full' | 'share'; xp: number; sealed: boolean };

export const holdLine = (b: Bounty): string => `Hold this at Wednesday's close: +${b.rewardXp}`;

/** A climb row's flag. Sealed shows no number until you have claimed it; once the full reward is gone, the share is what is left. */
export function climbFlag(b: Bounty): string {
  if (b.youClaimed) return `Bounty +${b.youClaimed === 'full' ? b.rewardXp : b.shareXp}`;
  if (b.fullTaken) return `Bounty +${b.shareXp}`;
  if (b.sealed || b.rewardXp === null) return 'Sealed';
  return `Bounty +${b.rewardXp}`;
}

/** The first ascent is still up for grabs: a fresh set, and nobody has scouted the climb yet. */
export const faOpen = (wall: Pick<GymWall, 'setStatus'>, climb: { scout?: Pick<ClimbScoutDTO, 'scouts'> }): boolean =>
  wall.setStatus === 'fresh' && climb.scout?.scouts === 0;

/** The beat split around its number, so the number can count up. */
export const beatParts = (b: BountyBeat): { before: string; xp: number; after: string } =>
  b.kind === 'full' ? { before: 'Bounty! +', xp: b.xp, after: '' } : { before: '+', xp: b.xp, after: ' bounty share' };

export const beatLine = (b: BountyBeat): string => {
  const { before, xp, after } = beatParts(b);
  return `${before}${xp}${after}`;
};

/** "Held 3 wall pieces +30": the weekly pay for what you still held at the close. */
export const weekHeldLine = (held: { pieces: number; xp: number } | undefined): string | null =>
  held && held.pieces > 0 ? `Held ${held.pieces} wall ${held.pieces === 1 ? 'piece' : 'pieces'} +${held.xp}` : null;
export const weekBountyLine = (bountyXp: number | undefined): string | null => (bountyXp && bountyXp > 0 ? `Bounties +${bountyXp}` : null);
