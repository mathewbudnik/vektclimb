// Pure pieces of the wall screen's set header and climb list: what an edit of the set sends, which statuses a row
// offers, what "Hide finished" hides, and the line each refusal gets.
import { OFFERED_STATUSES, SETTER_STATUS, STATUS_NAMES, type SetEdit, type SetterClimb, type SetterSet } from '@vekt/shared';
import { SetterError } from './api';

/** What a status menu lists: Not set and Complete, plus the climb's own status when it is an older one (shown under its old name). */
export const statusChoices = (current: number): { status: number; name: string }[] =>
  [...new Set([...OFFERED_STATUSES, current])].sort((a, b) => a - b).map((status) => ({ status, name: STATUS_NAMES[status] ?? `Status ${status}` }));

/** Where a climb page goes back to: its wall, on the planned set when the climb is in it (without ?set= the wall shows the set that is up). */
export const wallBack = (slug: string, wallId: string, setId: string, pendingId: string | undefined): { to: string; search?: Record<string, string> } =>
  pendingId !== undefined && setId === pendingId ? { to: `/setter/${slug}/wall/${wallId}`, search: { set: setId } } : { to: `/setter/${slug}/wall/${wallId}` };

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

/** "A, B and C": names joined with commas and a final "and". */
export const joinNames = (names: string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** A set's name without the date the worker appends ("Wave Wall 4 2026-12-14" is "Wave Wall 4"), since the header shows the date. */
export const setTitle = (name: string): string => name.replace(/\s+\d{4}-\d{2}-\d{2}$/, '');

/**
 * Why a set can't go up yet, for the grey Publish (D11, whole sets only): "2 climbs need a color", as the setting day words
 * it. Null once every climb has a grade and a color, the server's own rule for a publish.
 */
export const notSetLine = (climbs: Pick<SetterClimb, 'grade' | 'colorId'>[]): string | null => {
  const left = climbs.filter((c) => c.grade == null || c.colorId == null);
  const n = left.length;
  if (!n) return null;
  const lacks = left.every((c) => c.grade != null) ? 'a color' : left.every((c) => c.colorId != null) ? 'a grade' : null;
  if (!lacks) return `${n} ${n === 1 ? 'climb' : 'climbs'} left to set`;
  return `${n} ${n === 1 ? 'climb needs' : 'climbs need'} ${lacks}`;
};

// Rope walls (round 3, track R): the routes of a set by anchor, and Plastic's "Lead / TR only" filter.
export type LeadFilter = 'all' | 'lead' | 'toprope';
export type RouteRow = { climb: SetterClimb; anchor: number | null; leadOnly: boolean };

/** A set's routes left to right by anchor (no anchor last), filtered to lead-only or top-rope routes when asked. */
export const routesByAnchor = (climbs: SetterClimb[], facts: Record<string, { anchor: number | null; leadOnly: boolean }>, filter: LeadFilter): RouteRow[] =>
  climbs
    .filter((c) => !c.stripped)
    .map((c) => ({ climb: c, anchor: facts[c.id]?.anchor ?? null, leadOnly: facts[c.id]?.leadOnly ?? false }))
    .filter((r) => filter === 'all' || (filter === 'lead') === r.leadOnly)
    .sort((a, b) => (a.anchor ?? Infinity) - (b.anchor ?? Infinity) || (a.climb.stretch ?? 0) - (b.climb.stretch ?? 0) || (a.climb.pos ?? 0) - (b.climb.pos ?? 0) || (a.climb.id < b.climb.id ? -1 : 1));
