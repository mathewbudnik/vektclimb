// Today's goals, listed on today's own session page, the page the session pill opens (territory-core plan, step 4).
// The parent shows it with the game on, for your own session of today only.
import { RemixIcon } from '../design/remixIcons';
import { useMe } from '../session';
import { todayGoals } from './todayGoals';
import { useSessions } from './useSessions';

export function TodayGoalsList({ gym, day }: { gym: string; day: string }) {
  const me = useMe().data;
  const sessions = useSessions(Boolean(me)).data;
  if (!me || !sessions) return null;
  const goals = todayGoals(sessions.sessions, gym, day, me.grade.consistent);
  const done = goals.filter((g) => g.met).length;
  return (
    <section aria-label="Today's goals" data-today-goals className="flex flex-col px-4 pt-4 pb-2">
      <h2 className="flex items-baseline justify-between text-[15px] font-semibold">
        Today's goals
        <span className="text-[13px] font-normal text-fg-muted tabular-nums">
          {done} of {goals.length}
        </span>
      </h2>
      <ul className="flex flex-col pt-1">
        {goals.map((g) => (
          <li key={g.id} data-goal={g.id} data-met={g.met ? '' : undefined} className="flex min-h-11 items-center gap-2.5 text-[15px]">
            <span className={`grid size-5 shrink-0 place-items-center rounded-full ${g.met ? 'bg-yours text-bg' : 'border border-hair-strong'}`}>
              {g.met && <RemixIcon name="check" className="size-3.5" />}
            </span>
            <span className={g.met ? 'text-fg' : 'text-fg-muted'}>{g.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
