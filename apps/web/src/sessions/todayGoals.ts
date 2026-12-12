// Today's goals (territory-core plan, step 4; Duolingo's daily quests): three per gym day, read only from the server's
// sessions, so they reset at the gym's midnight with the day itself. Shown with the game on only.
import type { Sessions } from '@vekt/shared';

type Session = Sessions['sessions'][number];

export type Goal = { id: 'sends' | 'grade' | 'wall'; label: string; met: boolean };

export const GOAL_SENDS = 3;

/** "V5" → 5; anything else (spray problems, blanks) → null. */
const vOf = (grade: string): number | null => {
  const m = /^V(\d+)/.exec(grade);
  return m ? Number(m[1]) : null;
};

/** Your grade: the hardest V grade you sent at this gym on an earlier day in the sessions window. Null before any. */
export function yourGrade(sessions: readonly Session[], gym: string, today: string): number | null {
  let best: number | null = null;
  for (const s of sessions) {
    if (s.gym !== gym || s.day >= today) continue;
    for (const c of s.climbs) {
      const v = c.spray ? null : vOf(c.grade);
      if (v !== null && (best === null || v > best)) best = v;
    }
  }
  return best;
}

/** The day's three goals at one gym: 3 sends, one send at your grade or harder, one send that counts on a wall. */
export function todayGoals(sessions: readonly Session[], gym: string, today: string): Goal[] {
  const s = sessions.find((x) => x.gym === gym && x.day === today);
  const climbs = (s?.climbs ?? []).filter((c) => !c.spray);
  const grade = yourGrade(sessions, gym, today);
  return [
    { id: 'sends', label: `${GOAL_SENDS} sends`, met: (s?.sends ?? 0) >= GOAL_SENDS },
    grade === null
      ? { id: 'grade', label: 'A graded send', met: climbs.some((c) => vOf(c.grade) !== null) }
      : { id: 'grade', label: `A V${grade} or harder`, met: climbs.some((c) => (vOf(c.grade) ?? -1) >= grade) },
    { id: 'wall', label: 'A send that counts on a wall', met: climbs.some((c) => c.scored) },
  ];
}

/** Goals met now that weren't in `before` (the ids met when Done was tapped). */
export const newlyMet = (goals: readonly Goal[], before: ReadonlySet<string>): Goal[] => goals.filter((g) => g.met && !before.has(g.id));
