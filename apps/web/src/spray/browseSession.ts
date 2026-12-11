// What a wall's list looked like when the climber left it, for this session only: the search and the setter are never
// stored, but going back from a problem opens the list again as it was. `More by {name}` also lands here, because the
// wall page's address carries no filters.
import { DEFAULT_BROWSE, clearedBrowse, readBrowse, writeBrowse, type BrowseState, type KnownOptions } from './browseFilter';

type Visit = { state: BrowseState; setterName: string | null };
const visits = new Map<string, Visit>();

export const rememberVisit = (wallId: string, state: BrowseState, setterName: string | null): void => void visits.set(wallId, { state, setterName });

/** The list as left this session, else the remembered filters. */
export const startVisit = (wallId: string, known: KnownOptions, userId?: string): Visit => visits.get(wallId) ?? { state: readBrowse(wallId, known, userId), setterName: null };

/** Where a list starts. A past version (`remember` false) always starts from the defaults and reads nothing kept for the wall. */
export const startVisitFor = (remember: boolean, wallId: string, known: KnownOptions, userId?: string): Visit =>
  remember ? startVisit(wallId, known, userId) : { state: DEFAULT_BROWSE, setterName: null };

/** Keeps the list for this visit and the filters for next time. A past version (`remember` false) keeps neither, so it never changes the current wall's list. */
export function persistVisit(remember: boolean, wallId: string, state: BrowseState, setterName: string | null, userId?: string): void {
  if (!remember) return;
  rememberVisit(wallId, state, setterName);
  writeBrowse(wallId, state, userId);
}

/** The wall's list shows only this setter's problems (the sort stays). */
export function showSetter(wallId: string, setter: { id: string; name: string }, known: KnownOptions): void {
  const base = startVisit(wallId, known).state;
  visits.set(wallId, { state: { ...clearedBrowse({ ...base, view: 'all' }), setter: setter.id }, setterName: setter.name });
}

export const forgetVisits = (): void => visits.clear();
