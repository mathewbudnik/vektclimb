// Pure helpers for the climb page's stars and grade vote (K7): the lines of text, the bars, what a tap sends, and the
// gate that lets only the newest request write.
import { RATING_MIN_VOTES, type ClimbRating, type RatingBody } from '@vekt/shared';
import { ApiError } from '../session';

export type GradeVote = -1 | 0 | 1;

/** Shown in place of the crowd's numbers until enough other climbers have voted. Never says how many are in. */
export const SHOWS_ONCE = `Shows once ${RATING_MIN_VOTES} other climbers have voted`;

/** Under the stars once rated: the average once 3 others have voted, else when it shows. Null before the viewer has rated stars. */
export function starsLine(s: ClimbRating['stars']): string | null {
  if (!s) return null;
  if (s.othersNeeded > 0 || s.average === null) return SHOWS_ONCE;
  return `Average ${s.average.toFixed(1)}`;
}

export type SpreadRow = { key: 'softer' | 'asSet' | 'harder'; label: string; count: number; pct: number };

/** Three rows (label, count, bar width as a percent of the largest count), or null while the crowd numbers are hidden. */
export function spreadRows(g: ClimbRating['grade']): SpreadRow[] | null {
  if (!g || g.softer === null || g.asSet === null || g.harder === null) return null;
  const rows = [
    { key: 'softer', label: 'Softer', count: g.softer },
    { key: 'asSet', label: 'As set', count: g.asSet },
    { key: 'harder', label: 'Harder', count: g.harder },
  ] as const;
  const top = Math.max(...rows.map((r) => r.count), 0);
  return rows.map((r) => ({ ...r, pct: top === 0 ? 0 : Math.round((r.count / top) * 100) }));
}

/** Over the spread once voted: "Climbers' votes" when the rows show; until then the shows-once line. */
export function spreadLine(g: ClimbRating['grade']): string | null {
  if (!g) return null;
  return spreadRows(g) ? "Climbers' votes" : SHOWS_ONCE;
}

/** What a tap sends: only the tapped part, as the value or null (clear) when it is already the saved one. */
export function nextBody(mine: ClimbRating['mine'], change: { stars: number } | { gradeVote: GradeVote }): RatingBody {
  if ('stars' in change) return { stars: change.stars === (mine?.stars ?? null) ? null : (change.stars as RatingBody['stars']) };
  return { gradeVote: change.gradeVote === (mine?.gradeVote ?? null) ? null : change.gradeVote };
}

/** The viewer's own answer as the page will show it before the server replies: the saved one with the sent part changed. */
export function optimisticMine(mine: ClimbRating['mine'], body: RatingBody): ClimbRating['mine'] {
  const stars = body.stars !== undefined ? body.stars : (mine?.stars ?? null);
  const gradeVote = body.gradeVote !== undefined ? body.gradeVote : (mine?.gradeVote ?? null);
  return stars === null && gradeVote === null ? null : { stars, gradeVote };
}

/** Numbers requests as they go out; only the newest may write the cache or show an error. */
export function latestGate() {
  let n = 0;
  return { next: () => ++n, isLatest: (id: number) => id === n };
}

export const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

/** The plain reason for a failed save, by the server's status; the connection line for anything else. */
export function saveErrorFor(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 409 && e.code === 'grade_hidden') return "Grades aren't open for voting on this climb yet.";
    if (e.status === 403) return 'You need a send of this climb to rate it.';
    if (e.status === 429) return 'Too many changes. Try again in a little while.';
  }
  return SAVE_FAILED;
}
