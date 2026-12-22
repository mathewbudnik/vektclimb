// /setter/$gym/day/$date: the setting day as the map (board/MapBoard.tsx, owner 2026-12-15: "the map is the board").
// It re-reads itself every 4 seconds (see useSetterDay), so a claim on one phone shows up on the others.
import { Link, useParams, useSearch } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { useState, type ComponentProps } from 'react';
import { GlassMenu, boxOf, type Box as MenuBox } from '../design/GlassMenu';
import { useSetterDay, useSetterDue, useSetterFloor, useSetterGym } from './api';
import { kindOf, useSetterRopes } from './apiRopes';
import { MapBoard } from './board/MapBoard';
import { leftOverRows, useResetPlan } from './board/ResetPlan';
import { NothingPlanned, showsPicker } from './board/StartDay';
import { dayTitle } from './assignment';
import { dayLabel } from './calendar';
import { Note, SetterShell, primary } from './SetterShell';
import { DayScreen } from './day/DayScreen';
import { Corner, WallChip } from './Corners';

type ShellGym = NonNullable<ComponentProps<typeof SetterShell>['gym']>;

/**
 * An empty day as the corner's chip, top left: "Today ▾", "Sat 19 Dec ▾". It opens the date list (`onPick`); when other
 * walls are left to reset (board/ResetPlan.ts), a menu of both. With neither there is no chip.
 */
function DayButton({ slug, date, today, onPick }: { slug: string; date: string; today: string | undefined; onPick?: () => void }) {
  const { others, resetOthers } = useResetPlan(slug, date, today);
  const [from, setFrom] = useState<MenuBox | null>(null);
  if (!onPick && !others.length) return null;
  const title = dayTitle(date, today ?? date);
  return (
    <>
      <Corner slot="under">
        <WallChip
          title={title}
          sub={others.length ? `Nothing planned · ${others.length} to reset` : 'Nothing planned'}
          open={!!from}
          onClick={(el) => (others.length ? setFrom(boxOf(el)) : onPick?.())}
        />
      </Corner>
      <AnimatePresence>
        {from && (
          <GlassMenu
            from={from}
            label="Other walls to reset"
            groups={[...(onPick ? [[{ id: 'day', label: title, detail: 'Pick a day', icon: 'calendar' as const }]] : []), leftOverRows(others)]}
            onPick={(id) => {
              setFrom(null);
              if (id === 'day') onPick?.();
              else void resetOthers(id);
            }}
            onClose={() => setFrom(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/**
 * One day on the map board, in the shell: the board when the day has a plan, else the empty day (Start the day on the
 * gym's today). The Assignment tab shows it for today and the days to come, with `onPickDay` opening its date list.
 */
export function MapDay({ slug, date, today, shell, title = dayLabel(date, 'weekday'), onPickDay, onPlanDay, plans = false }: { slug: string; date: string; /** Today's plan made the old way, not the setting day. */ plans?: boolean; today: string | undefined; shell: ShellGym; title?: string; onPickDay?: () => void; onPlanDay?: () => void }) {
  const day = useSetterDay(slug, date);
  const floor = useSetterFloor(slug);
  const ropes = useSetterRopes(slug);
  if (day.isPending) return <SetterShell gym={shell} title={title}><Note>Loading…</Note></SetterShell>;
  if (!day.data) return <SetterShell gym={shell} title={title}><Note>The board didn’t load. Reload and try again.</Note></SetterShell>;
  // Today is the setting day (day/DayBoard.tsx, owner 2026-12-19). Its plan made ahead, when there is one, is the link
  // 'Today’s plan: <walls>' on its whole-gym view, which opens this board at ?board=1.
  if (date === today && !plans && (!floor.data || floor.data.walls.some((w) => kindOf(ropes.data, w.id) !== 'rope'))) return <DayScreen slug={slug} date={date} shell={shell} onDays={onPickDay} />;
  if (!day.data.walls.some((w) => w.set)) {
    const picker = showsPicker(day.data, date, today, floor.data, ropes.data);
    return (
      <SetterShell gym={shell} title={title} bare={picker}>
        <div className={picker ? 'relative h-full' : ''}>
          <div className={picker ? '' : 'px-4 pt-2 lg:px-8'}>
            <DayButton slug={slug} date={date} today={today} onPick={onPickDay} />
          </div>
          <NothingPlanned slug={slug} date={date} today={today} day={day.data} floor={floor.data} ropes={ropes.data} />
        </div>
      </SetterShell>
    );
  }
  return (
    <SetterShell gym={shell} title={title} bare>
      {floor.data ? <MapBoard slug={slug} day={day.data} floor={floor.data} ropes={ropes.data} today={today} role={shell.role} onPickDay={onPickDay} onPlanDay={onPlanDay} /> : <Note>{floor.isError ? 'The map didn’t load. Reload and try again.' : 'Loading…'}</Note>}
    </SetterShell>
  );
}

export function BoardScreen() {
  const { gym: slug, date } = useParams({ strict: false }) as { gym: string; date: string };
  const gym = useSetterGym(slug);
  const { board } = useSearch({ strict: false }) as { board?: 1 };
  const day = useSetterDay(slug, date);
  /** The gym's own today: only that day offers Start the day. */
  const due = useSetterDue(slug);
  const title = 'Board';
  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!g.runByVekt) return <SetterShell gym={shell} title={title}><Note>This gym’s climbs still come from Plastic.</Note></SetterShell>;
  if (day.isPending) return <SetterShell gym={shell} title={title}><Note>Loading…</Note></SetterShell>;
  if (!day.data) return <SetterShell gym={shell} title={title}><Note>The board didn’t load. Reload and try again.</Note></SetterShell>;
  return <MapDay slug={slug} date={date} today={due.data?.today} shell={shell} plans={board === 1} />;
}
