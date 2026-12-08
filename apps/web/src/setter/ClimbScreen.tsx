// /setter/$gym/climb/$climb: every field of one climb, like Plastic's climb editor. The spot is set by tapping the
// wall in 3D, as the climber map draws it. A save carries the version it started from; if someone else saved first, nothing is overwritten.
import { useNavigate, useParams } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { ROPE_GRADES, type ClimbEdit, type SetterClimb } from '@vekt/shared';
import { pill } from '../design/pill';
import { notYoursLine, statusChoices } from './wallList';
import { kindOf, useSetterRopes } from './apiRopes';
import { SetterError, editOf, saveClimb, useRefreshSetter, useSetterClimb, useSetterGym, useSetterWall } from './api';
import { Field, Scale, chip, fromDay, input, select, toDay } from './fields';
import { GRADES, gradeLabel } from './grades';
import { Note, SetterShell, primary } from './SetterShell';
import { StyleChips } from './StyleChips';
import { openingAngle } from '../map/camera';
import { WallView3D } from './WallView3D';
import { RouteFields } from './ropes/RouteFields';
import { ClimbMedia } from './media/ClimbMedia';

export function ClimbScreen() {
  const { gym: slug, climb: climbId } = useParams({ strict: false }) as { gym: string; climb: string };
  const navigate = useNavigate();
  const refresh = useRefreshSetter();
  const gym = useSetterGym(slug);
  const climb = useSetterClimb(climbId);
  const wall = useSetterWall(climb.data?.wallId ?? '', undefined);
  const ropes = useSetterRopes(slug);
  const [edit, setEdit] = useState<ClimbEdit | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'stale' | 'planned_in_day' | 'not_yours' | 'failed' | null>(null);
  const [refusal, setRefusal] = useState<string | undefined>();

  // The form fills once, from a copy fetched when the screen opened (never an older cached one). A background
  // refetch never replaces what the setter is typing; a newer save by someone else shows up as the conflict
  // message, and "Load their version" refills the form.
  const fresh = climb.isFetchedAfterMount && !climb.isFetching;
  const [base, setBase] = useState<SetterClimb | null>(null); // the copy the form was filled from
  const [kept, setKept] = useState<number | null>(null); // a newer version the setter chose to edit over
  useEffect(() => {
    if (climb.data && !edit && fresh) {
      setEdit(editOf(climb.data));
      setBase(climb.data);
    }
  }, [climb.data, edit, fresh]);

  // Track B: the climb is re-read every 10 s while the screen is visible. A newer version replaces an untouched form;
  // over a form with changes it asks first, so nothing anyone typed is overwritten without them choosing it.
  const refetch = climb.refetch;
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && void refetch(), 10_000);
    return () => clearInterval(t);
  }, [refetch]);
  const dirty = edit !== null && base !== null && JSON.stringify(edit) !== JSON.stringify(editOf(base));
  const theirs = climb.data && base && climb.data.version !== base.version ? climb.data : null;
  useEffect(() => {
    if (theirs && !dirty) {
      setEdit(editOf(theirs));
      setBase(theirs);
    }
  }, [theirs, dirty]);
  const loadTheirs = () => {
    if (!theirs) return;
    setEdit(editOf(theirs));
    setBase(theirs);
    setProblem(null);
  };

  const wallTo = climb.data ? `/setter/${slug}/wall/${climb.data.wallId}` : `/setter/${slug}`;
  const back = { to: wallTo, label: 'Back to the wall' };
  if (gym.isPending || climb.isPending || !edit) {
    return <SetterShell title="Climb" back={back}>{climb.isError || gym.isError ? <Note>This climb couldn’t be loaded.</Note> : <Note>Loading…</Note>}</SetterShell>;
  }
  const g = gym.data!;
  const c = climb.data!;
  const colors = g.colors;
  // A rope wall's routes read 5.x and pick from the route scale.
  const kind = kindOf(ropes.data, c.wallId);
  const grades = kind === 'rope' ? ROPE_GRADES.map((_, n) => n) : GRADES;
  const color = colors.find((x) => x.id === edit.colorId);
  const set = <K extends keyof ClimbEdit>(k: K, v: ClimbEdit[K]) => setEdit({ ...edit, [k]: v });
  const toggle = (k: 'setterIds', v: string) => set(k, edit[k].includes(v) ? edit[k].filter((x) => x !== v) : [...edit[k], v]);
  const sameSet = [wall.data?.current, wall.data?.pending].find((s) => s?.id === c.setId);
  const others = (sameSet?.climbs ?? []).filter((x) => x.id !== c.id && !x.stripped);
  // A climb in a planned set takes its colour and grade from the day's plan; while the wall loads that isn't known, so they wait.
  const planned = wall.isPending || wall.data?.pending?.id === c.setId; // if the wall can't be read the selects stay usable (the worker still refuses a planned slot)
  const holder = c.claimedBy ? g.staff.find((s) => s.id === c.claimedBy)?.name : undefined;

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await saveClimb(c.id, edit);
      await refresh();
      void navigate({ to: wallTo });
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      setRefusal(notYoursLine(e) ?? undefined);
      setProblem(code === 'stale' || code === 'planned_in_day' || code === 'not_yours' ? code : 'failed');
    } finally {
      setBusy(false);
    }
  };
  const reload = async () => {
    setProblem(null);
    await refresh();
    const fresh = await climb.refetch();
    if (fresh.data) {
      setEdit(editOf(fresh.data));
      setBase(fresh.data);
    }
  };

  return (
    <SetterShell
      gym={{ slug: g.slug, name: g.name, role: g.role }}
      title={`${color?.name ?? 'Climb'} ${gradeLabel(edit.grade, kind)}`}
      back={back}
      action={
        <button type="button" className={`${primary} min-h-9 px-4`} disabled={busy || c.stripped} onClick={save}>
          Save
        </button>
      }
    >
      {theirs && dirty && kept !== theirs.version && problem !== 'stale' && (
        <div className="flex flex-col gap-2 border-b border-hair bg-tile px-4 py-3 lg:px-8" role="alert">
          <p className="text-[15px] font-semibold">Someone else changed this climb.</p>
          <p className="text-[15px]">Load theirs to see it (your changes here are dropped), or keep editing. Saving over theirs will be refused, so nothing of theirs is lost.</p>
          <div className="flex gap-2">
            <button type="button" className={pill} onClick={loadTheirs}>
              Load theirs
            </button>
            <button type="button" className={pill} onClick={() => setKept(theirs.version)}>
              Keep editing
            </button>
          </div>
        </div>
      )}
      {problem === 'stale' && (
        <div className="flex flex-col gap-2 border-b border-hair bg-tile px-4 py-3 lg:px-8" role="alert">
          <p className="text-[15px]">Someone else saved this climb after you opened it. Your changes weren’t saved, so nothing of theirs was lost.</p>
          <button type="button" className={`${pill} self-start`} onClick={reload}>
            Load their version
          </button>
        </div>
      )}
      {problem === 'planned_in_day' && <p className="px-4 py-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">This climb’s colour and grade come from the day’s plan. Change them in Plan a day.</p>}
      {problem === 'not_yours' && <p className="px-4 py-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">{refusal ?? (holder ? `This one is ${holder}’s.` : 'This one is someone else’s.')}</p>}
      {problem === 'failed' && <p className="px-4 py-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">That didn’t save. Check your connection and try again.</p>}
      {c.stripped && <Note>This climb has been stripped. It can be read but not changed.</Note>}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8 lg:px-8 lg:py-6">
        <section aria-label="Spot on the wall">
          {wall.data ? (
            <WallView3D
              polyline={wall.data.polyline}
              zone={wall.data.zone}
              pads={wall.data.pads}
              parts={wall.data.parts}
              angle={openingAngle(slug)}
              selectedId={c.id}
              climbs={[
                ...others.map((x) => {
                  const xc = colors.find((k) => k.id === x.colorId);
                  return { id: x.id, pin: x.pin, hex: xc?.hex ?? '#888888', hex2: xc?.hex2 ?? null, label: gradeLabel(x.grade, kind) };
                }),
                { id: c.id, pin: edit.pin, hex: color?.hex ?? '#888888', hex2: color?.hex2 ?? null, label: gradeLabel(edit.grade, kind) },
              ]}
              onPick={c.stripped ? undefined : (pt) => set('pin', pt)}
            />
          ) : (
            <Note>Loading the wall…</Note>
          )}
          <p className="px-4 pt-2 text-[13px] text-fg-muted lg:px-0">
            {edit.pin ? 'Tap the wall or the floor to move this climb’s spot.' : 'Tap the wall or the floor where this climb starts.'}
          </p>
        </section>

        <div className="flex flex-col gap-5 px-4 py-5 lg:px-0 lg:py-0">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Colour">
              <select className={`${select} disabled:opacity-50`} disabled={planned} aria-describedby={planned ? 'planned-hint' : undefined} value={edit.colorId ?? ''} onChange={(e) => set('colorId', e.target.value || null)}>
                <option value="">None</option>
                {colors.map((k) => (
                  <option key={k.id} value={k.id}>{k.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Grade">
              <select className={`${select} disabled:opacity-50`} disabled={planned} aria-describedby={planned ? 'planned-hint' : undefined} value={edit.grade ?? ''} onChange={(e) => set('grade', e.target.value === '' ? null : Number(e.target.value))}>
                <option value="">{gradeLabel(null, kind)}</option>
                {grades.map((n) => (
                  <option key={n} value={n}>{gradeLabel(n, kind)}</option>
                ))}
              </select>
            </Field>
            {planned && wall.data && (
              <p id="planned-hint" className="col-span-2 -mt-1 text-[13px] text-fg-muted">
                Change it in Plan a day.
              </p>
            )}
            <Field label="Status">
              <select className={select} value={edit.status} onChange={(e) => set('status', Number(e.target.value))}>
                {statusChoices(c.status).map((o) => (
                  <option key={o.status} value={o.status}>{o.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Date set">
              <input className={input} type="date" value={toDay(edit.dateSet)} onChange={(e) => set('dateSet', fromDay(e.target.value))} />
            </Field>
          </div>
          <RouteFields slug={slug} wallId={c.wallId} climb={c} readOnly={c.stripped} onSaved={() => void refresh()} />

          <fieldset className="flex flex-col gap-2">
            <legend className="pb-1 text-[15px] font-semibold">Setters</legend>
            <div className="flex flex-wrap gap-2">
              {g.staff.map((s) => (
                <button key={s.id} type="button" className={chip} aria-pressed={edit.setterIds.includes(s.id)} onClick={() => toggle('setterIds', s.id)}>
                  {s.name}
                </button>
              ))}
              {g.staff.length === 0 && <span className="text-[15px] text-fg-muted">No setters added yet.</span>}
            </div>
          </fieldset>

          <StyleChips value={edit.tags} onChange={(tags) => set('tags', tags)} />

          <div className="flex flex-wrap gap-x-6 gap-y-4">
            <Scale label="Risk" value={edit.risk} onChange={(n) => set('risk', n)} />
            <Scale label="Intensity" value={edit.intensity} onChange={(n) => set('intensity', n)} />
            <Scale label="Complexity" value={edit.complexity} onChange={(n) => set('complexity', n)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Name">
              <input className={input} maxLength={60} value={edit.name ?? ''} onChange={(e) => set('name', e.target.value || null)} />
            </Field>
            <Field label="Points">
              <input className={input} inputMode="numeric" value={edit.points ?? ''} onChange={(e) => set('points', e.target.value === '' ? null : Math.min(10000, Number(e.target.value.replace(/\D/g, ''))))} />
            </Field>
          </div>

          <div className="flex gap-2">
            <button type="button" className={chip} aria-pressed={edit.gem} onClick={() => set('gem', !edit.gem)}>Gem</button>
            <button type="button" className={chip} aria-pressed={edit.benchmark} onClick={() => set('benchmark', !edit.benchmark)}>Benchmark</button>
          </div>

          <Field label="Notes">
            <textarea className={`${input} min-h-24 py-2`} maxLength={500} value={edit.notes ?? ''} onChange={(e) => set('notes', e.target.value || null)} />
          </Field>
          <ClimbMedia slug={slug} climb={c} readOnly={c.stripped} />
        </div>
      </div>
    </SetterShell>
  );
}
