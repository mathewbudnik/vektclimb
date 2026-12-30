// The weekly streak in the You sheet: its row, its page (a month of climbed days) and the page that pauses it.
import { monthName, nextMonth, pauseChoices, readStreak, weekdayDate, weeksText, type StreakAnswer } from '@vekt/shared';
import { useMemo, useState } from 'react';
import { BottomAction } from '../design/foot';
import { haptics } from '../design/haptics';
import { pressedAttr, usePress } from '../design/press';
import { RemixIcon } from '../design/remixIcons';
import { GlassTile, GradeChip, SheetRow, SheetRows } from '../design/sheetKit';
import { GYM_TZ } from '../feed/cards/parts';
import { gymToday } from '../log/checkIn';
import { FillButton, GroupNote, PageText } from '../settings/rows';
import { Quiet, Retry, SectionHead } from '../you/sheetParts';
import { Calendar } from './Calendar';
import { useCalendar, usePause, useResume, useStreak } from './useStreak';
import { byWall, gradeText, pauseFailed, sayMonth, sendsText } from './view';

export function StreakRow({ onTap }: { onTap?: () => void }) {
  const { data } = useStreak();
  const streak = useMemo(() => (data ? readStreak(data) : null), [data]);
  const paused = streak?.pause && streak.pause.from <= data!.today;
  return <SheetRow title="Streak" value={streak?.count ? `${weeksText(streak.count)}${paused ? ', paused' : ''}` : undefined} data="you-streak" attrs={{ 'data-you-row': 'streak' }} onTap={onTap} />;
}

/** aria-disabled, not disabled: the keyboard keeps its place at the last month. */
function MonthButton({ by, off, onTap }: { by: 1 | -1; off: boolean; onTap: () => void }) {
  const p = usePress();
  return (
    <button
      type="button"
      data-control={by < 0 ? 'month-before' : 'month-after'}
      data-pressed={pressedAttr(p.state)}
      aria-label={by < 0 ? 'Month before' : 'Month after'}
      aria-disabled={off || undefined}
      className={`vekt-glass grid size-11 cursor-pointer place-items-center rounded-full ${off ? 'pointer-events-none opacity-30' : ''}`}
      style={{ backgroundColor: 'transparent' }}
      {...p.handlers}
      onClick={p.guardClick(() => !off && onTap())}
    >
      <RemixIcon name={by < 0 ? 'arrowLeftS' : 'arrowRightS'} className="size-5" />
    </button>
  );
}

export function StreakPage({ onPause }: { onPause: () => void }) {
  const q = useStreak();
  if (q.isError && !q.data) return <Retry name="streak" what="Couldn't load your streak." onRetry={() => void q.refetch()} />;
  return <Month answer={q.data} onPause={onPause} />;
}

/** While the streak loads, this month is drawn with nothing on it, so nothing moves when the answer comes. */
function Month({ answer, onPause }: { answer: StreakAnswer | undefined; onPause: () => void }) {
  const { today, days, paused } = answer ?? { today: gymToday(GYM_TZ), days: [], paused: [] };
  const streak = useMemo(() => (answer ? readStreak(answer) : null), [answer]);
  const resume = useResume();
  const [shown, setShown] = useState<{ month: string; day?: string }>();
  const from = (days[0] ?? today).slice(0, 7);
  const to = [today, streak?.last ?? today].sort()[1]!.slice(0, 7);
  // Resumed while looking at a paused month ahead: back to this month.
  const month = shown && shown.month <= to ? shown.month : today.slice(0, 7);
  const picked = (shown?.month === month ? shown.day : undefined) ?? days.filter((d) => d.startsWith(month)).at(-1);
  const calendar = useCalendar(month, answer !== undefined);
  const sends = useMemo(() => calendar.data && new Map(calendar.data.days.map((d) => [d.day, d.sends])), [calendar.data]);
  const climbed = useMemo(() => new Set(days), [days]);
  const move = (by: 1 | -1) => setShown({ month: nextMonth(month, by).slice(0, 7) });

  const count = streak?.count ?? 0;
  const pause = streak?.pause ?? null;
  const ahead = pause !== null && pause.from > today; // chosen, and it starts next week
  const says = streak && sayMonth(month, today, streak);
  return (
    <div data-streak={streak ? count : undefined} aria-busy={!streak || undefined}>
      <div className="mt-3 flex h-11 items-center justify-between pr-0.5 pl-5">
        <h3 aria-live="polite" className="text-[17px] font-semibold">
          {monthName(`${month}-01`)}
        </h3>
        {from < to && (
          <span className="flex">
            <MonthButton by={-1} off={month <= from} onTap={() => move(-1)} />
            <MonthButton by={1} off={month >= to} onTap={() => move(1)} />
          </span>
        )}
      </div>
      <div className="mt-1 mb-5 flex min-h-11 items-center justify-between gap-3 px-5 max-[375px]:gap-2">
        {streak &&
          (count > 0 ? (
            <dl className="whitespace-nowrap">
              <dt className="text-[13px] leading-[18px] text-fg-muted">
                <span className="max-[375px]:hidden">Streak since</span>
                <span className="hidden max-[375px]:inline">Since</span> {weekdayDate(streak.since!)}
              </dt>
              <dd className="text-[17px] leading-[22px] font-semibold">{weeksText(count)}</dd>
            </dl>
          ) : (
            <p className="text-[15px]">Climb once this week to start a streak.</p>
          ))}
        {(pause || count > 0) && (
          <GlassTile name={pause ? 'resume' : 'pause'} onTap={() => (!pause ? onPause() : resume.isPending || resume.mutate())} className={`h-11 shrink-0 rounded-full px-5 text-[16px] max-[375px]:px-3 ${resume.isPending ? 'opacity-50' : ''}`}>
            {ahead ? 'Cancel pause' : pause ? 'Resume' : 'Pause'}
          </GlassTile>
        )}
      </div>
      {pause && (
        <p className="-mt-3 mb-5 px-5 text-[15px] text-fg-muted">
          {ahead ? `Pauses ${weekdayDate(pause.from)}` : 'Paused'}, back on {weekdayDate(pause.back)}
        </p>
      )}
      {resume.isError && (
        <p role="alert" className="-mt-3 mb-5 px-5 text-[15px] font-medium">
          {ahead ? "Couldn't cancel the pause." : "Couldn't resume."} Check your connection and try again.
        </p>
      )}
      <Calendar month={month} today={today} streak={streak} climbed={climbed} sends={sends} picked={picked} onPick={(day) => setShown({ month, day })} />
      {picked && (calendar.isError && !sends ? <Retry name="calendar" what="Couldn't load your sends." onRetry={() => void calendar.refetch()} /> : <Day day={picked} sends={sends && (sends.get(picked) ?? [])} />)}
      {says && <PageText muted>{says}</PageText>}
    </div>
  );
}

/** The picked day's sends by wall. `sends`: undefined while they load. */
function Day({ day, sends }: { day: string; sends: Parameters<typeof byWall>[0] | undefined }) {
  const row = 'flex min-h-[52px] items-center justify-between gap-3 px-4 py-2 text-[16px]';
  return (
    <section data-picked-day={day} aria-busy={!sends || undefined}>
      <SectionHead title={weekdayDate(day)} aside={sends?.length ? <span className="text-[13px]">{sendsText(sends.length)}</span> : undefined} />
      <SheetRows>
        {!sends?.length ? (
          <div className={`${row} text-fg-muted`}>{sends && 'Tries only'}</div>
        ) : (
          byWall(sends).map((w) => (
            <div key={w.wall} className={row}>
              <span className="min-w-0 font-medium">{w.wall}</span>
              <span className="flex max-w-[60%] shrink-0 flex-wrap justify-end gap-1.5">
                {w.sends.map((s) => (
                  <GradeChip key={s.id} grade={gradeText(s)} colour={s.hold} size="sm" named />
                ))}
              </span>
            </div>
          ))
        )}
      </SheetRows>
    </section>
  );
}

export function PausePage({ onDone }: { onDone: () => void }) {
  const q = useStreak();
  const pause = usePause();
  const [picked, setPicked] = useState(1);
  if (!q.data) return q.isError ? <Retry name="streak" what="Couldn't load your streak." onRetry={() => void q.refetch()} /> : <Quiet busy>Reading your streak.</Quiet>;
  const streak = readStreak(q.data);
  const choices = pauseChoices(q.data.today, streak);
  return (
    <div data-pick-page="pause-now">
      <PageText muted>
        For rest, an injury or a trip. Your {weeksText(streak.count)} {streak.count === 1 ? 'is' : 'are'} kept, and you can pause again when it ends.
      </PageText>
      <SheetRows>
        {choices.map((c) => (
          <SheetRow key={c.n} title={c.title} value={`Back ${weekdayDate(c.back)}`} checked={c.n === picked} onTap={() => {
              haptics.selectionChanged();
              setPicked(c.n);
            }}
          />
        ))}
      </SheetRows>
      {pause.isError && <GroupNote alert>{pauseFailed(pause.error)}</GroupNote>}
      <BottomAction>
        <FillButton name="pause-now" className="w-full" disabled={pause.isPending} onTap={() => pause.mutate(picked, { onSuccess: onDone })}>
          {pause.isPending ? 'Pausing' : picked > 1 ? `Pause for ${picked} weeks` : `Pause ${choices[0]!.title.toLowerCase()}`}
        </FillButton>
      </BottomAction>
    </div>
  );
}
