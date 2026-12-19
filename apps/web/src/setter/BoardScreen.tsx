// /setter/$gym/day/$date: the setting day as the map (board/MapBoard.tsx, owner 2026-12-15: "the map is the board").
// With `?list=1`, the list board below: the crew's whiteboard on a phone. Each wall being set, its stretches
// left to right, who holds each, the pool of unclaimed slots and everyone's hand. The warnings are not shown here (owner
// 2026-12-15: "the warnings look bad and unfinished, I don't want them displayed"); Take my stretch and the pool still
// use the same checks to pick slots that fit. It re-reads itself
// every 4 seconds (see useSetterDay), so a claim on one phone shows up on the others.
import { Link, useParams, useRouterState, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { SetterDaySchema, type SetterClimb, type SetterDay } from '@vekt/shared';
import { GlassMenu, boxOf, type Box as MenuBox } from '../design/GlassMenu';
import { RemixIcon } from '../design/remixIcons';
import { KEYS, SetterError, call, readWall, useCalendar, useSetterDay, useSetterDue, useSetterFloor, useSetterGym } from './api';
import { BoardFilterContext, NO_FILTER, isFiltering, keeps, type BoardFilter } from './board/filter';
import { Choice } from './fields';
import { isNoConnection } from './live/offlineQueue';
import { kindOf, useSetterRopes } from './apiRopes';
import { handsOf, pickStretch, poolOf, settersOn, type DayWall } from './board/board';
import { Hands } from './board/Hands';
import { WallBoard, type BoardActions } from './board/WallBoard';
import { MapBoard } from './board/MapBoard';
import { leftOverRows, useResetPlan } from './board/ResetPlan';
import { NothingPlanned, showsPicker } from './board/StartDay';
import { dayTitle } from './assignment';
import { dayLabel } from './calendar';
import { gradeLabel } from './grades';
import { Note, SetterShell, primary } from './SetterShell';
import { DayScreen } from './day/DayScreen';
import { Corner, WallChip } from './Corners';
import { SpreadChart } from './SpreadChart';
import { GymFloorMap } from './GymFloorMap';
import { expectedOf, targetsFor } from './targets';
import { notYoursLine } from './wallList';
import { PlasticSendLink } from './plastic/PlasticSendLink';
import { PublishDayButton } from './publishing/PublishDayButton';

/** The day's planned climbs per grade, for the header chart. */
const spreadOf = (day: SetterDay, keep: (wallId: string) => boolean = () => true): Record<string, number> => {
  const counts: Record<string, number> = {};
  for (const w of day.walls.filter((x) => keep(x.id))) for (const c of w.set?.climbs ?? []) if (!c.stripped) counts[c.grade === null ? 'none' : String(c.grade)] = (counts[c.grade === null ? 'none' : String(c.grade)] ?? 0) + 1;
  return counts;
};

/** How long your own climbs and their walls stay on the phone for an offline Done. */
const KEEP = 12 * 3_600_000;

function Board({ slug, day, admin }: { slug: string; day: SetterDay; admin: boolean }) {
  const qc = useQueryClient();
  const calendar = useCalendar(slug, day.date, day.date);
  const offToday = calendar.data?.days.find((d) => d.day === day.date)?.off.includes(day.me) ?? false;
  const [filter, setFilter] = useState<BoardFilter>(NO_FILTER);
  // A notice links to "#wall-<id>": once the board has drawn, scroll to that wall.
  const hash = useRouterState({ select: (st) => st.location.hash });
  useEffect(() => {
    if (hash.startsWith('wall-')) document.getElementById(hash)?.scrollIntoView({ block: 'start' });
  }, [hash]);
  // Your own climbs (from the board's reads) and their walls, kept on hand so their sheets still open, and Done is kept
  // on the phone, when the connection drops at the wall.
  useEffect(() => {
    const mine = day.walls.flatMap((w) => w.set?.climbs.filter((c) => c.claimedBy === day.me && !c.stripped) ?? []);
    qc.setQueryDefaults(['setter', 'climb'], { gcTime: KEEP });
    // Never under an open sheet: Done sends the version that sheet read, so someone else's change in between is still refused.
    for (const c of mine) if (!qc.getQueryCache().find({ queryKey: KEYS.climb(c.id) })?.getObserversCount()) qc.setQueryData(KEYS.climb(c.id), c);
    for (const id of new Set(mine.map((c) => c.wallId))) void qc.prefetchQuery({ queryKey: KEYS.wall(id), queryFn: () => readWall(qc, id), staleTime: 60_000, gcTime: KEEP });
  }, [day, qc]);
  const ropes = useSetterRopes(slug);
  const [busy, setBusy] = useState(false);
  // The last refusal: a bar under the header (tap to dismiss), or, when a sheet was open, a line inside that sheet. It goes
  // when the next action goes through, when a sheet opens, or after 6 s.
  const [error, setError] = useState<{ text: string; at: number; inSheet: boolean } | null>(null);
  const sheets = useRef(0);
  const taking = useRef(false);
  const refuse = (text: string) => setError({ text, at: Date.now(), inSheet: sheets.current > 0 });
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(t);
  }, [error]);
  const colorName = new Map(day.colors.map((c) => [c.id, c.name.toLowerCase()]));
  const key = KEYS.day(slug, day.date);

  /** Sends one board action; null when it went through, else the refusal's code ('' when the request itself failed). */
  const run = async (request: () => Promise<unknown>, took: string): Promise<string | null> => {
    setBusy(true);
    try {
      await qc.cancelQueries({ queryKey: key }); // a poll already out would land after this and put the old day back
      const fresh = SetterDaySchema.parse(await request());
      await qc.cancelQueries({ queryKey: key }); // and so would one that started while the request was out
      qc.setQueryData(key, fresh);
      setError(null);
      return null;
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      const say = refuse;
      if (code === 'taken') say(`${(e as SetterError).holder ?? 'Someone'} took ${took} a moment ago.`);
      else if (code === 'place_full') say('That place just filled. Pick another.');
      else if (code === 'climb_not_found') say('That climb was taken off the plan.');
      else if (code === 'not_pending') say('That wall is already live.');
      else if (code === 'admin_only') say('Only a head setter can assign.');
      else if (code === 'not_your_stretch') say('That stretch isn’t yours.');
      else if (code === 'not_yours') say(notYoursLine(e) ?? '');
      else if (isNoConnection(e)) say('No connection. Claims need the server.');
      else if (code !== 'use_move') say('That didn’t go through. Try again.');
      if (e instanceof SetterError) void qc.invalidateQueries({ queryKey: key }); // someone changed it first: show how it stands (without holding the controls)
      return code;
    } finally {
      setBusy(false);
    }
  };
  const post = (path: string, body: unknown = {}) => () => call('POST', path, body);
  const that = (c: SetterClimb) => `that ${colorName.get(c.colorId ?? '') ?? 'unpainted'} ${gradeLabel(c.grade, kindOf(ropes.data, c.wallId))}`;

  const on: BoardActions = {
    say: refuse,
    sheet: (delta) => {
      sheets.current += delta;
      if (delta > 0) setError(null);
    },
    claim: (w, n) => {
      if (offToday && !window.confirm('You’re marked off this day. Claim anyway?')) return Promise.resolve();
      return run(post(`/sets/${w.set!.id}/stretches/${n}/claim`), 'that stretch');
    },
    assign: (w, n, staffId) => run(post(`/sets/${w.set!.id}/stretches/${n}/claim`, { staffId }), 'that stretch'),
    releaseStretch: (w, n) => {
      const held = w.set!.climbs.some((c) => !c.stripped && c.stretch === n && c.claimedBy !== null);
      if (held && !window.confirm('Release this stretch? Its slots go back to the pool.')) return Promise.resolve();
      return run(post(`/sets/${w.set!.id}/stretches/${n}/release`), 'that stretch');
    },
    take: (_w, c, stretch, pos, tag) => run(post(`/climbs/${c.id}/take`, { stretch, pos, tag }), that(c)),
    // a move bumps the climb's version: the finish sheet re-reads it so its Done isn't refused as stale
    move: (c, pos) => run(post(`/climbs/${c.id}/move`, { pos }), that(c)).finally(() => void qc.invalidateQueries({ queryKey: KEYS.climb(c.id) })),
    releaseSlot: (c) => run(post(`/climbs/${c.id}/release`), that(c)),
    // One tap: claim the stretch if it is open, then take the picked slots one after another, stopping at the first refusal (whose line is already up).
    takeStretch: async (w, n) => {
      if (taking.current) return;
      taking.current = true;
      try {
      const picks = pickStretch(day, w, n).flatMap((id) => w.set!.climbs.filter((c) => c.id === id));
      if (w.stretches.find((s) => s.n === n)?.staffId !== day.me) {
        if (offToday && !window.confirm('You’re marked off this day. Claim anyway?')) return;
        if ((await run(post(`/sets/${w.set!.id}/stretches/${n}/claim`), 'that stretch')) !== null) return;
      }
      let took = 0;
      for (const [pos, c] of picks.entries()) {
        if ((await run(post(`/climbs/${c.id}/take`, { stretch: n, pos, tag: null }), that(c))) !== null) return;
        took += 1;
      }
      refuse(took < w.stretchSize ? `Took ${took}. The pool is empty.` : `Took ${took}.`);
      } finally {
        taking.current = false;
      }
    },
  };

  const walls: DayWall[] = day.walls.filter((w) => w.set);
  const boardClimbs = walls.flatMap((w) => (w.set?.climbs ?? []).filter((c) => !c.stripped));
  const setters = [...new Set(boardClimbs.flatMap((c) => (c.claimedBy ? [c.claimedBy] : [])))];
  const usedColors = day.colors.filter((k) => boardClimbs.some((c) => c.colorId === k.id));
  const matching = boardClimbs.filter((c) => keeps(filter, c)).length;
  const poolLeft = walls.filter((w) => w.set?.status === 'pending').reduce((n, w) => n + poolOf(w).length, 0);
  const structures = [...new Set(walls.map((w) => w.structure))];
  // A day of only rope walls charts 5.x grades; on a mixed day the chart keeps to the boulders, as Plan a day does.
  const ropeDay = walls.length > 0 && walls.every((w) => kindOf(ropes.data, w.id) === 'rope');
  const planned = spreadOf(day, (id) => (kindOf(ropes.data, id) === 'rope') === ropeDay);
  const none = new Set<string>();
  const floor = useSetterFloor(slug);
  const wallIds = walls.map((w) => w.id).join(' ');
  const dayWalls = useMemo(() => new Set(wallIds.split(' ')), [wallIds]);
  // Today's walls go by the names the board below gives them, so the map and the board read the same.
  const boardFloor = useMemo(() => {
    if (!floor.data) return null;
    const named = new Map(walls.map((w) => [w.id, w.name]));
    return { ...floor.data, walls: floor.data.walls.map((w) => (named.has(w.id) ? { ...w, name: named.get(w.id)! } : w)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the walls' ids and names, not each poll's new array
  }, [floor.data, walls.map((w) => `${w.id}:${w.name}`).join(' ')]);
  const colorById = new Map(day.colors.map((c) => [c.id, c]));

  return (
    <BoardFilterContext.Provider value={filter}>
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-8 lg:px-8">
      <div>
        <header className="flex flex-col gap-3 px-4 pb-3 lg:px-0">
          <h2 className="text-[17px] font-semibold">{dayLabel(day.date, 'weekday')} · {structures.join(', ')}</h2>
          {/* The gym with today's walls lit and who is on each, so where everyone is setting reads at a glance (owner
              2026-12-15: it replaces each wall's strip of stretches). A tap on a wall scrolls to its board. */}
          {boardFloor && (
            <GymFloorMap
              floor={boardFloor}
              slug={slug}
              picked={dayWalls}
              focus={dayWalls}
              chips={false}
              colors={colorById}
              label={(wallId, grade) => gradeLabel(grade, kindOf(ropes.data, wallId))}
              nameOf={(name) => name}
              whoOf={(id) => (dayWalls.has(id) ? settersOn(day.walls.find((w) => w.id === id)!, day.me, day.names) : null)}
              onWall={(id) => document.getElementById(`wall-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="h-[280px] overflow-hidden rounded-[16px] lg:h-[360px]"
            />
          )}
          <PublishDayButton slug={slug} date={day.date} day={day} />
          <PlasticSendLink slug={slug} day={day} />
          <SpreadChart planned={planned} expected={ropeDay ? null : expectedOf(targetsFor(null, day.targets), planned)} compact kind={ropeDay ? 'rope' : 'boulder'} />
          {/* Filters fold away so the walls come first; the summary says what is on. */}
          <details className="group rounded-[14px] bg-white/[0.06] px-4" open={isFiltering(filter)}>
            <summary className="flex min-h-[50px] cursor-pointer list-none items-center justify-between gap-3 text-[16px] font-semibold">
              <span>Filter{isFiltering(filter) ? ` · ${matching} of ${boardClimbs.length} shown` : ''}</span>
              <RemixIcon name="arrowRightS" className="size-5 text-fg-muted transition-transform group-open:rotate-90" />
            </summary>
            <div className="flex flex-col gap-3 pb-3">
            <div className="flex flex-col gap-3 pt-3" role="group" aria-label="Filter the board">
              <Choice
                label="Setter"
                scroll
                value={filter.setter ?? ''}
                options={[
                  { value: '', label: 'Everyone' },
                  ...(setters.includes(day.me) ? [{ value: day.me, label: 'You' }] : []),
                  ...setters.filter((id) => id !== day.me).map((id) => ({ value: id, label: day.names[id] ?? 'Someone' })),
                  { value: 'open', label: 'Not taken yet' },
                ]}
                onChange={(v) => setFilter({ ...filter, setter: v || null })}
              />
              <Choice
                label="Colour"
                scroll
                value={filter.color ?? ''}
                options={[{ value: '', label: 'Every colour' }, ...usedColors.map((k) => ({ value: k.id, label: k.name, hex: k.hex, hex2: k.hex2 }))]}
                onChange={(v) => setFilter({ ...filter, color: v || null })}
              />
            </div>
            <div className="flex items-center justify-between gap-3 text-[15px] text-fg-muted">
              <button type="button" aria-pressed={filter.unfinished} className="vekt-press inline-flex min-h-11 shrink-0 items-center rounded-full bg-white/[0.08] px-4 text-[15px] font-semibold text-fg aria-pressed:bg-[var(--select)] aria-pressed:text-[var(--on-select)]" onClick={() => setFilter({ ...filter, unfinished: !filter.unfinished })}>
                Not done yet
              </button>
              {isFiltering(filter) && (
                <span className="flex items-center gap-1">
                  {matching} of {boardClimbs.length} shown
                  <button type="button" className="min-h-11 px-2 font-semibold" onClick={() => setFilter(NO_FILTER)}>Clear</button>
                </span>
              )}
            </div>
            </div>
          </details>
          {/* The over/short lines are gone for now (owner 2026-12-15: errors on the board don't look clean); the chart's
              target marks still show the spread against the curve. */}
          <span className="self-end text-[15px] tabular-nums text-fg-muted">Pool · {poolLeft} left</span>
        </header>
        <div className={`2xl:grid 2xl:gap-6 ${walls.length > 1 ? '2xl:grid-cols-2' : ''}`}>
          {walls.map((w) => (
            <WallBoard key={w.id} day={day} wall={w} slug={slug} admin={admin} busy={busy} highlighted={none} warned={none} refusal={error?.inSheet ? error.text : null} on={on} />
          ))}
        </div>
      </div>
      <aside className="border-t border-white/[0.08] lg:sticky lg:top-0 lg:self-start lg:border-t-0 lg:pt-3">
        <Hands hands={handsOf(day)} me={day.me} ropeWalls={new Set(day.walls.filter((w) => kindOf(ropes.data, w.id) === 'rope').map((w) => w.name))} />
      </aside>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 px-4 pt-[calc(env(safe-area-inset-top)+4rem)] lg:left-[240px] lg:px-8">
        {error && !error.inSheet && (
          <div key={error.at} role="alert" className="pointer-events-auto mx-auto max-w-md">
            <button type="button" aria-label="Dismiss" className="w-full rounded-[16px] bg-fg px-4 py-3 text-left text-[15px] font-semibold text-bg shadow-lg" onClick={() => setError(null)}>
              <span aria-hidden="true">{error.text}</span>
            </button>
            <span className="sr-only">{error.text}</span>
          </div>
        )}
      </div>
    </div>
    </BoardFilterContext.Provider>
  );
}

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
  // Today is the setting day (day/DayBoard.tsx, owner 2026-12-19). Its plan made ahead, when there is one, is a link from there.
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
      {floor.data ? <MapBoard slug={slug} day={day.data} floor={floor.data} ropes={ropes.data} today={today} onPickDay={onPickDay} onPlanDay={onPlanDay} /> : <Note>{floor.isError ? 'The map didn’t load. Reload and try again.' : 'Loading…'}</Note>}
    </SetterShell>
  );
}

export function BoardScreen() {
  const { gym: slug, date } = useParams({ strict: false }) as { gym: string; date: string };
  const gym = useSetterGym(slug);
  const { list: asList, board } = useSearch({ strict: false }) as { list?: 1; board?: 1 };
  const list = asList === 1;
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
  // The map board, and the empty day on either board.
  if (!list || !day.data.walls.some((w) => w.set)) return <MapDay slug={slug} date={date} today={due.data?.today} shell={shell} plans={board === 1} />;
  return (
    <SetterShell gym={shell} title={title}>
      <Board slug={slug} day={day.data} admin={g.role === 'admin'} />
    </SetterShell>
  );
}
