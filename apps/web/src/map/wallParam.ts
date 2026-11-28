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
