// Pure helpers for the one-sheet entry and bulk tagging: what Done saves, who the sheet is read only for, whether
// the setter has tapped anything yet, and the line shown after a bulk tag.
import { SETTER_STATUS, type ClimbEdit, type SetterClimb } from '@vekt/shared';
import { editOf } from './api';

/** The finisher is named when nobody is on the climb yet. */
const withFinisher = (climb: SetterClimb, finisherId?: string): string[] => (climb.setterIds.length === 0 && finisherId ? [finisherId] : climb.setterIds);

/** What Done saves: the spot and tags the setter chose, the climb's status raised to Complete (never lowered), the finisher named when nobody is yet, everything else as it is. */
export const doneEdit = (climb: SetterClimb, patch: { pin: [number, number] | null; tags: string[] }, finisherId?: string): ClimbEdit => ({
  ...editOf(climb),
  pin: patch.pin,
  tags: patch.tags,
  status: Math.max(climb.status, SETTER_STATUS.COMPLETE),
  setterIds: withFinisher(climb, finisherId),
});

/** The spot Done saves: the one tapped in this sheet, else the climb's own, which for a climb in a stretch is the one the app worked out. */
export const spotOf = (climb: Pick<SetterClimb, 'pin'>, tapped: [number, number] | null): [number, number] | null => tapped ?? climb.pin;

/** What a row's status menu saves: the new status, and for Complete the finisher named when nobody is yet, as Done does. */
export const statusEdit = (climb: SetterClimb, status: number, finisherId?: string): ClimbEdit => ({
  ...editOf(climb),
  status,
  setterIds: status === SETTER_STATUS.COMPLETE ? withFinisher(climb, finisherId) : climb.setterIds,
});

/** The staff id of the setter holding a slot the caller may not change, or null when the caller may edit it. In a pending set a held slot is its holder's; an admin may step in. */
export const heldBy = (s: { claimedBy: string | null; pending: boolean; myId: string | undefined; admin: boolean }): string | null =>
  s.pending && s.claimedBy && s.claimedBy !== s.myId && !s.admin ? s.claimedBy : null;

/** True when the sheet's spot, tags or More fields differ from the climb as last loaded. */
export const isDirty = (climb: SetterClimb, now: { pin: [number, number] | null; tags: string[]; more: Partial<SetterClimb> }): boolean =>
  JSON.stringify(now.pin) !== JSON.stringify(climb.pin) ||
  [...now.tags].sort().join() !== [...climb.tags].sort().join() ||
  Object.keys(now.more).length > 0;

/** The sheet's unsaved rows after a swap or change: all kept, but for a colour or grade, which would hide the pair the swap just set. */
export const afterSwap = (more: Partial<SetterClimb>): Partial<SetterClimb> => {
  const { colorId: _colorId, grade: _grade, ...rest } = more;
  return rest;
};

/** The line after a bulk tag, from the route's answer. */
export const tagNotice = (res: { changed: string[]; skipped: { reason: string }[] }): string => {
  const count = (reason: string) => res.skipped.filter((s) => s.reason === reason).length;
  const mine = count('not_yours');
  const stale = count('stale');
  const gone = count('not_found');
  const other = res.skipped.length - mine - stale - gone;
  const parts = [
    res.changed.length > 0 && `${res.changed.length} tagged.`,
    mine > 0 && `${mine} skipped: they’re someone else’s.`,
    stale > 0 && `${stale} changed while you were tagging: try those again.`,
    gone > 0 && `${gone} couldn’t be found.`,
    other > 0 && `${other} skipped.`,
  ].filter(Boolean);
  return parts.length ? parts.join(' ') : 'Those already had it.';
};
