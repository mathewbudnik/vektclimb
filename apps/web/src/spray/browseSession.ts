// What a wall's list looked like when the climber left it, for this session only: the search and the setter are never
// stored, but going back from a problem opens the list again as it was. `More by {name}` also lands here, because the
// wall page's address carries no filters.
import { clearedBrowse, readBrowse, type BrowseState, type KnownOptions } from './browseFilter';

type Visit = { state: BrowseState; setterName: string | null };
const visits = new Map<string, Visit>();

export const rememberVisit = (wallId: string, state: BrowseState, setterName: string | null): void => void visits.set(wallId, { state, setterName });

/** The list as left this session, else the remembered filters. */
export const startVisit = (wallId: string, known: KnownOptions, userId?: string): Visit => visits.get(wallId) ?? { state: readBrowse(wallId, known, userId), setterName: null };

/** The wall's list shows only this setter's problems (the sort stays). */
export function showSetter(wallId: string, setter: { id: string; name: string }, known: KnownOptions): void {
  const base = startVisit(wallId, known).state;
  visits.set(wallId, { state: { ...clearedBrowse({ ...base, view: 'all' }), setter: setter.id }, setterName: setter.name });
}

export const forgetVisits = (): void => visits.clear();
