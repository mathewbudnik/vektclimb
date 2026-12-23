// /setter/$gym/assignment?date=&zone=: the Assignment tab. Today and the days to come open on the map board, where every
// zone of the day shows and is worked together (owner 2026-12-16: "you need to see all of that on the map"); the head's
// day opens the date list, which ends in Plan a day. A past day keeps the page below, laid out like Plastic's (2026-12-08 baseline). The day at
// the top ("Today ▾") opens the list of set days; under it one tab per wall set or planned that day, and each tab is
// that wall's zone page. "Plan a day" opens the planning board (/setter/$gym/plan?date=), which leads back here. At a
// boulder-only gym it shows only for a day that already has a plan (offersPlanDay, 2026-12-22).
// The day and its walls are one chip under the gym chip (owner 2026-12-17, corner buttons): "Wave Wall 4 ▾ / Tue 9 Dec";
// its menu holds the day (the date list), the day's walls, and Plan a day.
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { GlassMenu, boxOf, type Box, type GlassMenuItem } from '../design/GlassMenu';
import { RemixIcon } from '../design/remixIcons';
import { SheetRow } from '../design/sheetKit';
import { useAssignment, useSetDates, useSetterDue, useSetterGym, wallLabel } from './api';
import { DAYS_PER_PAGE, boardDay, dayTitle, emptyLine, offersPlanDay, opensBoard, pastSetDays, setParam, shownTab, upcomingSetDays, zoneTabs, type ZoneTab } from './assignment';
import { MapDay } from './BoardScreen';
import { WallChip } from './Corners';
import { Btn, Rows, sectionTitle, tab as tabClass } from './fields';
import { Note, SetterShell } from './SetterShell';
import { dayLabel } from './calendar';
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

/** The past day's chip: the wall shown over the day, and a menu of the day (the date list), its walls and Plan a day. */
function DayChip({ title, sub, tabs, shown, nameOf, onDay, onWall, onPlan }: { title: string; sub: string; tabs: ZoneTab[]; shown: string | null; nameOf: (name: string) => string; onDay: () => void; onWall: (id: string) => void; onPlan?: () => void }) {
  const [from, setFrom] = useState<Box | null>(null);
  const pick = (id: string) => {
    setFrom(null);
    if (id === 'day') onDay();
    else if (id === 'plan') onPlan?.();
    else onWall(id.slice(5));
  };
  return (
    <>
      <WallChip title={title} sub={sub} open={!!from} onClick={(el) => setFrom(boxOf(el))} />
      <AnimatePresence>
        {from && (
          <GlassMenu
            from={from}
            label="The day's walls"
            groups={([
              [{ id: 'day', label: sub, detail: 'Another day', icon: 'calendar' }],
              tabs.map((t) => ({ id: `wall:${t.wall.id}`, label: nameOf(t.wall.name), on: t.wall.id === shown })),
              onPlan ? [{ id: 'plan', label: 'Plan a day', icon: 'calendarPlus' }] : [],
            ] as GlassMenuItem[][]).filter((g) => g.length > 0)}
            onPick={pick}
            onClose={() => setFrom(null)}
          />
        )}
      </AnimatePresence>
    </>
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
  // Undefined where Plan a day is not offered (a boulder gym's day with no plan): the date list, the day chip and the board drop it.
  const planDay = offersPlanDay(slug, g.runByVekt, date, today, a.data?.sets) ? () => void navigate({ to: '/setter/$gym/plan', params: { gym: slug }, search: { date: boardDay(date, today) } }) : undefined;
  const dateSheet = picking && (
    <DateSheet
      days={pastSetDays(dates.data ?? [], today)}
      upcoming={upcomingSetDays(dates.data ?? [], today)}
      today={today}
      date={date}
      onPick={pickDay}
      onPlan={planDay}
      onClose={() => setPicking(false)}
    />
  );
  if (opensBoard(date, today, g.runByVekt)) {
    return (
      <>
        <MapDay slug={slug} date={date} today={today} shell={shell} title="Assignment" onPickDay={() => setPicking(true)} onPlanDay={planDay} />
        {dateSheet}
      </>
    );
  }

  return (
    <SetterShell
      gym={shell}
      title="Assignment"
      under={
        <DayChip
          title={tab ? wallLabel(slug, tab.wall.name) : dayTitle(date, today)}
          sub={date === today ? `Today · ${dayLabel(today)}` : dayTitle(date, today)}
          tabs={tabs}
          shown={tab?.wall.id ?? null}
          nameOf={(name) => wallLabel(slug, name)}
          onDay={() => setPicking(true)}
          // A wall change replaces the address, so Back leaves the page instead of walking back through the walls.
          onWall={(id) => go({ ...(picked ? { date: picked } : {}), zone: id }, true)}
          onPlan={planDay}
        />
      }
    >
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
