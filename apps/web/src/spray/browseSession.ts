// What a wall's list looked like when the climber left it, for this session only: the search and the setter are never
// stored, but going back from a problem opens the list again as it was. `More by {name}` also lands here, because the
// wall page's address carries no filters.
import type { Detent } from '../design/sheetDetents';
import { DEFAULT_BROWSE, clearedBrowse, readBrowse, writeBrowse, type BrowseState, type KnownOptions } from './browseFilter';

type Visit = { state: BrowseState; setterName: string | null; /** The photo the list was on: a hold belongs to one photo, so it is dropped on another. */ photoId?: string };
const visits = new Map<string, Visit>();
/** Where the wall's sheet was left this session: its height and how far its list was scrolled. */
type Spot = { detent: Detent; top: number };
const spots = new Map<string, Spot>();

export const rememberSpot = (wallId: string, spot: Spot): void => void spots.set(wallId, spot);
export const spotOf = (wallId: string): Spot | undefined => spots.get(wallId);

export const rememberVisit = (wallId: string, state: BrowseState, setterName: string | null, photoId?: string): void => void visits.set(wallId, { state, setterName, photoId });

/** The list as left this session, else the remembered filters. */
export function startVisit(wallId: string, known: KnownOptions, userId?: string, photoId?: string): Visit {
  const v = visits.get(wallId);
  if (!v) return { state: readBrowse(wallId, known, userId), setterName: null };
  // After a reset the wall has a new photo, and a hold from the old one would match nothing.
  return v.photoId !== undefined && photoId !== undefined && v.photoId !== photoId ? { ...v, state: { ...v.state, hold: null } } : v;
}

/** A past version's list is kept for the visit under its own key, so it never replaces the current list's. */
const pastKey = (wallId: string, photoId?: string): string => `${wallId}/past/${photoId ?? ''}`;

/** Where a list starts. A past version (`remember` false) starts from its own visit this session, else the defaults, and reads no stored filter. */
export const startVisitFor = (remember: boolean, wallId: string, known: KnownOptions, userId?: string, photoId?: string): Visit =>
  remember ? startVisit(wallId, known, userId, photoId) : (visits.get(pastKey(wallId, photoId)) ?? { state: DEFAULT_BROWSE, setterName: null });

/** Keeps the list for this visit and the filters for next time. A past version (`remember` false) keeps only its own visit (so Back from a problem finds the list as left) and stores no filter. */
export function persistVisit(remember: boolean, wallId: string, state: BrowseState, setterName: string | null, userId?: string, photoId?: string): void {
  if (!remember) return void rememberVisit(pastKey(wallId, photoId), state, setterName, photoId);
  rememberVisit(wallId, state, setterName, photoId);
  writeBrowse(wallId, state, userId);
}

/** The wall's list shows only this setter's problems (the sort stays). */
export function showSetter(wallId: string, setter: { id: string; name: string }, known: KnownOptions): void {
  const base = startVisit(wallId, known).state;
  spots.delete(wallId);
  visits.set(wallId, { state: { ...clearedBrowse({ ...base, view: 'all' }), setter: setter.id }, setterName: setter.name });
}

export const forgetVisits = (): void => (visits.clear(), spots.clear());

/** The wall's list shows only the problems in one list, or only your saves (the sort stays). A list is a thing of the wall, so a new photo keeps it. */
export function showList(wallId: string, target: { inList: string } | 'saved', known: KnownOptions): void {
  const base = startVisit(wallId, known).state;
  const cleared = clearedBrowse({ ...base, view: 'all' });
  spots.delete(wallId);
  visits.set(wallId, { state: target === 'saved' ? { ...cleared, saved: true } : { ...cleared, inList: target.inList }, setterName: null });
}
