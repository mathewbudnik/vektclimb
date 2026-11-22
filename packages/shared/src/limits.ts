// Zod-free limits the web bundle can import without pulling in the schemas.

/** At most this many sends per POST /api/log; a longer offline queue posts in chunks. */
export const LOG_MAX_SENDS = 40;
