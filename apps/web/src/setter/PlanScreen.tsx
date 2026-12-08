// /setter/$gym/plan?date=: plan a setting day. Pick the walls being reset, fill a colour × grade grid for each, watch
// the spread and the warnings change, save. Saving creates or edits each wall's pending set for that date.
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { checkDay, ropeCheckInput, type SetterDay, type SetterDue, type SetterGym } from '@vekt/shared';
import { pill } from '../design/pill';
import { SetterError, call, useRefreshSetter, useSetterDay, useSetterDue, useSetterGym } from './api';
import { kindOf, useSetterRopes } from './apiRopes';
import { dayLabel, dayOfMs } from './calendar';
import { CountGrid } from './CountGrid';
import { dueLabel, type DueTone } from './due';
import { nClimbs } from './grades';
import { lowerBlocked, planPayload, planSlots, prefillOf, spread, toDistribution, type Counts } from './plan';
import { Note, SetterShell, primary } from './SetterShell';
import { joinNames } from './wallList';
import { GapLines, SpreadChart } from './SpreadChart';
import { expectedOf, targetsFor } from './targets';

const input = 'min-h-11 rounded-lg border border-hair-strong bg-bg px-3 text-[16px] outline-none focus:border-fg';
const TONE: Record<DueTone, string> = { over: 'font-semibold text-ink-vermilion-text', soon: 'font-semibold', ok: 'text-fg-muted', none: 'text-fg-muted' };

type DayWall = SetterDay['walls'][number];

function PlanBody({ g, day: loaded, due, date, onReload }: { g: SetterGym; day: SetterDay; due: SetterDue; date: string; onReload: () => Promise<void> }) {
  const navigate = useNavigate();
  const refresh = useRefreshSetter();
  // The plan is made against the day as it was when the grid filled; its rev goes with the save, so a change by
  // someone else meanwhile is refused (409 stale) instead of overwritten. Reload refills everything from the latest.
  const [day] = useState(loaded);
  // Walls already planned for this date start picked, filled from their pending set.
  const [counts, setCounts] = useState<Record<string, Counts>>(() => Object.fromEntries(day.walls.filter((w) => w.set?.status === 'pending').map((w) => [w.id, prefillOf(w)])));
  const [initial] = useState(counts);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; reload?: boolean } | null>(null);
  const [reloading, setReloading] = useState(false);

  const dayWall = new Map(day.walls.map((w) => [w.id, w]));
  const dueOf = new Map(due.walls.map((w) => [w.id, w]));
  const order = [...due.walls.map((w) => w.id), ...day.walls.map((w) => w.id).filter((id) => !dueOf.has(id))];
  const pickedIds = order.filter((id) => counts[id]);

  const ropes = useSetterRopes(g.slug).data; // rope walls (round 3): 5.x columns and anchor checks
  const { plan, removed } = useMemo(() => planPayload(day, counts), [day, counts]);
  const slots = useMemo(() => planSlots(day, plan), [day, plan]);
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
  const dirty = JSON.stringify(counts) !== JSON.stringify(initial);
  const removedNames = removed.map((id) => dayWall.get(id)!.name);

  const toggle = (w: DayWall) => {
    const { [w.id]: was, ...rest } = counts;
    setCounts(was ? rest : { ...counts, [w.id]: prefillOf(w) });
  };
  const scrollTo = (slotIds: string[]) => {
    const wallId = slotIds.map((id) => wallOfSlot.get(id)).find((id) => id && counts[id]);
    document.getElementById(`plan-wall-${wallId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const payload = Object.entries(plan).map(([wallId, distribution]) => ({ wallId, distribution }));

  const goTo = (to: string) => void navigate({ to: '/setter/$gym/plan', params: { gym: g.slug }, search: { date: to }, replace: true });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('PUT', `/gyms/${g.slug}/day/${date}`, { walls: payload, rev: day.rev });
      await refresh();
      void navigate({ to: '/setter/$gym/day/$date', params: { gym: g.slug, date } });
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      if (code === 'slot_taken') {
        const named = lowerBlocked(day, plan);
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

  return (
    <>
      <div className="flex flex-col gap-6 px-4 py-5 lg:max-w-[980px] lg:px-8">
        <label className="flex flex-col gap-1 text-[15px] font-semibold sm:max-w-60">
          Date
          <input className={input} type="date" value={date} onChange={(e) => e.target.value && (dirty ? setLeaveTo(e.target.value) : goTo(e.target.value))} />
        </label>

        {leaveTo && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-hair p-3" role="alert">
            <p className="text-[15px] font-semibold">Leave this day? Your changes aren’t saved.</p>
            <div className="ml-auto flex gap-2">
              <button type="button" className={pill} onClick={() => setLeaveTo(null)}>Stay</button>
              <button type="button" className={pill} onClick={() => goTo(leaveTo)}>Leave</button>
            </div>
          </div>
        )}

        <section aria-label="Walls">
          <p className="mb-2 text-[15px] font-semibold">Walls being reset</p>
          <ul className="divide-y divide-hair border-y border-hair">
            {order.map((id) => {
              const w = dayWall.get(id);
              if (!w) return null;
              const live = w.set?.status === 'current';
              const d = dueOf.get(id);
              const label = live ? { text: 'Live today', tone: 'none' as DueTone } : d ? dueLabel(d) : null;
              return (
                <li key={id}>
                  <label className={`flex min-h-12 items-center gap-3 py-2 ${live ? '' : 'cursor-pointer'}`}>
                    {live ? <span className="size-5 shrink-0" aria-hidden="true" /> : <input type="checkbox" className="size-5 shrink-0 accent-fg" checked={!!counts[id]} onChange={() => toggle(w)} />}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-semibold">{w.name}</span>
                      {w.otherPending && <span className="text-[13px] text-fg-muted">Planned for {dayLabel(dayOfMs(w.otherPending.setDate), 'weekday')}: saving moves it to this day</span>}
                      {removed.includes(id) && <span className="text-[13px] font-semibold text-ink-vermilion-text">Saving removes its plan for this day</span>}
                    </span>
                    {label && <span className={`shrink-0 text-[14px] ${TONE[label.tone]}`}>{label.text}</span>}
                  </label>
                </li>
              );
            })}
          </ul>
        </section>

        {pickedIds.length > 0 && (
          <section aria-label="The day so far" className="flex flex-col gap-4">
            <p className="text-[15px]">
              <span className="font-semibold tabular-nums">{nClimbs(total)}</span>
              <span className="text-fg-muted"> on {pickedIds.length} {pickedIds.length === 1 ? 'wall' : 'walls'}</span>
            </p>
            <SpreadChart planned={planned} expected={ropeDay ? null : expectedOf(targetsFor(null, day.targets), planned)} kind={ropeDay ? 'rope' : 'boulder'} />
            {!ropeDay && <GapLines targets={targetsFor(null, day.targets)} planned={planned} />}
            {warnings.length === 0 ? (
              <p className="text-[15px] text-fg-muted">No warnings.</p>
            ) : (
              <ul className="flex flex-col gap-2" aria-label="Warnings">
                {warnings.map((w) => (
                  <li key={`${w.kind}|${w.slotIds.join(',')}|${w.text}`}>
                    <button type="button" onClick={() => scrollTo(w.slotIds)} className="min-h-11 w-full rounded-lg border border-hair px-3 py-2 text-left text-[15px] text-ink-vermilion-text">
                      {w.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {pickedIds.map((id) => {
          const w = dayWall.get(id)!;
          return (
            <section key={id} id={`plan-wall-${id}`} aria-label={w.name} className="scroll-mt-4">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-semibold">{w.name}</h2>
                <button type="button" className={pill} onClick={() => setCounts({ ...counts, [id]: {} })}>
                  Clear
                </button>
              </div>
              <p className="mb-2 text-[13px] text-fg-muted">
                {w.set?.status === 'pending' ? 'Planned for this day.' : w.set ? 'Up now, set on this day. Saving plans a new set.' : w.otherPending ? 'Filled from its planned set; saving moves that set here.' : 'Filled from the climbs up now.'}
              </p>
              <CountGrid colors={day.colors} counts={counts[id]!} maxGrade={day.maxGrade} kind={kindOf(ropes, id)} onChange={(next) => setCounts({ ...counts, [id]: next })} />
              {targetsFor(w.targets, null) && (
                <div className="mt-2 flex flex-col gap-1">
                  <p className="text-[13px] text-fg-muted">This wall has its own spread.</p>
                  <GapLines targets={w.targets} planned={spread({ [id]: toDistribution(counts[id]!) })} />
                </div>
              )}
            </section>
          );
        })}
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-hair bg-bg px-4 py-3 lg:px-8">
        {removedNames.length > 0 && <p className="w-full text-[15px]">Removes the plan for {removedNames.join(' and ')}</p>}
        {error && (
          <div className="flex w-full flex-wrap items-center gap-3" role="alert">
            <p className="min-w-0 flex-1 text-[15px] text-ink-vermilion-text">{error.text}</p>
            {error.reload && (
              <button type="button" className={pill} disabled={reloading} onClick={() => void reload()}>
                Reload
              </button>
            )}
          </div>
        )}
        <p className="text-[15px] font-semibold tabular-nums">{nClimbs(total)}</p>
        <button type="button" className={`${primary} ml-auto`} disabled={busy || (payload.length === 0 && removed.length === 0)} onClick={save}>
          Save plan
        </button>
      </div>
    </>
  );
}

export function PlanScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const { date: picked } = useSearch({ strict: false }) as { date?: string };
  const gym = useSetterGym(slug);
  const due = useSetterDue(slug);
  const date = picked ?? due.data?.today ?? '';
  const day = useSetterDay(slug, date, { poll: false });
  // Bumped by Reload: the grid starts again from the day as the server now has it.
  const [gen, setGen] = useState(0);
  const reload = async () => {
    await day.refetch();
    setGen((n) => n + 1);
  };
  const title = 'Plan a day';
  if (gym.isPending || due.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!g.runByVekt) return <SetterShell gym={shell} title={title}><Note>This gym’s climbs still come from Plastic. An admin can move it to VEKT on the What’s due page.</Note></SetterShell>;
  if (due.data && day.isPending) return <SetterShell gym={shell} title={title}><Note>Loading…</Note></SetterShell>;
  if (!due.data || !day.data) return <SetterShell gym={shell} title={title}><Note>The day didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell gym={shell} title={title}>
      <PlanBody key={`${date}:${gen}`} g={g} day={day.data} due={due.data} date={date} onReload={reload} />
    </SetterShell>
  );
}
