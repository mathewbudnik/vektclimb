// /setter/$gym/plan?date=: the planning board behind the Assignment page (AssignmentScreen, which "Plan a day" there
// opens; the back arrow here returns to it). Step through the days; each wall being reset is a tab
// (add walls by tapping them on the gym map), showing the wall in 3D over its colour × grade grid. The day's spread and
// warnings fold up under the tabs; a warning opens its wall's tab. Save. Saving creates or edits each wall's pending set for that date.
// Without ?date= this address is the Assignment page itself (the sidebar's Assignment link points here).
import { Link, Navigate, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { checkDay, ropeCheckInput, type SetterColor, type SetterDay, type SetterDue, type SetterGym } from '@vekt/shared';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';
import { SetterError, call, useRefreshSetter, useSetterDay, useSetterDue, useSetterFloor, useSetterGym, wallLabel } from './api';
import { kindOf, useSetterRopes } from './apiRopes';
import { dayLabel, dayOfMs } from './calendar';
import { daySpread, hasWeight, planFill, sizeOf, startsFromCurve } from './autoPlan';
import { CountGrid } from './CountGrid';
import { ageLabel } from './due';
import { gradeLabel, nClimbs } from './grades';
import { GymFloorMap } from './GymFloorMap';
import { WallView3D, zoneAccent } from './WallView3D';
import { openingAngle } from '../map/camera';
import { lowerBlocked, planPayload, planSlots, prefillOf, spread, toDistribution, totalOf, type Counts } from './plan';
import { Note, SetterShell } from './SetterShell';
import { Btn, CheckBox, Rows, ViewSwitch, glassLink, rowLight, sectionTitle, tab as tabClass } from './fields';
import { joinNames } from './wallList';
import { GapLines, SpreadChart } from './SpreadChart';
import { expectedOf, targetsFor } from './targets';
import { AutoCard, MAX_CLIMBS, MIN_CLIMBS, markOf } from './plan/AutoCard';


type DayWall = SetterDay['walls'][number];

function PlanBody({ g, day: loaded, due, date, today, onReload }: { g: SetterGym; day: SetterDay; due: SetterDue; date: string; today: string; onReload: () => Promise<void> }) {
  const navigate = useNavigate();
  const refresh = useRefreshSetter();
  // The plan is made against the day as it was when the grid filled; its rev goes with the save, so a change by
  // someone else meanwhile is refused (409 stale) instead of overwritten. Reload refills everything from the latest.
  const [day] = useState(loaded);
  // Walls already planned for this date start picked, filled from their pending set. `manual` holds every picked wall's
  // hand-entered counts (prefilled); a zone in `auto` shows the gym's curve fill at `sizes` climbs instead.
  const [manual, setManual] = useState<Record<string, Counts>>(() => Object.fromEntries(day.walls.filter((w) => w.set?.status === 'pending').map((w) => [w.id, prefillOf(w)])));
  const [initial] = useState(manual);
  const [auto, setAuto] = useState<ReadonlySet<string>>(() => new Set());
  const [sizes, setSizes] = useState<Record<string, number>>({});
  const [gridOf, setGridOf] = useState<string | null>(null); // the auto card whose grid is open
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; reload?: boolean } | null>(null);
  const [reloading, setReloading] = useState(false);
  // The tab shown: a picked wall's id, or 'add' for the map. A day with walls already planned opens on the first.
  const [tab, setTab] = useState<string>(() => Object.keys(manual).find((id) => manual[id]) ?? 'add');
  const floor = useSetterFloor(g.slug).data;
  const [pickBy, setPickBy] = useState<'map' | 'list'>('map');

  const dayWall = new Map(day.walls.map((w) => [w.id, w]));
  const dueOf = new Map(due.walls.map((w) => [w.id, w]));
  const order = [...due.walls.map((w) => w.id), ...day.walls.map((w) => w.id).filter((id) => !dueOf.has(id))];
  const pickedIds = order.filter((id) => manual[id]);

  const ropes = useSetterRopes(g.slug).data; // rope walls (round 3): 5.x columns and anchor checks
  // A gym with a curve fills its auto zones from it; rope walls and a gym with no curve keep the hand-entered counts.
  // Until the ropes read is in (pending or failed) no wall is filled, so a rope wall never counts as a boulder.
  const fill = useMemo(() => planFill(day, manual, auto, sizes, ropes ? (id) => kindOf(ropes, id) === 'rope' : null), [day, manual, auto, sizes, ropes]);
  const counts = fill?.counts ?? manual;
  const { plan, removed } = useMemo(() => planPayload(day, counts), [day, counts]);
  const slots = useMemo(() => planSlots(day, plan, (name) => wallLabel(g.slug, name)), [day, plan, g.slug]);
  const warnings = useMemo(
    () =>
      checkDay({
        slots,
        colors: day.colors.map((c) => ({ id: c.id, name: c.name, family: c.family })),
        clashes: day.clashes,
        staffNames: Object.fromEntries(day.staff.map((p) => [p.id, p.name])),
        stretchSize: Object.fromEntries(day.walls.map((w) => [w.id, w.stretchSize])),
        ...ropeCheckInput(ropes),
      }),
    [slots, day, ropes],
  );
  const wallOfSlot = new Map(slots.map((s) => [s.id, s.wallId]));
  const total = Object.values(plan).reduce((sum, dist) => sum + dist.reduce((a, d) => a + Object.values(d.counts).reduce((x, y) => x + y, 0), 0), 0);
  // Route and boulder grades don't share a chart: the day's chart is its boulders, or its routes when only rope walls are picked.
  const ropeDay = pickedIds.length > 0 && pickedIds.every((id) => kindOf(ropes, id) === 'rope');
  const planned = spread(Object.fromEntries(Object.entries(plan).filter(([id]) => (kindOf(ropes, id) === 'rope') === ropeDay)));
  // With a curve, the drawer shows the gym after the day (standing plus planned), so it agrees with each card's last line.
  const charted = daySpread(fill, planned, ropeDay);
  const dirty = JSON.stringify(counts) !== JSON.stringify(initial);
  const removedNames = removed.map((id) => wallLabel(g.slug, dayWall.get(id)!.name));

  const toggle = (w: DayWall) => {
    const { [w.id]: was, ...rest } = manual;
    const fromCurve = !was && fill && kindOf(ropes, w.id) !== 'rope' && startsFromCurve(w);
    setManual(was ? rest : { ...manual, [w.id]: prefillOf(w) });
    setAuto((a) => {
      const next = new Set(a);
      if (fromCurve) next.add(w.id);
      else next.delete(w.id);
      return next;
    });
    if (fromCurve) setSizes((s) => ({ ...s, [w.id]: s[w.id] ?? sizeOf(w) }));
  };
  // Any grid change makes the wall hand-entered: the curve no longer refills it.
  const edit = (id: string, next: Counts) => {
    setManual({ ...manual, [id]: next });
    setAuto((a) => {
      const rest = new Set(a);
      rest.delete(id);
      return rest;
    });
  };
  const refill = (w: DayWall) => {
    setSizes((s) => ({ ...s, [w.id]: s[w.id] ?? sizeOf(w) }));
    setAuto((a) => new Set(a).add(w.id));
  };
  const openWarning = (slotIds: string[]) => {
    const wallId = slotIds.map((id) => wallOfSlot.get(id)).find((id) => id && counts[id]);
    if (wallId) setTab(wallId);
  };

  const payload = Object.entries(plan).map(([wallId, distribution]) => ({ wallId, distribution }));

  const goTo = (to: string) => void navigate({ to: '/setter/$gym/plan', params: { gym: g.slug }, search: { date: to }, replace: true });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('PUT', `/gyms/${g.slug}/day/${date}`, { walls: payload, rev: day.rev });
      await refresh();
      void navigate({ to: '/setter/$gym/day/$date', params: { gym: g.slug, date }, search: { board: 1 } });
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      if (code === 'slot_taken') {
        const named = lowerBlocked(day, plan, (name) => wallLabel(g.slug, name));
        setError({ text: `${named.length ? named.join(' ') : `${joinNames((e as SetterError).holders) || 'Someone'} already took a climb you lowered.`} Lower it after they release it.` });
      } else if (code === 'stale') setError({ text: 'The plan changed while you were editing. Reload to see it, then make your change again.', reload: true });
      else if (code === 'pending_exists') setError({ text: `Someone just planned ${(e as SetterError).wall ?? 'one of these walls'}. Reload to see it.`, reload: true });
      else if (code === 'not_run_by_vekt') setError({ text: 'This gym’s climbs still come from Plastic.' });
      else setError({ text: 'That didn’t save. Try again.' });
      setBusy(false);
    }
  };
  const reload = async () => {
    setReloading(true);
    await onReload();
    setReloading(false);
  };

  const floorWall = new Map((floor?.walls ?? []).map((w) => [w.id, w]));
  // A wall's tab that was removed falls back to the first picked wall, or the map.
  const shown = tab === 'add' || counts[tab] ? tab : (pickedIds[0] ?? 'add');
  const tapWall = (id: string) => {
    const w = dayWall.get(id);
    if (!w || w.set?.status === 'current') return;
    toggle(w);
  };
  const stepDay = (n: number) => {
    const d = new Date(`${date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    const to = d.toISOString().slice(0, 10);
    if (dirty) setLeaveTo(to);
    else goTo(to);
  };
  const sw = shown === 'add' ? null : dayWall.get(shown);
  const fw = shown === 'add' ? undefined : floorWall.get(shown);
  const dueRow = shown === 'add' ? undefined : dueOf.get(shown);
  const carded = Boolean(fill && sw && kindOf(ropes, shown) !== 'rope'); // the shown wall gets the curve's card
  const grid = sw && (
    <CountGrid colors={day.colors} counts={counts[shown]!} maxGrade={day.maxGrade} kind={kindOf(ropes, shown)} onChange={(next) => edit(shown, next)} />
  );

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center gap-2 px-4 pt-3 pb-2 lg:px-8">
        <GlassButton lens={false} className="size-11 shrink-0" aria-label="Day before" onClick={() => stepDay(-1)}>
          <RemixIcon name="arrowLeftS" className="size-6" />
        </GlassButton>
        <label className={`relative flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1 ${sectionTitle}`}>
          {date === today ? `Today, ${dayLabel(date, 'weekday')}` : dayLabel(date, 'weekday')}
          <RemixIcon name="caretDown" className="size-5 text-fg-muted" />
          <input
            type="date"
            aria-label="Pick a day"
            className="absolute inset-0 opacity-0"
            value={date}
            onChange={(e) => e.target.value && (dirty ? setLeaveTo(e.target.value) : goTo(e.target.value))}
          />
        </label>
        <GlassButton lens={false} className="size-11 shrink-0" aria-label="Day after" onClick={() => stepDay(1)}>
          <RemixIcon name="arrowRightS" className="size-6" />
        </GlassButton>
      </div>

      {leaveTo && (
        <div className="mx-4 mb-2 flex flex-wrap items-center gap-3 rounded-[14px] bg-white/[0.06] px-4 py-3 lg:mx-8" role="alert">
          <p className="text-[15px] font-semibold">Leave this day? Your changes aren’t saved.</p>
          <div className="ml-auto flex gap-2">
            <Btn onClick={() => setLeaveTo(null)}>Stay</Btn>
            <Btn kind="danger" onClick={() => goTo(leaveTo)}>Leave</Btn>
          </div>
        </div>
      )}

      <div role="tablist" aria-label="Walls being reset" className="flex gap-2 overflow-x-auto px-4 py-2 lg:px-8">
        {pickedIds.map((id) => (
          <button key={id} type="button" role="tab" aria-selected={shown === id} className={tabClass} onClick={() => setTab(id)}>
            {wallLabel(g.slug, dayWall.get(id)!.name)}
            <span className="text-[13px] font-normal tabular-nums opacity-60">{totalOf(counts[id]!)}</span>
          </button>
        ))}
        <button type="button" role="tab" aria-selected={shown === 'add'} className={tabClass} onClick={() => setTab('add')}>
          <RemixIcon name="add" className="size-5" />
          Walls
        </button>
      </div>

      {shown === 'add' ? (
        <section aria-label="Pick walls" className="flex flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 lg:px-8">
            <div className="w-44">
              <ViewSwitch label="Pick walls on" value={pickBy} options={[{ value: 'map', label: 'Map' }, { value: 'list', label: 'List' }]} onChange={setPickBy} />
            </div>
            <p className="min-w-0 flex-1 text-[15px] text-fg-muted">Pick the walls being reset on this day.</p>
          </div>
          {pickBy === 'list' ? (
            <div className="mx-4 mb-3 lg:mx-8"><Rows>
              {order.map((id) => {
                const w = dayWall.get(id);
                if (!w) return null;
                const locked = w.set?.status === 'current';
                const age = dueOf.get(id);
                return (
                  <div key={id}>
                    <label {...rowLight} className={`vekt-glass-row flex min-h-[50px] items-center gap-3 px-4 ${locked ? 'opacity-50' : 'cursor-pointer'}`}>
                      <span className="min-w-0 flex-1 truncate text-[16px]">{wallLabel(g.slug, w.name)}</span>
                      <span className="shrink-0 text-[13px] text-fg-muted">{locked ? 'Set today' : age ? ageLabel(age).text : 'Nothing up'}</span>
                      <CheckBox aria-label={wallLabel(g.slug, w.name)} checked={Boolean(counts[id])} disabled={locked} onChange={() => toggle(w)} />
                    </label>
                  </div>
                );
              })}
            </Rows></div>
          ) : floor ? (
            <GymFloorMap
              floor={floor}
              slug={g.slug}
              colors={new Map(day.colors.map((c) => [c.id, c as SetterColor]))}
              label={(wallId, grade) => gradeLabel(grade, kindOf(ropes, wallId))}
              nameOf={(name) => wallLabel(g.slug, name)}
              angle={openingAngle(g.slug)}
              picked={new Set(pickedIds)}
              chips={false}
              onWall={tapWall}
              className="min-h-[300px] flex-1"
            />
          ) : (
            <Note>Loading the map…</Note>
          )}
          {pickedIds.length > 0 && (
            <div className="px-4 py-3 lg:px-8">
              <Btn kind="fill" onClick={() => setTab(pickedIds[0]!)}>
                Fill in {pickedIds.length === 1 ? 'the wall' : `the ${pickedIds.length} walls`}
              </Btn>
            </div>
          )}
        </section>
      ) : (
        sw && (
          <section key={shown} id={`plan-wall-${shown}`} aria-label={wallLabel(g.slug, sw.name)} className="flex flex-col gap-3 pb-4">
            {fw && (
              <WallView3D
                polyline={fw.polyline}
                zone={fw.zone}
                pads={[]}
                parts={fw.parts}
                angle={openingAngle(g.slug)}
                accent={zoneAccent(g.slug, sw.name)}
                compact
                climbs={fw.climbs.map((c) => {
                  const k = day.colors.find((x) => x.id === c.colorId);
                  return { id: c.id, pin: c.pin, hex: k?.hex ?? '#888888', hex2: k?.hex2 ?? null, label: gradeLabel(c.grade, kindOf(ropes, shown)) };
                })}
              />
            )}
            <div className="flex items-start justify-between gap-3 px-4 lg:px-8">
              <div className="min-w-0">
                <h2 className="text-[17px] font-semibold">{wallLabel(g.slug, sw.name)}</h2>
                <p className="text-[13px] text-fg-muted">
                  {[dueRow ? ageLabel(dueRow).text : null, sw.set?.status === 'pending' ? 'Planned for this day' : sw.otherPending ? `Planned for ${dayLabel(dayOfMs(sw.otherPending.setDate), 'weekday')}: saving moves it here` : 'Filled from the climbs up now'].filter(Boolean).join(' · ')}
                </p>
                {removed.includes(shown) && <p className="text-[13px] font-semibold text-ink-vermilion-text">Saving removes its plan for this day</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                {!carded && <Btn onClick={() => edit(shown, {})}>Clear</Btn>}
                <Btn onClick={() => toggle(sw)}>Remove</Btn>
              </div>
            </div>
            <div className="px-4 lg:px-8">
              {carded ? (
                <AutoCard
                  size={auto.has(shown) ? (sizes[shown] ?? 0) : totalOf(counts[shown]!)}
                  onSize={(n) => setSizes({ ...sizes, [shown]: Math.min(MAX_CLIMBS, Math.max(MIN_CLIMBS, n)) })}
                  counts={counts[shown]!}
                  colors={day.colors}
                  need={fill!.need}
                  after={fill!.after}
                  targets={day.targets}
                  edited={!auto.has(shown)}
                  mark={markOf(sw, counts[shown]!)}
                  onEdit={() => setGridOf(shown)}
                  onRefill={() => refill(sw)}
                  showGrid={gridOf === shown}
                >
                  <div className="flex flex-col gap-2">
                    {grid}
                    <div>
                      <Btn onClick={() => edit(shown, {})}>Clear</Btn>
                    </div>
                  </div>
                </AutoCard>
              ) : (
                <>
                  {!hasWeight(day.targets) && kindOf(ropes, shown) !== 'rope' && (
                    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                      <p className="text-[13px] text-fg-muted">No gym curve yet.</p>
                      <Link to="/setter/$gym/targets" params={{ gym: g.slug }} state={{ from: `/setter/${g.slug}/plan` }} className={glassLink}>
                        Set one in Targets
                      </Link>
                    </div>
                  )}
                  {grid}
                </>
              )}
              {targetsFor(sw.targets, null) && (
                <div className="mt-2 flex flex-col gap-1">
                  <p className="text-[13px] text-fg-muted">This wall has its own spread.</p>
                  <GapLines targets={sw.targets} planned={spread({ [shown]: toDistribution(counts[shown]!) })} />
                </div>
              )}
            </div>
          </section>
        )
      )}

      {pickedIds.length > 0 && (
        <details className="group px-4 py-3 lg:px-8">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-[15px] [&::-webkit-details-marker]:hidden">
            <RemixIcon name="arrowRightS" className="size-5 text-fg-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" />
            <span className="font-semibold">The day:</span>
            <span className="tabular-nums">{nClimbs(total)} on {pickedIds.length} {pickedIds.length === 1 ? 'wall' : 'walls'}</span>
            {warnings.length > 0 && <span className="font-semibold text-ink-vermilion-text">· {warnings.length} {warnings.length === 1 ? 'warning' : 'warnings'}</span>}
          </summary>
          <div className="flex flex-col gap-4 pt-3 lg:max-w-[980px]">
            {charted !== planned && <p className="text-[13px] text-fg-muted">The gym after this day, against its curve.</p>}
            <SpreadChart planned={charted} expected={ropeDay ? null : expectedOf(targetsFor(null, day.targets), charted)} kind={ropeDay ? 'rope' : 'boulder'} />
            {!ropeDay && <GapLines targets={targetsFor(null, day.targets)} planned={charted} />}
            {warnings.length === 0 ? (
              <p className="text-[15px] text-fg-muted">No warnings.</p>
            ) : (
              <Rows name="Warnings">
                {warnings.map((w) => (
                  <div key={`${w.kind}|${w.slotIds.join(',')}|${w.text}`}>
                    <button type="button" onClick={() => openWarning(w.slotIds)} {...rowLight} className="vekt-glass-row flex min-h-[50px] w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-[15px] text-ink-vermilion-text">
                      <span className="min-w-0 flex-1">{w.text}</span>
                      <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-fg-muted" />
                    </button>
                  </div>
                ))}
              </Rows>
            )}
          </div>
        </details>
      )}

      <div className="sticky bottom-0 mt-auto flex flex-wrap items-center gap-3 bg-bg/90 px-4 py-3 backdrop-blur-xl lg:px-8">
        {removedNames.length > 0 && <p className="w-full text-[15px]">Removes the plan for {removedNames.join(' and ')}</p>}
        {error && (
          <div className="flex w-full flex-wrap items-center gap-3" role="alert">
            <p className="min-w-0 flex-1 text-[15px] text-ink-vermilion-text">{error.text}</p>
            {error.reload && (
              <Btn disabled={reloading} onClick={() => void reload()}>
                Reload
              </Btn>
            )}
          </div>
        )}
        <Link to="/setter/$gym/day/$date" params={{ gym: g.slug, date }} className={glassLink}>
          Board
        </Link>
        <p className="text-[15px] font-semibold tabular-nums">{nClimbs(total)}</p>
        <Btn kind="fill" className="ml-auto" disabled={busy || (payload.length === 0 && removed.length === 0)} onClick={save}>
          Save plan
        </Btn>
      </div>
    </div>
  );
}

export function PlanScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const { date: picked } = useSearch({ strict: false }) as { date?: string };
  const gym = useSetterGym(slug);
  const due = useSetterDue(slug);
  const date = picked ?? '';
  const day = useSetterDay(slug, date, { poll: false });
  // Bumped by Reload: the grid starts again from the day as the server now has it.
  const [gen, setGen] = useState(0);
  const reload = async () => {
    await day.refetch();
    setGen((n) => n + 1);
  };
  const title = 'Plan a day';
  const back = { to: `/setter/${slug}/assignment`, label: 'Assignment' };
  // Plan a day with no date (the Map and Gym pages) plans the gym's today; it used to land back on Assignment.
  if (!picked) {
    if (due.data) return <Navigate to="/setter/$gym/plan" params={{ gym: slug }} search={{ date: due.data.today }} replace />;
    if (due.isPending) return <SetterShell title={title} back={back}><Note>Loading…</Note></SetterShell>;
    return <Navigate to="/setter/$gym/assignment" params={{ gym: slug }} replace />;
  }
  if (gym.isPending || due.isPending) return <SetterShell title={title} back={back}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title} back={back}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!g.runByVekt) return <SetterShell gym={shell} title={title} back={back}><Note>This gym’s climbs still come from Plastic. An admin can move it to VEKT on the Home page.</Note></SetterShell>;
  if (due.data && day.isPending) return <SetterShell gym={shell} title={title} back={back}><Note>Loading…</Note></SetterShell>;
  if (!due.data || !day.data) return <SetterShell gym={shell} title={title} back={back}><Note>The day didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell gym={shell} title={title} back={back}>
      <PlanBody key={`${date}:${gen}`} g={g} day={day.data} due={due.data} date={date} today={due.data.today} onReload={reload} />
    </SetterShell>
  );
}
