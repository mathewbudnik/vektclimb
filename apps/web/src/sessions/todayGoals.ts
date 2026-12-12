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

/**
 * The day's three goals at one gym: 3 sends, one send at your grade or harder, one send that counts on a wall.
 * `grade` is your grade as You shows it (`me.grade.consistent`, Kaya's climbing level); null while you're new.
 */
export function todayGoals(sessions: readonly Session[], gym: string, today: string, grade: number | null): Goal[] {
  const s = sessions.find((x) => x.gym === gym && x.day === today);
  const climbs = (s?.climbs ?? []).filter((c) => !c.spray);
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

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The session pill's second line. Game off (`goals` null): "3 sends · 2 tries". Game on: "3 sends · 2 of 3 goals",
 * with tries kept when there are some, since the pill's number counts them ("1 send · 2 tries · 1 of 3 goals").
 */
export function pillLine(sends: number, tries: number, goals: readonly Goal[] | null): string {
  if (!goals) return `${count(sends, 'send', 'sends')} · ${count(tries, 'try', 'tries')}`;
  const parts = [count(sends, 'send', 'sends'), ...(tries > 0 ? [count(tries, 'try', 'tries')] : []), `${goals.filter((g) => g.met).length} of ${goals.length} goals`];
  return parts.join(' · ');
}
