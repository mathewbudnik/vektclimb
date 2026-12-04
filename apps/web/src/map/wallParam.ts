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
