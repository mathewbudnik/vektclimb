// Grades as setters pick them: V0–V17, or none (shown as V?, as Plastic did for the comp climbs).
import { MAX_BOULDER_GRADE, gradeLabelOf, type WallKind } from '@vekt/shared';

export const gradeLabel = (grade: number | null, kind: WallKind = 'boulder'): string => gradeLabelOf(grade, kind);

/** Every grade a climb can have, easiest first. */
export const GRADES: number[] = Array.from({ length: MAX_BOULDER_GRADE + 1 }, (_, g) => g);

/** "1 climb", "3 climbs". */
export const nClimbs = (n: number) => `${n} climb${n === 1 ? '' : 's'}`;
