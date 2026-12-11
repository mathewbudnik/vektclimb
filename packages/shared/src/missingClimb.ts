// K23: a climber tells the gym team a climb on a wall isn't in the app. Lands in the reports table as 'missing_climb'.
import { z } from 'zod';
import { GymSlugSchema, REPORT_NOTE_MAX } from './api';
import { BLANK_LOOKING } from './gymPage';

export const MISSING_CLIMB_NOTE_MAX = REPORT_NOTE_MAX;
/** Empty is fine (no note). Otherwise K14's rule: only \n and U+200D among control and format characters, and something visible. */
const noteOk = (n: string) =>
  n === '' || (!/[\p{Cc}\p{Cf}]/u.test(n.replace(/[\n‍]/g, '')) && /[\p{L}\p{N}\p{P}\p{S}]/u.test(n.replace(BLANK_LOOKING, '')));
export const MissingClimbReportSchema = z.object({
  gym: GymSlugSchema,
  wallId: z.string().min(1).max(64),
  note: z.string().trim().max(MISSING_CLIMB_NOTE_MAX).refine(noteOk).optional(),
});
export type MissingClimbReport = z.infer<typeof MissingClimbReportSchema>;
