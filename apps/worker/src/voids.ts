// A deleted send is a row in ascent_voids (migration 0059); the ascents row stays. History readers (what a climber
// sees about their own climbing) add NOT_VOID; game and ledger readers read every row on purpose (see K6 plan).

/** For a query over `ascents a`: the send has not been deleted. */
export const NOT_VOID = 'NOT EXISTS (SELECT 1 FROM ascent_voids v WHERE v.ascent_id = a.id)';

/**
 * For a query over `ascents a`: the row is a repeat and no live (undeleted) unique send of that climb by that player
 * remains, and a unique send was deleted (a repeat with no unique send at all stays a repeat). After the unique send is deleted, the repeat is the one send of the climb that history shows.
 */
export const REPEAT_LIVE =
  'a.is_repeat = 1 AND EXISTS (SELECT 1 FROM ascents u JOIN ascent_voids w ON w.ascent_id = u.id WHERE u.user_id = a.user_id AND u.climb_id = a.climb_id AND u.is_repeat = 0) AND NOT EXISTS (SELECT 1 FROM ascents u WHERE u.user_id = a.user_id AND u.climb_id = a.climb_id AND u.is_repeat = 0 AND NOT EXISTS (SELECT 1 FROM ascent_voids w WHERE w.ascent_id = u.id))';

/** At most this many deletes per player per rolling hour. */
export const DELETES_PER_HOUR = 30;

/** A send's day can change only when it took no territory and holds nothing (the PATCH route and the session page share this). */
export const dayEditable = (row: { counts_for_territory: number; hold_until: number | null }): boolean =>
  row.counts_for_territory === 0 && row.hold_until === null;
