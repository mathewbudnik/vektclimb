// The goal-met line after Done (territory-core plan, step 4): once the server's sessions show a goal of today's met
// by this send, one line says which ("Goal met: 3 sends · 2 of 3 today"). Game on only; nothing before the answer.
import { gymToday } from '../log/checkIn';
import { GYM_TZ } from '../feed/cards/parts';
import { useGameOn } from '../gym/useGameOn';
import { useMe } from '../session';
import { newlyMet, todayGoals } from '../sessions/todayGoals';
import { useSessions } from '../sessions/useSessions';

export function ClimbGoalLine({ gym, before }: { gym: string; before: ReadonlySet<string> }) {
  const gameOn = useGameOn();
  const me = useMe().data;
  const sessions = useSessions(Boolean(me)).data;
  if (!gameOn || !sessions) return null;
  const goals = todayGoals(sessions.sessions, gym, gymToday(GYM_TZ), me?.grade.consistent ?? null);
  const fresh = newlyMet(goals, before);
  if (fresh.length === 0) return null;
  const done = goals.filter((g) => g.met).length;
  return (
    <p data-goal-met className="text-[14px] text-fg tabular-nums">
      {fresh.length === 1 ? 'Goal met' : 'Goals met'}: {fresh.map((g) => g.label).join(', ')} · {done} of {goals.length} today
    </p>
  );
}
