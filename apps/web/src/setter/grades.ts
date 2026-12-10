// Grades as setters pick them: V0–V17 on a boulder wall, 5.Intro–5.14d on a rope wall, or none (V? / 5.?, as Plastic did for the comp climbs).
import { MAX_BOULDER_GRADE, ROPE_GRADES, gradeLabelOf, type WallKind } from '@vekt/shared';

export const gradeLabel = (grade: number | null, kind: WallKind = 'boulder'): string => gradeLabelOf(grade, kind);

/** How a line names one climb: "Red V4 on Hummingbird 7" (the colour as the colour list has it, left out when unknown). */
export const climbName = (c: { colorId: string | null; grade: number | null }, colors: ReadonlyMap<string, { name: string }>, kind: WallKind, wallName: string): string =>
  [colors.get(c.colorId ?? '')?.name, gradeLabel(c.grade, kind), 'on', wallName].filter(Boolean).join(' ');

/** Every grade a climb can have, easiest first. */
export const GRADES: number[] = Array.from({ length: MAX_BOULDER_GRADE + 1 }, (_, g) => g);

const ROPE_GRADE_NUMBERS: number[] = ROPE_GRADES.map((_, g) => g);

/** Every grade a climb on this kind of wall can have, easiest first. */
export const gradesFor = (kind: WallKind): number[] => (kind === 'rope' ? ROPE_GRADE_NUMBERS : GRADES);

/** "1 climb", "3 climbs". */
export const nClimbs = (n: number) => `${n} climb${n === 1 ? '' : 's'}`;
