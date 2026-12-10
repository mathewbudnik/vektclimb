// Pure helpers for the climb page's stars and grade vote (K7): the lines of text, the bars, and what a tap sends.
import { RATING_MIN_VOTES, type ClimbRating, type RatingBody } from '@vekt/shared';

export type GradeVote = -1 | 0 | 1;

const plural = (n: number) => `${n} ${n === 1 ? 'climber' : 'climbers'}`;

/** Under the stars once rated: the average from 3 votes, else how many are in. Null before the viewer has rated stars. */
export function starsLine(s: ClimbRating['stars']): string | null {
  if (!s) return null;
  if (s.votes < RATING_MIN_VOTES || s.average === null) return `${s.votes} of ${RATING_MIN_VOTES} votes in`;
  return `Average ${s.average.toFixed(1)} from ${plural(s.votes)}`;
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

/** Under the options once voted: "Climbers' votes" rows come from spreadRows; below 3 votes this line stands in. */
export function spreadLine(g: ClimbRating['grade']): string | null {
  if (!g) return null;
  return spreadRows(g) ? "Climbers' votes" : `${g.votes} of ${RATING_MIN_VOTES} votes in`;
}

/** What a tap sends: the tapped value, or null (clear) when it is already the saved one. The other part is kept. */
export function nextBody(mine: ClimbRating['mine'], change: { stars: number } | { gradeVote: GradeVote }): RatingBody {
  const stars = (mine?.stars ?? null) as RatingBody['stars'];
  const gradeVote = (mine?.gradeVote ?? null) as RatingBody['gradeVote'];
  if ('stars' in change) return { stars: change.stars === stars ? null : (change.stars as RatingBody['stars']), gradeVote };
  return { stars, gradeVote: change.gradeVote === gradeVote ? null : change.gradeVote };
}

/** The viewer's own answer as the page will show it before the server replies. */
export const optimisticMine = (body: RatingBody): ClimbRating['mine'] =>
  body.stars === null && body.gradeVote === null ? null : { stars: body.stars, gradeVote: body.gradeVote };
