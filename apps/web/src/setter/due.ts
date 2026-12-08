// Wording for the what's-due list. The tone follows the set's age (ageTone): the age chip beside the label
// carries the colour, the label only steps up from muted (fresh) to bold (orange) to red (past the rotation).
import { ageTone, type SetterDue } from '@vekt/shared';

export type DueTone = 'over' | 'soon' | 'ok' | 'none';

const BY_AGE = { none: 'ok', orange: 'soon', red: 'over' } as const;

export function dueLabel(w: SetterDue['walls'][number]): { text: string; tone: DueTone } {
  if (w.setDate == null) return { text: 'Nothing up', tone: 'none' };
  if (w.rotationWeeks === 0 || w.daysLeft == null) return { text: 'No rotation', tone: 'none' };
  const tone = BY_AGE[ageTone(w.ageDays, w.rotationWeeks, w.limitWeeks)];
  const n = Math.abs(w.daysLeft);
  if (w.daysLeft < 0) return { text: `${n} ${n === 1 ? 'day' : 'days'} over`, tone };
  if (w.daysLeft === 0) return { text: 'Due today', tone };
  return { text: `${n} ${n === 1 ? 'day' : 'days'} left`, tone };
}
