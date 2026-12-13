// A gym's practice copy (plan row 1.20): its own gym row whose slug is the real gym's plus "-practice". The slug is the
// mark: it is never a GymSlug, so the Plastic sync's rotation and the climber routes that check `isGymSlug` never reach
// it. A copy that "Copy the real gym again" replaced keeps its rows under a shelved slug ("sst-practice-old-<time>").
const MARK = '-practice';

/** The slug of a gym's current practice copy. */
export const practiceSlug = (realSlug: string): string => `${realSlug}${MARK}`;

/** True for any practice copy, current or shelved. */
export const isPracticeSlug = (slug: string): boolean => slug.includes(MARK);

/** True for a practice copy that has been replaced: nothing opens it any more. */
export const isShelvedPracticeSlug = (slug: string): boolean => isPracticeSlug(slug) && !slug.endsWith(MARK);

/** The real gym behind a practice copy's slug; a real gym's slug comes back unchanged. */
export const realGymSlug = (slug: string): string => (isPracticeSlug(slug) ? slug.slice(0, slug.indexOf(MARK)) : slug);

/** A practice copy's name: "Silver Street (practice)". */
export const practiceName = (realName: string): string => `${realName} (practice)`;

/** For SQL: true for a gym row that is not a practice copy. `col` is the slug column. */
export const realGymSql = (col = 'slug'): string => `${col} NOT LIKE '%${MARK}%'`;
