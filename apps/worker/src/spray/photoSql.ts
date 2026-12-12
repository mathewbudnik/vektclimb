// S6: the SQL text that says when a spray photo stopped being current and which problems a reset counts. A leaf module on purpose
// (it imports nothing from spray/): problems.ts reads it at load time to build its column list, as it does with history.ts.

/**
 * When photo alias `p` stopped being current: the publish time of the next version of the same wall, or null for the newest. Versions
 * are consecutive per wall (a publish takes max + 1, published photos are never deleted, and there is no unpublish), so the next
 * version is the replacement. One seek on `spray_wall_photos_version_uq`.
 */
export const REPLACED_AT_SQL = (p: string): string =>
  `(SELECT n.published_at FROM spray_wall_photos n WHERE n.wall_id = ${p}.wall_id AND n.version = ${p}.version + 1)`;

/** A problem that counts for hold use and the reset counts, over alias `k`: published, not deleted, not hidden. Drafts are counted apart. */
export const HOLD_USE_PROBLEM = (k: string): string => `${k}.status = 'published' AND ${k}.deleted_at IS NULL AND ${k}.hidden_at IS NULL`;

/**
 * S7: the problem under alias `k` is in its wall's live benchmark list. A problem is a benchmark when it is in that list; there is no
 * column. One seek for the wall's one live benchmark list (on wall and kind), then the item by its primary key; CROSS JOIN keeps
 * that order, so the other lists holding the problem are never walked. `lists.ts` re-exports it; it lives here so
 * `problems.ts` (which builds its column list at load) and `browse.ts` can read it without a cycle.
 */
export const BENCHMARK_SQL = (k: string): string =>
  `EXISTS (SELECT 1 FROM spray_lists bl CROSS JOIN spray_list_items bi ON bi.list_id = bl.id AND bi.problem_id = ${k}.id WHERE bl.wall_id = ${k}.wall_id AND bl.kind = 'benchmarks' AND bl.deleted_at IS NULL)`;

/**
 * The comments a viewer may see on a problem: blocks both ways, gone authors, holds and the viewer's own reports are out here, so
 * pages stay full. `problem` and `viewer` are SQL expressions. The comment list and the browse card's count read this one text.
 */
export const COMMENTS_VISIBLE_SQL = (problem: string, viewer: string): string =>
  `FROM spray_comments sc JOIN players cp ON cp.id = sc.author_id
  WHERE sc.problem_id = ${problem} AND sc.deleted_at IS NULL AND cp.deleted_at IS NULL AND cp.is_character = 0
    AND sc.author_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ${viewer} UNION SELECT blocker_id FROM blocks WHERE blocked_id = ${viewer})
    AND (sc.author_id = ${viewer} OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'spray_comment' AND h.target_id = sc.id AND h.resolved_at IS NULL))
    AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ${viewer} AND r.target_type = 'spray_comment' AND r.target_id = sc.id)`;
