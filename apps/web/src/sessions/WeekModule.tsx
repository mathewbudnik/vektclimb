// You: the weekly module (goal-streak v2). Header, goal ring and hero line, the M–S day strip,
// the week's stats against the week before, and the last 12 weeks as bars you can tap to show that week.
import type { Week, Weeks } from '@vekt/shared';
import { useState, type KeyboardEvent } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { clampToWeek, dayMonth, delta, heroLine, pendingLabel, rangeLabel, streakRun, weekDays, weekdayShort, weekOfLabel } from './weekCopy';
import { GoalSheet } from './GoalSheet';
import { useWeeks } from './useWeeks';

const textButton = 'vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4';
const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The device's date as YYYY-MM-DD: the climber's today, for the day strip's ring. */
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function Ring({ n, goal }: { n: number; goal: number }) {
  const size = 64;
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, n / goal);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${n} of ${goal} sessions`} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--tile)" strokeWidth="7" />
      {n > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--bar)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${c * f} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
      <text x="50%" y="54%" textAnchor="middle" dominantBaseline="middle" fontSize="15" fontWeight="600" fill="var(--fg)" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {n}/{goal}
      </text>
    </svg>
  );
}

function DayStrip({ week, past }: { week: Week; past: boolean }) {
  // The device's date can sit outside the shown week (timezone, midnight); keep one day ringed.
  // A past week has no today: every unclimbed day in it is behind.
  const today = past ? '9999-12-31' : clampToWeek(localToday(), week.weekStart);
  const climbed = new Set(week.sessionDays.map((s) => s.day));
  return (
    <ul data-week-days className="mt-4 grid grid-cols-7 text-center">
      {weekDays(week.weekStart).map((day, i) => {
        const on = climbed.has(day);
        const isToday = day === today;
        const state = on ? 'climbed' : isToday ? '' : day < today ? 'no climb' : 'still to come';
        const label = [WEEKDAYS[i], isToday ? 'today' : '', state].filter(Boolean).join(', ');
        const look = on
          ? `bg-indigo text-on-accent ${isToday ? 'ring-2 ring-fg ring-offset-2 ring-offset-bg' : ''}`
          : isToday
            ? 'ring-2 ring-inset ring-fg'
            : day < today
              ? 'ring-1 ring-inset ring-hair-strong'
              : 'ring-1 ring-inset ring-hair';
        return (
          <li key={day} className="flex flex-col items-center">
            <span aria-hidden="true" className="text-[12px] text-fg-muted">
              {LETTERS[i]}
            </span>
            <span role="img" aria-label={label} data-day={day} className={`mt-1.5 grid size-[30px] place-items-center rounded-full ${look}`}>
              {on && <RemixIcon name="check" className="size-[18px]" />}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Stats({ week, before, picked }: { week: Week; before: Week | undefined; picked: boolean }) {
  const h = week.hardest;
  const stats = [
    { key: 'sends', label: 'Sends', value: String(week.sends), note: before ? delta(week.sends, before.sends, picked) : '' },
    { key: 'flashes', label: 'Flashes', value: String(week.flashes), note: before ? delta(week.flashes, before.flashes, picked) : '' },
    { key: 'hardest', label: 'Hardest', value: h ? `V${h.grade}` : '–', note: h ? `${h.wall}, ${weekdayShort(h.day)}` : '' },
  ];
  return (
    <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-hair pt-3.5">
      {stats.map((s) => (
        <div key={s.key} data-week-stat={s.key} className="flex min-w-0 flex-col">
          <dt className="text-[13px] text-fg-muted">{s.label}</dt>
          <dd className="text-[22px] leading-tight font-semibold tabular-nums">{s.value}</dd>
          {s.note && <dd className="text-[12px] text-fg-muted tabular-nums">{s.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

const W = 358;
const H = 160;
const TOP = 36;
const BASE = 118;
const BW = 18;
const AXIS = 30;

function Chart({ data, picked, onPick }: { data: Weeks; picked: number; onPick: (i: number) => void }) {
  const { weeks, goal, streak } = data;
  const last = weeks.length - 1;
  const max = Math.max(5, goal ?? 0, ...weeks.map((w) => w.sessions));
  const y = (v: number) => BASE - (v / max) * (BASE - TOP);
  const gap = (W - AXIS - BW * weeks.length) / Math.max(1, weeks.length - 1);
  const x = (i: number) => i * (BW + gap);
  const grid: number[] = [];
  for (let g = 0; g <= max; g += 2) grid.push(g);
  const run = streakRun(weeks, streak);
  const runLabel = goal !== null ? `${streak}-week streak` : `${streak} ${streak === 1 ? 'week' : 'weeks'} in a row`;

  const keyPick = (i: number) => (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onPick(i);
  };

  return (
    <div data-week-chart className="mt-4 border-t border-hair pt-3.5">
      <div className="flex justify-between text-[13px] text-fg-muted">
        <span>Sessions, last 12 weeks</span>
        <span>Tap a week</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Sessions, last 12 weeks" className="mt-1 block h-auto w-full" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {grid.map((g) => (
          <g key={g} aria-hidden="true" pointerEvents="none">
            <line x1={0} x2={W - AXIS} y1={y(g)} y2={y(g)} stroke="var(--hair)" />
            {g !== goal && (
              <text x={W} y={y(g) + 4} fontSize="11" fill="var(--fg-muted)" textAnchor="end">
                {g}
              </text>
            )}
          </g>
        ))}
        {run && (
          <g aria-hidden="true" pointerEvents="none">
            <path d={`M${x(run[0])} 24 v-5 H${x(run[1]) + BW} v5`} fill="none" stroke="var(--bar)" strokeWidth="1.5" />
            <text
              x={Math.min(W - AXIS - 45, Math.max(45, (x(run[0]) + x(run[1]) + BW) / 2))}
              y={13}
              fontSize="11"
              fontWeight="600"
              fill="var(--bar)"
              textAnchor="middle"
            >
              {runLabel}
            </text>
          </g>
        )}
        {weeks.map((w, i) => {
          const fill = w.met ? 'var(--bar)' : i === last ? 'color-mix(in srgb, var(--bar) 30%, var(--bg))' : 'var(--hair-strong)';
          const name = i === last ? 'This week' : weekOfLabel(w.weekStart);
          const goalPart = w.goal === null ? '' : w.met ? ', goal met' : ', goal not met';
          const label = `${name}, ${w.sessions} ${w.sessions === 1 ? 'session' : 'sessions'}${goalPart}`;
          return (
            <g key={w.weekStart} role="button" tabIndex={0} aria-label={label} aria-pressed={i === picked} onClick={() => onPick(i)} onKeyDown={keyPick(i)} className="group cursor-pointer outline-none">
              <rect x={x(i) - gap / 2} y={0} width={BW + gap} height={H} fill="transparent" />
              {i === picked && <rect x={x(i) - 4} y={TOP - 6} width={BW + 8} height={BASE - TOP + 6} rx="4" fill="var(--tile)" />}
              <rect x={x(i) - 4} y={TOP - 6} width={BW + 8} height={BASE - TOP + 6} rx="4" fill="none" strokeWidth="2" className="stroke-transparent group-focus-visible:stroke-fg" />
              <rect x={x(i)} y={y(w.sessions)} width={BW} height={Math.max(2, BASE - y(w.sessions))} rx="3" fill={fill} />
            </g>
          );
        })}
        {goal !== null && (
          <g aria-hidden="true" pointerEvents="none">
            <line x1={0} x2={W - AXIS} y1={y(goal)} y2={y(goal)} stroke="var(--fg)" strokeDasharray="3 3" />
            <text x={W} y={y(goal) + 4} fontSize="11" fill="var(--fg)" textAnchor="end">
              Goal
            </text>
          </g>
        )}
        {weeks.map((w, i) =>
          i === last ? (
            <text key={w.weekStart} x={x(i) + BW} y={H - 12} fontSize="11" fill="var(--fg-muted)" textAnchor="end" aria-hidden="true" pointerEvents="none">
              This week
            </text>
          ) : i % 4 === 0 && i < last - 2 ? (
            <text key={w.weekStart} x={x(i)} y={H - 12} fontSize="11" fill="var(--fg-muted)" aria-hidden="true" pointerEvents="none">
              {dayMonth(w.weekStart)}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

/** This week on You. Quiet while loading; one line and Retry on error. */
export function WeekModule({ enabled }: { enabled: boolean }) {
  const q = useWeeks(enabled);
  // The picked week by its Monday, so a refetch that shifts the 12 weeks keeps the pick on the same week.
  const [pickedStart, setPickedStart] = useState<string | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const band = 'border-t-8 border-tile px-4 pt-4 pb-4';

  if (q.isError && !q.data) {
    return (
      <section data-week-module aria-label="This week" className={band}>
        <div role="alert" data-week-error className="flex flex-wrap items-center gap-x-2">
          <p className="text-[15px] leading-[1.4]">Couldn't load this week.</p>
          <button type="button" onClick={() => void q.refetch()} className={textButton}>
            Retry
          </button>
        </div>
      </section>
    );
  }
  if (!q.data || q.data.weeks.length === 0) return null;

  const data = q.data;
  const last = data.weeks.length - 1;
  const found = pickedStart === null ? -1 : data.weeks.findIndex((w) => w.weekStart === pickedStart);
  const shown = found === -1 ? last : found;
  const past = shown !== last;
  const week = data.weeks[shown]!;
  const hero = heroLine(week, data.streak, past);

  return (
    <section data-week-module aria-label="This week" className={band}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">{past ? weekOfLabel(week.weekStart) : 'This week'}</h2>
          <p className="text-[13px] text-fg-muted">{rangeLabel(week.weekStart)}</p>
        </div>
        {past ? (
          <button type="button" data-week-back onClick={() => setPickedStart(null)} className={`${textButton} -mt-3 -mr-2 shrink-0 whitespace-nowrap`}>
            Back to this week
          </button>
        ) : (
          <button type="button" data-goal-open aria-haspopup="dialog" aria-expanded={goalOpen} onClick={() => setGoalOpen(true)} className={`${textButton} -mt-3 -mr-2 shrink-0 whitespace-nowrap`}>
            {data.goal === null && data.nextGoal === null ? 'Set a goal' : 'Edit goal'}
          </button>
        )}
      </div>

      <div data-week-hero className="mt-3.5 flex items-center gap-4">
        {week.goal !== null && <Ring n={week.sessions} goal={week.goal} />}
        <div className="min-w-0">
          <p className="text-[22px] leading-tight font-semibold tabular-nums">{hero.title}</p>
          {hero.sub && <p className="mt-0.5 text-[13px] text-fg-muted tabular-nums">{hero.sub}</p>}
          {!past && data.nextGoal && (
            <p data-week-pending className="mt-0.5 text-[13px] text-fg-muted tabular-nums">
              {pendingLabel(data.nextGoal)}
            </p>
          )}
        </div>
      </div>

      <DayStrip week={week} past={past} />
      <Stats week={week} before={data.weeks[shown - 1]} picked={past} />
      <Chart data={data} picked={shown} onPick={(i) => setPickedStart(data.weeks[i]!.weekStart)} />
      {goalOpen && <GoalSheet weeks={data} onClose={() => setGoalOpen(false)} />}
    </section>
  );
}
