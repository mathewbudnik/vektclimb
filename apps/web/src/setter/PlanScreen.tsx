// /setter/$gym/plan?date=: plan a setting day. Pick the walls being reset, fill a colour × grade grid for each, watch
// the spread and the warnings change, save. Saving creates or edits each wall's pending set for that date.
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { checkDay, type SetterDay, type SetterDue, type SetterGym } from '@vekt/shared';
import { pill } from '../design/pill';
import { SetterError, call, useRefreshSetter, useSetterDay, useSetterDue, useSetterGym } from './api';
import { CountGrid } from './CountGrid';
import { dueLabel, type DueTone } from './due';
import { nClimbs } from './grades';
import { countsOf, lowerBlocked, planSlots, spread, toDistribution, totalOf, type Counts } from './plan';
import { Note, SetterShell, primary } from './SetterShell';

const today = () => new Date().toLocaleDateString('en-CA');
const input = 'min-h-11 rounded-lg border border-hair-strong bg-bg px-3 text-[16px] outline-none focus:border-fg';
const shortDay = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
const TONE: Record<DueTone, string> = { over: 'font-semibold text-ink-vermilion-text', soon: 'font-semibold', ok: 'text-fg-muted', none: 'text-fg-muted' };

type DayWall = SetterDay['walls'][number];
const planned = (w: DayWall): Counts => countsOf(w.set ? w.set.climbs : w.live);

/** One bar per grade V0 to V10 (more when a higher grade is planned), then no grade, with the count on each bar. */
function SpreadChart({ counts }: { counts: Record<string, number> }) {
  const top = Math.max(10, ...Object.keys(counts).filter((k) => k !== 'none').map(Number));
  const keys = [...Array.from({ length: top + 1 }, (_, g) => String(g)), ...(counts.none ? ['none'] : [])];
  const max = Math.max(1, ...Object.values(counts));
  return (
    <div className="flex h-32 items-end gap-1" role="img" aria-label={`Climbs per grade: ${keys.filter((k) => counts[k]).map((k) => `${k === 'none' ? 'no grade' : `V${k}`} ${counts[k]}`).join(', ') || 'none yet'}`}>
      {keys.map((k) => (
        <div key={k} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <span className="text-[12px] font-semibold tabular-nums">{counts[k] ?? ''}</span>
          <div className={`w-full rounded-t ${counts[k] ? 'bg-fg' : 'bg-hair'}`} style={{ height: counts[k] ? `${Math.max(6, Math.round(((counts[k] ?? 0) / max) * 72))}px` : '2px' }} />
          <span className="text-[11px] text-fg-muted">{k === 'none' ? 'V?' : k}</span>
        </div>
      ))}
    </div>
  );
}

function PlanBody({ g, day, due, date }: { g: SetterGym; day: SetterDay; due: SetterDue; date: string }) {
  const navigate = useNavigate();
  const refresh = useRefreshSetter();
  // Walls already planned for this date start picked, filled from their pending set.
  const [counts, setCounts] = useState<Record<string, Counts>>(() => Object.fromEntries(day.walls.filter((w) => w.set?.status === 'pending').map((w) => [w.id, planned(w)])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dayWall = new Map(day.walls.map((w) => [w.id, w]));
  const dueOf = new Map(due.walls.map((w) => [w.id, w]));
  const order = [...due.walls.map((w) => w.id), ...day.walls.map((w) => w.id).filter((id) => !dueOf.has(id))];
  const pickedIds = order.filter((id) => counts[id]);

  const plan = useMemo(() => Object.fromEntries(Object.entries(counts).map(([id, c]) => [id, toDistribution(c)])), [counts]);
  const slots = useMemo(() => planSlots(day, plan), [day, plan]);
  // Only warnings that involve a climb being planned: duplicates among climbs nobody is touching aren't this day's to fix.
  const warnings = useMemo(
    () =>
      checkDay({
        slots,
        colors: day.colors.map((c) => ({ id: c.id, name: c.name, family: c.family })),
        clashes: day.clashes,
        staffNames: Object.fromEntries(day.staff.map((p) => [p.id, p.name])),
        stretchSize: Object.fromEntries(day.walls.map((w) => [w.id, w.stretchSize])),
      }).filter((w) => w.slotIds.some((id) => id.startsWith('plan:'))),
    [slots, day],
  );
  const wallOfSlot = new Map(slots.map((s) => [s.id, s.wallId]));
  const total = Object.values(counts).reduce((sum, c) => sum + totalOf(c), 0);

  const toggle = (w: DayWall) => {
    const { [w.id]: was, ...rest } = counts;
    setCounts(was ? rest : { ...counts, [w.id]: planned(w) });
  };
  const scrollTo = (slotIds: string[]) => {
    const wallId = slotIds.map((id) => wallOfSlot.get(id)).find((id) => id && counts[id]);
    document.getElementById(`plan-wall-${wallId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // A picked wall with nothing in it and nothing saved for this date isn't worth an empty pending set.
  const payload = pickedIds.filter((id) => totalOf(counts[id]!) > 0 || dayWall.get(id)?.set).map((wallId) => ({ wallId, distribution: plan[wallId]! }));
  const hadPending = day.walls.some((w) => w.set?.status === 'pending');

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('PUT', `/gyms/${g.slug}/day/${date}`, { walls: payload });
      await refresh();
      void navigate({ to: '/setter/$gym/assignment', params: { gym: g.slug }, search: { date } });
    } catch (e) {
      if (e instanceof SetterError && e.code === 'slot_taken') {
        const named = lowerBlocked(day, plan);
        setError(`${named.length ? named.join(' ') : `${e.holders.join(' and ') || 'Someone'} already took a climb you lowered.`} Lower it after they release it.`);
      } else if (e instanceof SetterError && e.code === 'not_run_by_vekt') setError('This gym’s climbs still come from Plastic.');
      else setError('That didn’t save. Try again.');
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-6 px-4 py-5 lg:max-w-[980px] lg:px-8">
        <label className="flex flex-col gap-1 text-[15px] font-semibold sm:max-w-60">
          Date
          <input className={input} type="date" value={date} onChange={(e) => e.target.value && void navigate({ to: '/setter/$gym/plan', params: { gym: g.slug }, search: { date: e.target.value }, replace: true })} />
        </label>

        <section aria-label="Walls">
          <p className="mb-2 text-[15px] font-semibold">Walls being reset</p>
          <ul className="divide-y divide-hair border-y border-hair">
            {order.map((id) => {
              const w = dayWall.get(id);
              if (!w) return null;
              const d = dueOf.get(id);
              const label = d ? dueLabel(d) : null;
              return (
                <li key={id}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                    <input type="checkbox" className="size-5 shrink-0 accent-indigo" checked={!!counts[id]} onChange={() => toggle(w)} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-semibold">{w.name}</span>
                      {w.otherPending != null && <span className="text-[13px] text-fg-muted">Planned for {shortDay(w.otherPending)}: saving moves it to this day</span>}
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
            <SpreadChart counts={spread(plan)} />
            {warnings.length === 0 ? (
              <p className="text-[15px] text-fg-muted">No warnings.</p>
            ) : (
              <ul className="flex flex-col gap-2" aria-label="Warnings">
                {warnings.map((w) => (
                  <li key={`${w.kind}|${w.slotIds.join(',')}`}>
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
                {w.set?.status === 'pending' ? 'Planned for this day.' : w.set ? 'Up now, set on this day. Saving plans a new pending set.' : 'Filled from the climbs up now.'}
              </p>
              <CountGrid colors={day.colors} counts={counts[id]!} onChange={(next) => setCounts({ ...counts, [id]: next })} />
            </section>
          );
        })}
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-hair bg-bg px-4 py-3 lg:px-8">
        {error && <p className="w-full text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
        <p className="text-[15px] font-semibold tabular-nums">{nClimbs(total)}</p>
        <button type="button" className={`${primary} ml-auto`} disabled={busy || (payload.length === 0 && !hadPending)} onClick={save}>
          Save plan
        </button>
      </div>
    </>
  );
}

export function PlanScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const { date: picked } = useSearch({ strict: false }) as { date?: string };
  const date = picked ?? today();
  const gym = useSetterGym(slug);
  const due = useSetterDue(slug);
  const day = useSetterDay(slug, date);
  const title = 'Plan a day';
  if (gym.isPending || due.isPending || day.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!g.runByVekt) return <SetterShell gym={shell} title={title}><Note>This gym’s climbs still come from Plastic. An admin can move it to VEKT on the What’s due page.</Note></SetterShell>;
  if (!due.data || !day.data) return <SetterShell gym={shell} title={title}><Note>The day didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell gym={shell} title={title}>
      <PlanBody key={date} g={g} day={day.data} due={due.data} date={date} />
    </SetterShell>
  );
}
