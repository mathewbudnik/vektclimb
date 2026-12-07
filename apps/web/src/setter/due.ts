// Wording for the what's-due list.
import type { SetterDue } from '@vekt/shared';

export type DueTone = 'over' | 'soon' | 'ok' | 'none';

export function dueLabel(w: SetterDue['walls'][number]): { text: string; tone: DueTone } {
  if (w.setDate == null) return { text: 'Nothing up', tone: 'over' };
  if (w.rotationWeeks === 0 || w.daysLeft == null) return { text: 'No rotation', tone: 'none' };
  const n = Math.abs(w.daysLeft);
  if (w.daysLeft < 0) return { text: `${n} ${n === 1 ? 'day' : 'days'} over`, tone: 'over' };
  if (w.daysLeft === 0) return { text: 'Due today', tone: 'soon' };
  return { text: `${n} ${n === 1 ? 'day' : 'days'} left`, tone: w.daysLeft <= 7 ? 'soon' : 'ok' };
}
