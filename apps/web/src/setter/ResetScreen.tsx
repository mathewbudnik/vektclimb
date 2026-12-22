// /setter/$gym/wall/$wall/reset: Plastic's wall reset. A full reset plans a new set from a colour × grade count grid,
// kept pending or put up straight away; a fill-in adds climbs from the same grid to the pending or current set.
// Projected stats show the wall and the gym as they will be, against the targets, as Plastic's reset page does.
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { gradeLabelOf, type GradeTargets, type SetterSet, type WallKind } from '@vekt/shared';
import { SetterError, call, day, wallLabel, useRefreshSetter, useSetterDue, useSetterFloor, useSetterGym, useSetterWall, useTargets } from './api';
import { kindOf, useSetterRopes } from './apiRopes';
import { CountGrid } from './CountGrid';
import { Btn, Field, input, sectionTitle, select, switchInput } from './fields';
import { nClimbs } from './grades';
import type { GradeBar, KindStats } from './overview/stats';
import { GradeChart } from './overview/StatsCharts';
import { countsOf, totalOf, toDistribution, type Counts } from './plan';
import { perGrade, pourColour, pourInto, projectReset, targetLines } from './resetStats';
import { BottomAction } from '../design/foot';
import { Note, SetterShell } from './SetterShell';
import { expectedOf, targetsFor } from './targets';
import { ask } from '../design/confirm';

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
  if (gym.isPending || wall.isPending) return <SetterShell column="lg:max-w-[980px]" title={title} back={back}><Note>Loading…</Note></SetterShell>;
  if (!gym.data || !wall.data) return <SetterShell column="lg:max-w-[980px]" title={title} back={back}><Note>This wall couldn’t be loaded.</Note></SetterShell>;
  const g = gym.data;
  const w = wall.data;
  const target = w.pending ?? w.current;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!g.runByVekt) return <SetterShell column="lg:max-w-[980px]" gym={shell} title={title} back={back}><Note>This gym’s climbs still come from Plastic. The owner can move it to VEKT in Gym settings.</Note></SetterShell>;
  if (!fill && w.pending) return <SetterShell column="lg:max-w-[980px]" gym={shell} title={title} back={back}><Note>{wallLabel(slug, w.name)} already has a planned set ({w.pending.name}). Publish or fill in that one first.</Note></SetterShell>;
  if (fill && !target) return <SetterShell column="lg:max-w-[980px]" gym={shell} title={title} back={back}><Note>{wallLabel(slug, w.name)} has no set to fill in. Plan a reset instead.</Note></SetterShell>;

  const grand = totalOf(counts);
  const distribution = toDistribution(counts);
  const kind = kindOf(ropes.data, wallId);
  const old = fill ? target : w.current;
  const p = projectReset({ mode: fill ? 'fill' : 'full', kind, counts, wallId, wallClimbs: old?.climbs ?? [], floor: floor.data, kindOf: (id) => kindOf(ropes.data, id), colors: g.colors });
  const wallTargets = targetsView ? targetsFor(targetsView.walls.find((t) => t.id === wallId)?.targets ?? null, targetsView.gym) : null;
  const pour = pickedPour ?? pourColour(g.colors);
  const oldLabel = fill ? (target === w.pending ? 'Show the planned set' : 'Show the set that’s up') : 'Show previous set';

  const submit = async (setNow: boolean) => {
    if (setNow && w.current && !(await ask(`Set ${wallLabel(slug, w.name)} now? The ${nClimbs(w.current.climbs.filter((c) => !c.stripped).length)} up now come off the climber map.`, { yes: 'Set it now', no: 'Cancel', destructive: true }))) return;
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
      const code = e instanceof SetterError ? e.code : '';
      setError(code === 'pending_exists' ? 'Someone already planned a set on this wall.' : code === 'not_ready' ? 'Every climb needs a grade before the set can go up.' : 'That didn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SetterShell column="lg:max-w-[980px]" gym={shell} title={`${title}: ${wallLabel(slug, w.name)}`} back={back}>
      <div className="flex flex-col gap-8 px-4 py-5 lg:max-w-[980px] lg:px-8">
        {fill ? (
          <p className="text-[15px]">
            Adds climbs to {target === w.pending ? 'the planned set' : 'the set that’s up now'}: <span className="font-semibold">{target!.name}</span>, {day(target!.setDate)}.
            {target === w.current && ' They go on the climber map straight away.'}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <Field label="Set name">
              <input className={input} maxLength={60} value={name ?? wallLabel(slug, w.name)} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Set date">
              <input className={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Notes">
                <textarea className={`${input} h-auto min-h-20 py-2`} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={sectionTitle}>Projected stats</h2>
            {p.previous && (
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
                {oldLabel}
                <input type="checkbox" role="switch" className={switchInput} checked={showOld} onChange={(e) => setShowOld(e.target.checked)} />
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

        <div className="flex flex-col gap-3">
          <h2 className={sectionTitle}>Climbs by color and grade</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Btn disabled={grand === 0} onClick={() => setCounts({})}>
              Clear all
            </Btn>
            {!fill && w.current && (
              <Btn onClick={() => setCounts(countsOf(w.current!.climbs))}>
                Use current set counts
              </Btn>
            )}
            {pour && (
              <span className="flex items-center gap-2">
                <Btn disabled={grand === 0} onClick={() => setCounts(pourInto(counts, pour))}>
                  Reset colors to
                </Btn>
                <select aria-label="Color to reset to" className={`${select} !w-auto`} value={pour} onChange={(e) => setPour(e.target.value)}>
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
          <BottomAction>
            <div className="flex gap-2">
              {!fill && (
                <Btn className="flex-1" disabled={busy || grand === 0} onClick={() => submit(false)}>
                  Save as planned
                </Btn>
              )}
              <Btn kind="fill" className="flex-1" disabled={busy || grand === 0} onClick={() => submit(!fill)}>
                {fill ? `Add ${nClimbs(grand)}` : 'Set wall now'}
              </Btn>
            </div>
          </BottomAction>
        </div>
      </div>
    </SetterShell>
  );
}
