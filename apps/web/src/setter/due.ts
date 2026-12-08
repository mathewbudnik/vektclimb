// How a wall's age reads on the home list and the plan: plain facts, never a deadline. The colour lives in the
// age dot beside it (ageTone); the words only step from muted (fresh) to bold (orange or red).
import { ageTone, ageWords, type SetterDue } from '@vekt/shared';

export type AgeTone = 'strong' | 'muted';

export function ageLabel(w: SetterDue['walls'][number]): { text: string; tone: AgeTone } {
  if (w.setDate == null || w.ageDays == null) return { text: 'Nothing up', tone: 'muted' };
  if (!(w.rotationWeeks > 0)) return { text: `${ageWords(w.ageDays)}, no rotation`, tone: 'muted' };
  return { text: ageWords(w.ageDays), tone: ageTone(w.ageDays, w.rotationWeeks, w.limitWeeks) === 'none' ? 'muted' : 'strong' };
}
