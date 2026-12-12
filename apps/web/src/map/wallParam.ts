import type { MapView } from './print';

/** The wall a push opened the map for (`?wall=`), or null when the URL has none. */
export function wallFromSearch(search: unknown): string | null {
  const wall = (search as { wall?: unknown } | null)?.wall;
  return typeof wall === 'string' && wall !== '' ? wall : null;
}

/** A search object without `wall`; every other param stays. */
export function withoutWallParam(search: Record<string, unknown>): Record<string, unknown> {
  const { wall: _wall, ...rest } = search;
  return rest;
}

/** A search object carrying the open wall, so the map's history entry reopens it when Back returns to it. */
export function withWallParam(search: Record<string, unknown>, wall: string): Record<string, unknown> {
  return { ...search, wall };
}

/** The tab bar's Log button opens the map at `?log=true`: the map asks where you climbed until you tap a piece. */
export function logFromSearch(search: unknown): boolean {
  const log = (search as { log?: unknown } | null)?.log;
  return log === true || log === 'true' || log === 1;
}

/** A search object without `log`; every other param stays. */
export function withoutLogParam(search: Record<string, unknown>): Record<string, unknown> {
  const { log: _log, ...rest } = search;
  return rest;
}

/** The zone the Log list is narrowed to (`?zone=`), so Back from a climb page comes back to the same list. */
export function zoneFromSearch(search: unknown): string | null {
  const zone = (search as { zone?: unknown } | null)?.zone;
  return typeof zone === 'string' && zone !== '' ? zone : null;
}

/** The map route's search: a view, the Log screen and its zone, and the wall to open (the climb page's back control). Anything else is dropped. */
export function homeSearch(search: Record<string, unknown>): { view?: MapView; log?: true; zone?: string; wall?: string } {
  const wall = wallFromSearch(search);
  const log = logFromSearch(search);
  const zone = log ? zoneFromSearch(search) : null;
  return {
    ...(search.view === 'individual' || search.view === 'crew' ? { view: search.view as MapView } : {}),
    ...(log ? { log: true as const } : {}),
    ...(zone ? { zone } : {}),
    ...(wall ? { wall } : {}),
  };
}

/** A held wall (from `?wall=`) may open once the since-last-visit replay has ended; with the game off there is no replay to wait for. */
export const wallMayOpen = (gameOn: boolean, quietFor: string | null, slug: string): boolean => !gameOn || quietFor === slug;
