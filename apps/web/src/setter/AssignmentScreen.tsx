// /setter/$gym/assignment?date=&zone=: the Assignment tab. Today and the days to come open on the map board, where every
// zone of the day shows and is worked together (owner 2026-12-16: "you need to see all of that on the map"); the head's
// day opens the date list, which ends in Plan a day. A past day keeps the page below, laid out like Plastic's (2026-12-08 baseline). The day at
// the top ("Today ▾") opens the list of set days; under it one tab per wall set or planned that day, and each tab is
// that wall's zone page. "Plan a day" opens the planning board (/setter/$gym/plan?date=), which leads back here.
// On a phone (owner, 2026-12-16: "way too much visual clutter") the day picker carries the date, and Plan a day sits in
// the wall's ⋮ menu while a wall is shown; with no sets that day it stays at the top.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { SheetRow } from '../design/sheetKit';
import { useAssignment, useSetDates, useSetterDue, useSetterGym, wallLabel } from './api';
import { DAYS_PER_PAGE, boardDay, dayTitle, emptyLine, opensBoard, pastSetDays, setParam, shownTab, upcomingSetDays, zoneTabs, type ZoneTab } from './assignment';
import { MapDay } from './BoardScreen';
import { Btn, Rows, glassLink, sectionTitle, tab as tabClass } from './fields';
import { Note, SetterShell } from './SetterShell';
import { dayLabel } from './calendar';
import { usePhone } from './usePhone';
import { Sheet } from './Sheet';
import { ZonePage } from './WallScreen';

/**
 * Plastic's "Select Set Date" list: the planned days to come, Today, then the set days before it, five at a time. Plan a
 * day sits at its foot: the one way in to planning from Assignment.
 */
export function DateSheet({ days, upcoming = [], today, date, onPick, onPlan, onClose }: { days: string[]; upcoming?: string[]; today: string; date: string; onPick: (day: string) => void; onPlan?: () => void; onClose: () => void }) {
  const [shown, setShown] = useState(DAYS_PER_PAGE);
  return (
    <Sheet label="Select set date" onClose={onClose}>
      <h2 className="type-title">Select set date</h2>
      <Rows>
        {/* A pick list in the kit's look: the day shown has the check at the end of its row. */}
        {[...upcoming, today, ...days.slice(0, shown)].map((d) => (
          <SheetRow key={d} title={dayTitle(d, today)} checked={d === date} attrs={{ 'aria-current': d === date ? 'true' : undefined }} onTap={() => onPick(d)} />
        ))}
      </Rows>
      {days.length === 0 && <p className="text-[15px] text-fg-muted">No sets before today yet.</p>}
      {shown < days.length && (
        <Btn className="self-center" onClick={() => setShown(shown + DAYS_PER_PAGE)}>
          Load more
        </Btn>
      )}
      {onPlan && (
        <Rows>
          <SheetRow title="Plan a day" leading={<RemixIcon name="calendarPlus" className="size-5" />} onTap={onPlan} />
        </Rows>
      )}
    </Sheet>
  );
}

/** One tab per wall of the day, scrolling sideways on a phone. */
export function ZoneTabs({ tabs, shown, nameOf, onPick }: { tabs: ZoneTab[]; shown: string; nameOf: (name: string) => string; onPick: (wallId: string) => void }) {
  return (
    <div role="tablist" aria-label="Walls set this day" className="flex gap-2 overflow-x-auto px-4 py-2 lg:px-8">
      {tabs.map((t) => (
        <button key={t.wall.id} type="button" role="tab" aria-selected={t.wall.id === shown} className={tabClass} onClick={() => onPick(t.wall.id)}>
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
  const phone = usePhone();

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
  const planDay = () => void navigate({ to: '/setter/$gym/plan', params: { gym: slug }, search: { date: boardDay(date, today) } });
  const dateSheet = picking && (
    <DateSheet
      days={pastSetDays(dates.data ?? [], today)}
      upcoming={upcomingSetDays(dates.data ?? [], today)}
      today={today}
      date={date}
      onPick={pickDay}
      onPlan={g.runByVekt ? planDay : undefined}
      onClose={() => setPicking(false)}
    />
  );
  if (opensBoard(date, today, g.runByVekt)) {
    return (
      <>
        <MapDay slug={slug} date={date} today={today} shell={shell} title="Assignment" onPickDay={() => setPicking(true)} />
        {dateSheet}
      </>
    );
  }

  return (
    <SetterShell gym={shell} title="Assignment">
      <div className="flex items-center gap-2 px-4 pt-3 pb-1 lg:px-8">
        <button type="button" aria-haspopup="dialog" onClick={() => setPicking(true)} className={`flex min-h-11 cursor-pointer items-center gap-1 ${sectionTitle}`}>
          <span className="sr-only">Set date: </span>
          {dayTitle(date, today)}
          {date === today && <span className="font-normal text-fg-muted">&nbsp;· {dayLabel(today)}</span>}
          <RemixIcon name="caretDown" className="size-5 text-fg-muted" />
        </button>
        {g.runByVekt && !(phone && tab) && (
          <Link to="/setter/$gym/plan" params={{ gym: slug }} search={{ date: boardDay(date, today) }} className={`${glassLink} ml-auto`}>
            <RemixIcon name="calendarPlus" className="size-5" />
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
        <ZonePage
          key={tab.set.id}
          slug={slug}
          wallId={tab.wall.id}
          set={setParam(tab.set)}
          embedded
          planDay={g.runByVekt ? planDay : undefined}
        />
      ) : (
        <div className="px-4 py-10 text-center lg:px-8">
          <h2 className={sectionTitle}>{emptyLine(date, today)}</h2>
          <p className="mt-2 text-[15px] text-fg-muted">Pick another day from the date at the top to see its sets.</p>
        </div>
      )}
      {dateSheet}
    </SetterShell>
  );
}
