// /setter/$gym/calendar?month=YYYY-MM: a month of planned resets, who is off and tasks due. Tap a day for its panel.
// The calendar only reads; planning a day still happens on the Plan screen.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import type { SetterCalendar, SetterGym, SetterTask } from '@vekt/shared';
import { call, myStaffId, useCalendar, useRefreshSetter, useSetterDue, useSetterGym, useSetterMe, useTasks, wallLabel } from './api';
import { dayLabel, dueText, monthGrid, monthOf, shiftMonth } from './calendar';
import { Note, SetterShell } from './SetterShell';

type CalDay = SetterCalendar['days'][number];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthTitle = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const MAX_DOTS = 3;
const linkPill = 'vekt-press inline-flex min-h-11 items-center self-start rounded-full border border-hair px-4 text-[15px] font-semibold';

function Cell({ day, inMonth, today, selected, info, onPick }: { day: string; inMonth: boolean; today: boolean; selected: boolean; info: CalDay | undefined; onPick: () => void }) {
  const sets = info?.sets.length ?? 0;
  const off = info?.off.length ?? 0;
  const tasks = info?.tasks ?? 0;
  const due = info?.due.length ?? 0;
  const said = [
    sets > 0 && `${sets} ${sets === 1 ? 'wall' : 'walls'} being set`,
    due > 0 && `${due} ${due === 1 ? 'wall' : 'walls'} due`,
    off > 0 && `${off} off`,
    tasks > 0 && `${tasks} ${tasks === 1 ? 'task' : 'tasks'} due`,
  ].filter(Boolean).join(', ');
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      aria-label={`${dayLabel(day, 'long')}${said ? `: ${said}` : ''}`}
      className={`flex min-h-[3.75rem] min-w-0 flex-col items-center gap-1 border-b border-r border-hair px-0.5 py-1 lg:min-h-24 lg:items-start lg:px-2 lg:py-2 ${inMonth ? '' : 'text-fg-muted opacity-50'} ${selected ? 'bg-tile' : ''}`}
    >
      <span className={`grid size-6 place-items-center rounded-full text-[13px] font-semibold tabular-nums ${today ? 'border-2 border-fg' : ''}`}>{Number(day.slice(8))}</span>
      {sets > 0 && (
        <span className="flex items-center gap-0.5" aria-hidden="true">
          {Array.from({ length: Math.min(sets, MAX_DOTS) }, (_, i) => (
            <span key={i} className="size-1.5 rounded-full bg-fg-muted" />
          ))}
          {sets > MAX_DOTS && <span className="text-[10px] font-semibold leading-none">+{sets - MAX_DOTS}</span>}
        </span>
      )}
      {(due > 0 || off > 0 || tasks > 0) && (
        <span className="flex flex-wrap items-center justify-center gap-1 text-[10px] font-semibold leading-none text-fg-muted lg:justify-start" aria-hidden="true">
          {due > 0 && <span className="text-ink-vermilion-text">due</span>}
          {off > 0 && <span className="rounded-sm border border-hair-strong px-0.5">off</span>}
          {tasks > 0 && <span className="rounded-sm bg-tile px-1 py-0.5 text-fg">{tasks}</span>}
        </span>
      )}
    </button>
  );
}

function OffToggle({ slug, staffId, day, name, off, label }: { slug: string; staffId: string; day: string; name: string; off: boolean; label: string }) {
  const refresh = useRefreshSetter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const toggle = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await call('PUT', `/gyms/${slug}/days-off`, { staffId, day, off: !off });
      await refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col">
      <button type="button" role="switch" aria-checked={off} aria-label={`${label} ${name}`} disabled={busy} onClick={toggle} className="flex min-h-11 items-center justify-between gap-3 text-left text-[15px] disabled:opacity-40">
        <span className="font-semibold">{name}</span>
        <span className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${off ? 'border-fg bg-fg text-bg' : 'border-hair-strong text-fg-muted'}`}>{off ? 'Off' : 'Working'}</span>
      </button>
      {failed && <span className="text-[13px] text-ink-vermilion-text" role="alert">That didn’t save. Try again.</span>}
    </div>
  );
}

const Heading = ({ children }: { children: string }) => <h3 className="text-[15px] font-semibold">{children}</h3>;

function DayPanel({ g, day, info, names, myId, tasks, tasksFailed, todayDay }: { g: SetterGym; day: string; info: CalDay | undefined; names: Record<string, string>; myId: string | undefined; tasks: SetterTask[]; tasksFailed: boolean; todayDay: string }) {
  const staffName = new Map(g.staff.map((s) => [s.id, s.name]));
  const nameOf = (id: string) => staffName.get(id) ?? names[id] ?? 'Someone';
  const offIds = info?.off ?? [];
  const sets = info?.sets ?? [];
  const mine = g.staff.find((s) => s.id === myId);
  const toggles = g.role === 'admin' ? g.staff : mine ? [mine] : [];
  return (
    <section aria-label={dayLabel(day, 'long')} className="flex flex-col gap-5 border-t border-hair px-4 py-5 lg:px-8">
      <h2 className="text-[17px] font-semibold">{dayLabel(day, 'long')}</h2>

      <div className="flex flex-col gap-2">
        <Heading>Sets</Heading>
        {sets.length === 0 ? (
          <p className="text-[15px] text-fg-muted">Nothing planned.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {sets.map((s) => (
              <li key={s.wallId} className="flex items-baseline justify-between gap-3 text-[15px]">
                <span className="font-semibold">{wallLabel(g.slug, s.wallName)}</span>
                <span className="text-right text-[13px] text-fg-muted">{s.status === 'pending' ? 'Planned' : 'Live'} · {s.taken} of {s.slots} taken</span>
              </li>
            ))}
          </ul>
        )}
        {(info?.due.length ?? 0) > 0 && (
          <p className="text-[15px]">
            <span className="font-semibold">Due: </span>
            {info!.due.map((name, i) => {
              const wall = g.walls.find((w) => wallLabel(g.slug, w.name) === name);
              return (
                <span key={name}>
                  {i > 0 && ', '}
                  {wall ? (
                    <Link to="/setter/$gym/wall/$wall" params={{ gym: g.slug, wall: wall.id }} className="underline underline-offset-2">
                      {name}
                    </Link>
                  ) : (
                    name
                  )}
                </span>
              );
            })}
          </p>
        )}
        {sets.length > 0 ? (
          <Link to="/setter/$gym/day/$date" params={{ gym: g.slug, date: day }} className={linkPill}>
            Open the board
          </Link>
        ) : (
          g.runByVekt && (
            <Link to="/setter/$gym/plan" params={{ gym: g.slug }} search={{ date: day }} className={linkPill}>
              Plan this day
            </Link>
          )
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Heading>Off</Heading>
        {offIds.length === 0 ? <p className="text-[15px] text-fg-muted">Nobody is off.</p> : <p className="text-[15px]">{offIds.map(nameOf).join(', ')}</p>}
        {info?.conflicts.map((c) => (
          <p key={c} className="text-[15px] font-semibold text-ink-vermilion-text">{c}</p>
        ))}
        <div className="flex flex-col divide-y divide-hair">
          {toggles.map((s) => (
            <OffToggle key={s.id} slug={g.slug} staffId={s.id} day={day} name={s.id === myId ? `${s.name} (you)` : s.name} off={offIds.includes(s.id)} label={s.id === myId ? 'I’m off on' : 'Off on'} />
          ))}
        </div>
        {toggles.length === 0 && <p className="text-[13px] text-fg-muted">Ask a head setter to add you to this gym’s team.</p>}
      </div>

      <div className="flex flex-col gap-2">
        <Heading>Tasks due</Heading>
        {tasksFailed ? (
          <p className="text-[15px] text-ink-vermilion-text" role="alert">The tasks didn’t load. Reload and try again.</p>
        ) : tasks.length === 0 ? (
          <p className="text-[15px] text-fg-muted">No tasks due.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {tasks.map((t) => {
              const due = dueText(t.dueDay, todayDay);
              return (
                <li key={t.id} className="flex items-baseline justify-between gap-3 text-[15px]">
                  <span className="min-w-0 truncate font-semibold">{t.title}</span>
                  {due.over && <span className="shrink-0 text-[13px] font-semibold text-ink-vermilion-text">{due.text}</span>}
                </li>
              );
            })}
          </ul>
        )}
        <Link to="/setter/$gym/tasks" params={{ gym: g.slug }} className="inline-flex min-h-11 items-center self-start text-[15px] font-semibold underline">
          All tasks
        </Link>
      </div>
    </section>
  );
}

function CalendarBody({ g, month, todayDay, myId }: { g: SetterGym; month: string; todayDay: string; myId: string | undefined }) {
  const navigate = useNavigate();
  const weeks = monthGrid(month);
  const cal = useCalendar(g.slug, weeks[0]![0]!, weeks.at(-1)![6]!);
  const tasks = useTasks(g.slug, true);
  // While the next month loads, the last one's marks stay.
  const last = useRef<typeof cal.data>(undefined);
  if (cal.data) last.current = cal.data;
  const calData = cal.data ?? last.current;
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? (monthOf(todayDay) === month ? todayDay : null);
  const go = (m: string) => {
    setPicked(null);
    void navigate({ to: '/setter/$gym/calendar', params: { gym: g.slug }, search: { month: m }, replace: true });
  };
  const byDay = new Map(calData?.days.map((d) => [d.day, d]));
  const arrow = 'grid size-11 place-items-center rounded-full text-[22px] leading-none hover:bg-tile';
  return (
    <div className="lg:max-w-[980px]">
      <div className="flex items-center justify-between px-2 py-2 lg:px-6">
        <button type="button" className={arrow} aria-label="Previous month" onClick={() => go(shiftMonth(month, -1))}>
          ‹
        </button>
        <div className="flex items-center gap-2">
          <h2 className="text-[17px] font-semibold">{monthTitle(month)}</h2>
          {month !== monthOf(todayDay) && (
            <button type="button" className="min-h-11 px-2 text-[13px] font-semibold underline" onClick={() => go(monthOf(todayDay))}>
              This month
            </button>
          )}
        </div>
        <button type="button" className={arrow} aria-label="Next month" onClick={() => go(shiftMonth(month, 1))}>
          ›
        </button>
      </div>
      {cal.isError && <Note>The calendar didn’t load. Reload and try again.</Note>}
      <div className="grid grid-cols-7 border-l border-t border-hair" role="group" aria-label={monthTitle(month)}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="border-b border-r border-hair py-1 text-center text-[12px] font-semibold text-fg-muted">
            {w}
          </span>
        ))}
        {weeks.flat().map((d) => (
          <Cell key={d} day={d} inMonth={monthOf(d) === month} today={d === todayDay} selected={d === selected} info={byDay.get(d)} onPick={() => setPicked(d)} />
        ))}
      </div>
      {cal.data && !cal.isFetching && cal.data.days.length === 0 && <p className="px-4 pt-3 text-[15px] text-fg-muted lg:px-8">Nothing is planned in this month.</p>}
      {selected ? (
        <DayPanel g={g} day={selected} info={byDay.get(selected)} names={calData?.names ?? {}} myId={myId} tasks={(tasks.data?.tasks ?? []).filter((t) => t.dueDay === selected)} tasksFailed={tasks.isError} todayDay={todayDay} />
      ) : (
        <p className="px-4 py-5 text-[15px] text-fg-muted lg:px-8">Tap a day to see what’s on it.</p>
      )}
    </div>
  );
}

export function CalendarScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const { month: picked } = useSearch({ strict: false }) as { month?: string };
  const gym = useSetterGym(slug);
  const due = useSetterDue(slug);
  const me = useSetterMe();
  const title = 'Calendar';
  if (gym.isPending || due.isPending || me.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!due.data) return <SetterShell gym={shell} title={title}><Note>The calendar didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell gym={shell} title={title}>
      <CalendarBody key={slug} g={g} month={picked ?? monthOf(due.data.today)} todayDay={due.data.today} myId={myStaffId(me.data?.email, g.staff)} />
    </SetterShell>
  );
}
