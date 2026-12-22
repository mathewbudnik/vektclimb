// /setter/$gym/calendar?month=YYYY-MM: a month of what's planned: setting days, who is off and tasks. Tap a day for its panel.
// The calendar only reads; planning a day still happens on the Plan screen.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import type { SetterCalendar, SetterGym, SetterTask } from '@vekt/shared';
import { call, myStaffId, useCalendar, useRefreshSetter, useSetterDue, useSetterGym, useSetterMe, useTasks, wallLabel } from './api';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';
import { offersPlanEmptyDay } from './assignment';
import { dayLabel, monthGrid, monthOf, shiftMonth } from './calendar';
import { Rows, caption, chip, glassLink, rowLight, sectionTitle, switchInput } from './fields';
import { nClimbs } from './grades';
import { Note, SetterShell } from './SetterShell';

type CalDay = SetterCalendar['days'][number];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthTitle = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const MAX_DOTS = 3;

function Cell({ day, inMonth, today, selected, info, onPick }: { day: string; inMonth: boolean; today: boolean; selected: boolean; info: CalDay | undefined; onPick: () => void }) {
  const sets = info?.sets.length ?? 0;
  const off = info?.off.length ?? 0;
  const tasks = info?.tasks ?? 0;
  const said = [
    sets > 0 && `${sets} ${sets === 1 ? 'wall' : 'walls'} being set`,
    off > 0 && `${off} off`,
    tasks > 0 && `${tasks} ${tasks === 1 ? 'task' : 'tasks'}`,
  ].filter(Boolean).join(', ');
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      aria-label={`${dayLabel(day, 'long')}${said ? `: ${said}` : ''}`}
      className={`flex min-h-[3.75rem] min-w-0 cursor-pointer flex-col items-center gap-1 rounded-[14px] px-0.5 py-1 lg:min-h-24 lg:px-2 lg:py-2 ${inMonth ? '' : 'opacity-40'}`}
    >
      <span
        className={`grid size-8 place-items-center rounded-full text-[15px] font-semibold tabular-nums transition-colors ${selected ? 'bg-fg text-bg' : today ? 'text-[color:var(--setter-accent)]' : ''}`}
      >
        {Number(day.slice(8))}
      </span>
      {sets > 0 && (
        <span className="flex items-center gap-0.5" aria-hidden="true">
          {Array.from({ length: Math.min(sets, MAX_DOTS) }, (_, i) => (
            <span key={i} className="size-1.5 rounded-full bg-[var(--setter-accent)]" />
          ))}
          {sets > MAX_DOTS && <span className="text-[10px] font-semibold leading-none">+{sets - MAX_DOTS}</span>}
        </span>
      )}
      {(off > 0 || tasks > 0) && (
        <span className="flex flex-wrap items-center justify-center gap-1 text-[10px] font-semibold leading-none text-fg-muted" aria-hidden="true">
          {off > 0 && <span>off</span>}
          {tasks > 0 && <span className="rounded-full bg-white/[0.1] px-1.5 py-0.5 text-fg tabular-nums">{tasks}</span>}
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
      <label {...rowLight} className="vekt-glass-row flex min-h-[50px] cursor-pointer items-center gap-3 px-4 text-left text-[16px] has-[:disabled]:cursor-default">
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="text-[15px] text-fg-muted">{off ? 'Off' : 'Working'}</span>
        <input type="checkbox" role="switch" aria-label={`${label} ${name}`} className={switchInput} checked={off} disabled={busy} onChange={() => void toggle()} />
      </label>
      {failed && <span className="px-4 pb-2 text-[13px] text-ink-vermilion-text" role="alert">That didn’t save. Try again.</span>}
    </div>
  );
}

const Heading = ({ children }: { children: string }) => <h3 className={`px-1 ${caption}`}>{children}</h3>;

function DayPanel({ g, day, info, names, myId, tasks, tasksFailed }: { g: SetterGym; day: string; info: CalDay | undefined; names: Record<string, string>; myId: string | undefined; tasks: SetterTask[]; tasksFailed: boolean }) {
  const staffName = new Map(g.staff.map((s) => [s.id, s.name]));
  const nameOf = (id: string) => staffName.get(id) ?? names[id] ?? 'Someone';
  const offIds = info?.off ?? [];
  const sets = info?.sets ?? [];
  const mine = g.staff.find((s) => s.id === myId);
  const toggles = g.role === 'admin' ? g.staff : mine ? [mine] : [];
  return (
    <section aria-label={dayLabel(day, 'long')} className="flex flex-col gap-6 px-4 pt-4 pb-8 lg:px-8">
      <h2 className={sectionTitle}>{dayLabel(day, 'long')}</h2>

      <div className="flex flex-col gap-2">
        <Heading>Sets</Heading>
        {sets.length === 0 ? (
          <p className="text-[15px] text-fg-muted">Nothing planned.</p>
        ) : (
          <Rows>
            {sets.map((s) => (
              <div key={s.wallId} className="flex min-h-[50px] items-center justify-between gap-3 px-4 text-[16px]">
                <span className="truncate">{wallLabel(g.slug, s.wallName)}</span>
                <span className="shrink-0 text-right text-[13px] text-fg-muted">{s.status === 'pending' ? `Planned · ${s.taken} of ${s.slots} taken` : `Live · ${nClimbs(s.slots)}`}</span>
              </div>
            ))}
          </Rows>
        )}
        {sets.length > 0 ? (
          <Link to="/setter/$gym/day/$date" params={{ gym: g.slug, date: day }} className={`${glassLink} self-start`}>
            Open the board
          </Link>
        ) : (
          offersPlanEmptyDay(g.slug, g.runByVekt) && (
            <Link to="/setter/$gym/plan" params={{ gym: g.slug }} search={{ date: day }} className={`${glassLink} self-start`}>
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
        <Rows>
          {toggles.map((s) => (
            <OffToggle key={s.id} slug={g.slug} staffId={s.id} day={day} name={s.id === myId ? `${s.name} (you)` : s.name} off={offIds.includes(s.id)} label={s.id === myId ? 'I’m off on' : 'Off on'} />
          ))}
        </Rows>
        {toggles.length === 0 && <p className="text-[13px] text-fg-muted">Ask a head setter to add you to this gym’s team.</p>}
      </div>

      <div className="flex flex-col gap-2">
        <Heading>Tasks</Heading>
        {tasksFailed ? (
          <p className="text-[15px] text-ink-vermilion-text" role="alert">The tasks didn’t load. Reload and try again.</p>
        ) : tasks.length === 0 ? (
          <p className="text-[15px] text-fg-muted">No tasks on this day.</p>
        ) : (
          <Rows>
            {tasks.map((t) => (
              <div key={t.id} className="flex min-h-[50px] items-center px-4 text-[16px]">
                <span className="block min-w-0 truncate">{t.title}</span>
              </div>
            ))}
          </Rows>
        )}
        <Link to="/setter/$gym/tasks" params={{ gym: g.slug }} state={{ from: `/setter/${g.slug}/calendar` }} className={`${glassLink} self-start`}>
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
  return (
    <div className="lg:max-w-[980px]">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2 lg:px-8">
        <GlassButton lens={false} className="size-11 shrink-0" aria-label="Previous month" onClick={() => go(shiftMonth(month, -1))}>
          <RemixIcon name="arrowLeftS" className="size-6" />
        </GlassButton>
        <div className="flex min-w-0 items-center gap-2">
          <h2 className={`${sectionTitle} truncate`}>{monthTitle(month)}</h2>
          {month !== monthOf(todayDay) && (
            <button type="button" className={chip} onClick={() => go(monthOf(todayDay))}>
              This month
            </button>
          )}
        </div>
        <GlassButton lens={false} className="size-11 shrink-0" aria-label="Next month" onClick={() => go(shiftMonth(month, 1))}>
          <RemixIcon name="arrowRightS" className="size-6" />
        </GlassButton>
      </div>
      {cal.isError && <Note>The calendar didn’t load. Reload and try again.</Note>}
      <div className="grid grid-cols-7 gap-y-1 px-2 lg:px-6" role="group" aria-label={monthTitle(month)}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="py-1 text-center text-[12px] font-semibold text-fg-muted">
            {w}
          </span>
        ))}
        {weeks.flat().map((d) => (
          <Cell key={d} day={d} inMonth={monthOf(d) === month} today={d === todayDay} selected={d === selected} info={byDay.get(d)} onPick={() => setPicked(d)} />
        ))}
      </div>
      {cal.data && !cal.isFetching && cal.data.days.length === 0 && <p className="px-4 pt-3 text-[15px] text-fg-muted lg:px-8">Nothing is planned in this month.</p>}
      {selected ? (
        <DayPanel g={g} day={selected} info={byDay.get(selected)} names={calData?.names ?? {}} myId={myId} tasks={(tasks.data?.tasks ?? []).filter((t) => t.dueDay === selected)} tasksFailed={tasks.isError} />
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
    <SetterShell gym={shell} title={title} back={{ to: `/setter/${slug}`, search: { view: 'list' }, label: 'Back to the gym' }}>
      <CalendarBody key={slug} g={g} month={picked ?? monthOf(due.data.today)} todayDay={due.data.today} myId={myStaffId(me.data?.email, g.staff)} />
    </SetterShell>
  );
}
