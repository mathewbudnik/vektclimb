// Pure pieces of the wall screen's set header and climb list: what an edit of the set sends, which statuses a row
// offers, what "Hide finished" hides, and the line each refusal gets.
import { SETTER_STATUS, STATUS_NAMES, type SetEdit, type SetterClimb, type SetterSet } from '@vekt/shared';
import { SetterError } from './api';

/** The statuses round 1 names; 2 to 4 stay out of the menu. */
const MENU_STATUSES = [SETTER_STATUS.NOT_SET, SETTER_STATUS.COMPLETE, SETTER_STATUS.CHECKED_OFF, SETTER_STATUS.CUT_SHORT];

/** What a row's status menu lists: the named four, plus the climb's own status when it is one of the unnamed ones. */
export const statusChoices = (current: number): { status: number; name: string }[] =>
  [...new Set([...MENU_STATUSES, current])].sort((a, b) => a - b).map((status) => ({ status, name: STATUS_NAMES[status] ?? `Status ${status}` }));

/** The climbs a list shows: with `hideFinished`, those still short of Complete. */
export const listed = (climbs: SetterClimb[], hideFinished: boolean): SetterClimb[] =>
  hideFinished ? climbs.filter((c) => c.status < SETTER_STATUS.COMPLETE) : climbs;

const HIDE_KEY = 'vekt.setter.hideFinished';
export const readHideFinished = (): boolean => {
  try {
    return localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
};
export const writeHideFinished = (on: boolean): void => {
  try {
    localStorage.setItem(HIDE_KEY, on ? '1' : '0');
  } catch {
    // private window: the choice lasts until the page closes
  }
};

/** The body of PUT /sets/:id. The date goes only for a pending set and only when it moved, so a rename never touches it. */
export function setEditBody(set: Pick<SetterSet, 'name' | 'notes' | 'status'>, draft: { name: string; notes: string; date: string; was: string }): SetEdit {
  const body: SetEdit = { name: draft.name.trim(), notes: draft.notes.trim() === '' ? null : draft.notes.trim() };
  if (set.status === 'pending' && draft.date !== '' && draft.date !== draft.was) body.setDate = draft.date;
  return body;
}

export const setEditMessage = (e: unknown): string =>
  e instanceof SetterError && e.code === 'not_pending' ? 'That set is already up; its date can’t change.' : 'That didn’t save. Try again.';

/** "This one is Zachary's." for a 403 not_yours that names the holder; null for any other error. */
export const notYoursLine = (e: unknown): string | null =>
  e instanceof SetterError && e.code === 'not_yours' ? (e.holder ? `This one is ${e.holder}’s.` : 'This one is someone else’s.') : null;

/** The line after a refused status change. `stale` also means the list has been re-read. */
export const statusMessage = (e: unknown): string => {
  if (e instanceof SetterError && e.code === 'stale') return 'Someone else changed this climb. Here’s the latest.';
  return notYoursLine(e) ?? 'That didn’t save. Try again.';
};
