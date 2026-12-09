// /setter/$gym/wall/$wall/reset: Plastic's wall reset. A full reset plans a new set from a colour × grade count grid,
// kept pending or put up straight away; a fill-in adds climbs from the same grid to the pending or current set.
// Projected stats show the wall and the gym as they will be, against the targets, as Plastic's reset page does.
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { gradeLabelOf, type GradeTargets, type SetterSet, type WallKind } from '@vekt/shared';
import { pill } from '../design/pill';
import { SetterError, call, day, wallLabel, useRefreshSetter, useSetterDue, useSetterFloor, useSetterGym, useSetterWall, useTargets } from './api';
import { kindOf, useSetterRopes } from './apiRopes';
import { CountGrid } from './CountGrid';
import { nClimbs } from './grades';
import type { GradeBar, KindStats } from './overview/stats';
import { GradeChart } from './overview/StatsCharts';
import { countsOf, totalOf, toDistribution, type Counts } from './plan';
import { perGrade, pourColour, pourInto, projectReset, targetLines } from './resetStats';
import { Note, SetterShell, primary } from './SetterShell';
import { expectedOf, targetsFor } from './targets';

const input = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-3 text-[16px] outline-none focus:border-fg';

/** An empty chart still shows its grades: V0 to V10 on boulders (a route chart has no fixed range). */
const EMPTY: Record<WallKind, GradeBar[]> = { boulder: Array.from({ length: 11 }, (_, grade) => ({ grade, total: 0, parts: [] })), rope: [] };

/** One projected chart: a heading with its count, the grade chart, and the grades the targets call out. */
function Projected({ title, count, stats, ghost, stackGhost, kind, targets }: { title: string; count: string; stats: KindStats | null; ghost?: KindStats | null; stackGhost?: boolean; kind: WallKind; targets: GradeTargets | null }) {
  const planned = perGrade(stats, stackGhost ? (ghost ?? null) : null);
  // Targets are boulder grades; a route wall's chart is drawn without them.
  const want = kind === 'boulder' ? expectedOf(targets, planned) : null;
  const lines = targetLines(planned, want);
  return (
    <section className="flex min-w-0 flex-col gap-2" aria-label={title}>
      <p className="flex items-baseline gap-2 text-[15px]">
        <span className="font-semibold">{title}</span>
        <span className="tabular-nums text-fg-muted">{count}</span>
      </p>
      <GradeChart bars={stats?.bars ?? EMPTY[kind]} ghost={ghost?.bars} stackGhost={stackGhost} kind={kind} targets={want} />
      {want && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]" aria-label={`${title} against the targets`}>
          {lines.length === 0 && <li className="text-fg-muted">Every grade on target</li>}
          {lines.map((l) => (
            <li key={l.grade} className={l.verdict === 'off' ? 'font-semibold text-ink-vermilion-text' : 'text-fg-muted'}>
              {gradeLabelOf(l.grade, kind)} {l.count} of {l.target}{l.verdict === 'off' ? ', off target' : ''}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}


export function ResetScreen() {
  const { gym: slug, wall: wallId } = useParams({ strict: false }) as { gym: string; wall: string };
  const { mode } = useSearch({ strict: false }) as { mode?: 'fill' };
  const navigate = useNavigate();
  const refresh = useRefreshSetter();
  const gym = useSetterGym(slug);
  const wall = useSetterWall(wallId);
  const fill = mode === 'fill';
  const [name, setName] = useState<string | null>(null);
  const due = useSetterDue(slug);
  // The set date starts on the gym's today (the viewer's own day until that is known).
  const [picked, setDate] = useState<string | null>(null);
  const date = picked ?? due.data?.today ?? new Date().toLocaleDateString('en-CA');
  const [notes, setNotes] = useState('');
  const [counts, setCounts] = useState<Counts>({});
  const floor = useSetterFloor(slug);
  const ropes = useSetterRopes(slug);
  const targetsView = useTargets(slug).data;
  // Plastic shows the set being added to straight away on a fill-in, and leaves the previous set off on a full reset.
  const [showOld, setShowOld] = useState(fill);
  const [pickedPour, setPour] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = { to: `/setter/${slug}/wall/${wallId}`, label: 'Back to the wall' };
  const title = fill ? 'Fill-in' : 'Reset';
  if (gym.isPending || wall.isPending) return <SetterShell title={title} back={back}><Note>Loading…</Note></SetterShell>;
  if (!gym.data || !wall.data) return <SetterShell title={title} back={back}><Note>This wall couldn’t be loaded.</Note></SetterShell>;
  const g = gym.data;
  const w = wall.data;
  const target = w.pending ?? w.current;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!g.runByVekt) return <SetterShell gym={shell} title={title} back={back}><Note>This gym’s climbs still come from Plastic. An admin can move it to VEKT on the Home page.</Note></SetterShell>;
  if (!fill && w.pending) return <SetterShell gym={shell} title={title} back={back}><Note>{wallLabel(slug, w.name)} already has a planned set ({w.pending.name}). Publish or fill in that one first.</Note></SetterShell>;
  if (fill && !target) return <SetterShell gym={shell} title={title} back={back}><Note>{wallLabel(slug, w.name)} has no set to fill in. Plan a reset instead.</Note></SetterShell>;

  const grand = totalOf(counts);
  const distribution = toDistribution(counts);
  const kind = kindOf(ropes.data, wallId);
  const old = fill ? target : w.current;
  const p = projectReset({ mode: fill ? 'fill' : 'full', kind, counts, wallId, wallClimbs: old?.climbs ?? [], floor: floor.data, kindOf: (id) => kindOf(ropes.data, id), colors: g.colors });
  const wallTargets = targetsView ? targetsFor(targetsView.walls.find((t) => t.id === wallId)?.targets ?? null, targetsView.gym) : null;
  const pour = pickedPour ?? pourColour(g.colors);
  const oldLabel = fill ? (target === w.pending ? 'Show the planned set' : 'Show the set that’s up') : 'Show previous set';

  const submit = async (setNow: boolean) => {
    if (setNow && w.current && !window.confirm(`Set ${wallLabel(slug, w.name)} now? The ${nClimbs(w.current.climbs.filter((c) => !c.stripped).length)} up now come off the climber map.`)) return;
    setBusy(true);
    setError(null);
    try {
      let shown: string | undefined;
      if (fill) await call('POST', `/sets/${target!.id}/fill`, { distribution });
      else {
        const made = await call<SetterSet>('POST', `/walls/${wallId}/sets`, {
          name: (name ?? w.name).trim() || w.name,
          setDate: Date.parse(`${date}T12:00:00Z`),
          notes: notes.trim() || null,
          distribution,
          setNow,
        });
        if (made.status === 'pending') shown = made.id;
      }
      await refresh();
      void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wallId }, search: shown ? { set: shown } : {} });
    } catch (e) {
      setError(e instanceof SetterError && e.code === 'pending_exists' ? 'Someone already planned a set on this wall.' : 'That didn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SetterShell gym={shell} title={`${title}: ${wallLabel(slug, w.name)}`} back={back}>
      <div className="flex flex-col gap-5 px-4 py-5 lg:max-w-[980px] lg:px-8">
        {fill ? (
          <p className="text-[15px]">
            Adds climbs to {target === w.pending ? 'the planned set' : 'the set that’s up now'}: <span className="font-semibold">{target!.name}</span>, {day(target!.setDate)}.
            {target === w.current && ' They go on the climber map straight away.'}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <label className="flex flex-col gap-1 text-[15px] font-semibold">
              Set name
              <input className={input} maxLength={60} value={name ?? wallLabel(slug, w.name)} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-[15px] font-semibold">
              Set date
              <input className={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-[15px] font-semibold sm:col-span-2">
              Notes
              <textarea className={`${input} min-h-20 py-2`} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </div>
        )}

        <div className="flex flex-col gap-4 border-t border-hair pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] font-semibold">Projected stats</p>
            {p.previous && (
              <label className="flex min-h-11 items-center gap-2 text-[15px]">
                <input type="checkbox" className="size-5 accent-fg" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} />
                {oldLabel}
              </label>
            )}
          </div>
          <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
            <Projected
              title="This wall"
              count={fill ? `+${p.added} / ${p.wallTotal}` : nClimbs(p.wallTotal)}
              stats={p.wall}
              ghost={showOld ? p.previous : null}
              stackGhost={fill}
              kind={kind}
              targets={wallTargets}
            />
            {floor.data ? (
              <Projected title={kind === 'rope' ? 'Routes in the gym' : 'Boulders in the gym'} count={nClimbs(p.gym?.total ?? 0)} stats={p.gym} kind={kind} targets={targetsView?.gym ?? null} />
            ) : (
              <p className="text-[15px] text-fg-muted">{floor.isError ? 'The gym’s numbers didn’t load.' : 'Loading the gym’s numbers…'}</p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-hair pt-5">
          <p className="text-[15px] font-semibold">Climbs by colour and grade</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={pill} disabled={grand === 0} onClick={() => setCounts({})}>
              Clear all
            </button>
            {!fill && w.current && (
              <button type="button" className={pill} onClick={() => setCounts(countsOf(w.current!.climbs))}>
                Use current set counts
              </button>
            )}
            {pour && (
              <span className="flex items-center gap-2">
                <button type="button" className={pill} disabled={grand === 0} onClick={() => setCounts(pourInto(counts, pour))}>
                  Reset colours to
                </button>
                <select aria-label="Colour to reset to" className="min-h-11 rounded-lg border border-hair-strong bg-bg px-2 text-[16px]" value={pour} onChange={(e) => setPour(e.target.value)}>
                  {g.colors.map((k) => (
                    <option key={k.id} value={k.id}>{k.name}</option>
                  ))}
                </select>
              </span>
            )}
          </div>
        </div>

        <CountGrid colors={g.colors} counts={counts} kind={kind} maxGrade={Math.max(0, ...g.colors.map((k) => k.gradeEnd ?? 0))} onChange={setCounts} />

        <div className="flex flex-wrap items-center gap-3">
          <p className="w-full text-[15px]">
            <span className="font-semibold tabular-nums">{nClimbs(grand)}</span>
            {fill && target && <span className="text-fg-muted"> · {target.climbs.filter((c) => !c.stripped).length + grand} on the set after this</span>}
          </p>
          {error && <p className="w-full text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
          {fill ? (
            <button type="button" className={primary} disabled={busy || grand === 0} onClick={() => submit(false)}>
              Add {nClimbs(grand)}
            </button>
          ) : (
            <>
              <button type="button" className={pill} disabled={busy || grand === 0} onClick={() => submit(false)}>
                Save as planned
              </button>
              <button type="button" className={primary} disabled={busy || grand === 0} onClick={() => submit(true)}>
                Set wall now
              </button>
            </>
          )}
        </div>
      </div>
    </SetterShell>
  );
}
