// /setter/$gym/assignment?date=&zone=: the Assignment page, laid out like Plastic's (2026-12-08 baseline). The day at
// the top ("Today ▾") opens the list of set days; under it one tab per wall set or planned that day, and each tab is
// that wall's zone page. "Plan a day" opens the planning board (/setter/$gym/plan?date=), which leads back here.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { pill } from '../design/pill';
import { useAssignment, useSetDates, useSetterDue, useSetterGym, wallLabel } from './api';
import { DAYS_PER_PAGE, boardDay, dayTitle, emptyLine, pastSetDays, setParam, shownTab, tabClass, zoneTabs, type ZoneTab } from './assignment';
import { Note, SetterShell } from './SetterShell';
import { Sheet } from './Sheet';
import { ZonePage } from './WallScreen';

/** Plastic's "Select Set Date" list: Today, then the set days before it, five at a time. */
export function DateSheet({ days, today, date, onPick, onClose }: { days: string[]; today: string; date: string; onPick: (day: string) => void; onClose: () => void }) {
  const [shown, setShown] = useState(DAYS_PER_PAGE);
  const row = 'flex min-h-12 w-full items-center justify-center px-5 text-[16px] font-semibold hover:bg-tile aria-[current]:bg-tile';
  return (
    <Sheet label="Select set date" onClose={onClose}>
      <h2 className="text-center text-[17px] font-semibold">Select set date</h2>
      <ul className="-mx-5 flex flex-col divide-y divide-hair border-y border-hair">
        {[today, ...days.slice(0, shown)].map((d) => (
          <li key={d}>
            <button type="button" className={row} aria-current={d === date ? 'true' : undefined} onClick={() => onPick(d)}>
              {dayTitle(d, today)}
            </button>
          </li>
        ))}
      </ul>
      {days.length === 0 && <p className="text-center text-[15px] text-fg-muted">No sets before today yet.</p>}
      {shown < days.length && (
        <button type="button" className={`${pill} self-center`} onClick={() => setShown(shown + DAYS_PER_PAGE)}>
          Load more
        </button>
      )}
    </Sheet>
  );
}

/** One tab per wall of the day, scrolling sideways on a phone. */
export function ZoneTabs({ tabs, shown, nameOf, onPick }: { tabs: ZoneTab[]; shown: string; nameOf: (name: string) => string; onPick: (wallId: string) => void }) {
  return (
    <div role="tablist" aria-label="Walls set this day" className="flex overflow-x-auto border-b border-hair px-2 lg:px-6">
      {tabs.map((t) => (
        <button key={t.wall.id} type="button" role="tab" aria-selected={t.wall.id === shown} className={tabClass(t.wall.id === shown)} onClick={() => onPick(t.wall.id)}>
          {nameOf(t.wall.name)}
        </button>
      ))}
    </div>
  );
}

export function AssignmentScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const { date: picked, zone } = useSearch({ strict: false }) as { date?: string; zone?: string };
  const navigate = useNavigate();
  const gym = useSetterGym(slug);
  const due = useSetterDue(slug); // for the gym's own today
  const dates = useSetDates(slug);
  const today = due.data?.today ?? '';
  const date = picked ?? today;
  const a = useAssignment(slug, date);
  const [picking, setPicking] = useState(false);

  if (gym.isPending || due.isPending) return <SetterShell title="Assignment"><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title="Assignment"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!today) return <SetterShell gym={shell} title="Assignment"><Note>The day didn’t load. Reload and try again.</Note></SetterShell>;

  const tabs = zoneTabs(a.data?.sets ?? []);
  const tab = shownTab(tabs, zone);
  const go = (search: { date?: string; zone?: string }, replace = false) => void navigate({ to: '/setter/$gym/assignment', params: { gym: slug }, search, replace });
  const pickDay = (d: string) => {
    setPicking(false);
    go(d === today ? {} : { date: d });
  };

  return (
    <SetterShell gym={shell} title="Assignment">
      <div className="flex items-center gap-2 border-b border-hair px-4 py-1 lg:px-8">
        <button type="button" aria-haspopup="dialog" onClick={() => setPicking(true)} className="flex min-h-11 items-center gap-1.5 text-[20px] font-semibold">
          <span className="sr-only">Set date: </span>
          {dayTitle(date, today)}
          <span aria-hidden="true" className="text-[17px]">▾</span>
        </button>
        {g.runByVekt && (
          <Link to="/setter/$gym/plan" params={{ gym: slug }} search={{ date: boardDay(date, today) }} className={`${pill} ml-auto`}>
            Plan a day
          </Link>
        )}
      </div>
      {/* A tab change replaces the address, so Back leaves the page instead of walking back through the tabs. */}
      {tab && <ZoneTabs tabs={tabs} shown={tab.wall.id} nameOf={(name) => wallLabel(slug, name)} onPick={(id) => go({ ...(picked ? { date: picked } : {}), zone: id }, true)} />}
      {a.isPending ? (
        <Note>Loading…</Note>
      ) : a.isError ? (
        <Note>The day didn’t load. Reload and try again.</Note>
      ) : tab ? (
        <ZonePage key={tab.set.id} slug={slug} wallId={tab.wall.id} set={setParam(tab.set)} embedded />
      ) : (
        <div className="px-4 py-10 text-center lg:px-8">
          <h2 className="text-[20px] font-semibold">{emptyLine(date, today)}</h2>
          <p className="mt-2 text-[15px] text-fg-muted">Pick another day from the date at the top to see its sets.</p>
        </div>
      )}
      {picking && <DateSheet days={pastSetDays(dates.data ?? [], today)} today={today} date={date} onPick={pickDay} onClose={() => setPicking(false)} />}
    </SetterShell>
  );
}
