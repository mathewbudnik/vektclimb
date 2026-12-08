// /setter/$gym/climb/$climb: every field of one climb, like Plastic's climb editor. The spot is set by tapping the
// wall in 3D, as the climber map draws it. A save carries the version it started from; if someone else saved first, nothing is overwritten.
import { useNavigate, useParams } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { DNA_SKILLS, STATUS_NAMES, type ClimbEdit } from '@vekt/shared';
import { pill } from '../design/pill';
import { SetterError, editOf, saveClimb, useRefreshSetter, useSetterClimb, useSetterGym, useSetterWall } from './api';
import { GRADES, gradeLabel } from './grades';
import { Note, SetterShell, primary } from './SetterShell';
import { openingAngle } from '../map/camera';
import { WallView3D } from './WallView3D';

const select = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-2 text-[16px]';
const input = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-3 text-[16px] outline-none focus:border-fg';
const chip = 'min-h-9 rounded-full border border-hair-strong px-3 text-[14px] font-semibold aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg';

const tagLabel = (t: string) => t.split('-').slice(1).join(' ');
const toDay = (ms: number | null) => (ms == null ? '' : new Date(ms).toISOString().slice(0, 10));
const fromDay = (s: string) => (s ? Date.parse(`${s}T12:00:00Z`) : null);

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-[15px] font-semibold">
      {label}
      {children}
    </label>
  );
}

function Scale({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="pb-1 text-[15px] font-semibold">{label}</legend>
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((n) => (
          <button key={n} type="button" className={`${chip} min-w-11`} aria-pressed={value === n} onClick={() => onChange(n)}>
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function ClimbScreen() {
  const { gym: slug, climb: climbId } = useParams({ strict: false }) as { gym: string; climb: string };
  const navigate = useNavigate();
  const refresh = useRefreshSetter();
  const gym = useSetterGym(slug);
  const climb = useSetterClimb(climbId);
  const wall = useSetterWall(climb.data?.wallId ?? '', undefined);
  const [edit, setEdit] = useState<ClimbEdit | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'stale' | 'failed' | null>(null);

  // The form fills once, from a copy fetched when the screen opened (never an older cached one). A background
  // refetch never replaces what the setter is typing; a newer save by someone else shows up as the conflict
  // message, and "Load their version" refills the form.
  const fresh = climb.isFetchedAfterMount && !climb.isFetching;
  useEffect(() => {
    if (climb.data && !edit && fresh) setEdit(editOf(climb.data));
  }, [climb.data, edit, fresh]);

  const wallTo = climb.data ? `/setter/${slug}/wall/${climb.data.wallId}` : `/setter/${slug}`;
  const back = { to: wallTo, label: 'Back to the wall' };
  if (gym.isPending || climb.isPending || !edit) {
    return <SetterShell title="Climb" back={back}>{climb.isError || gym.isError ? <Note>This climb couldn’t be loaded.</Note> : <Note>Loading…</Note>}</SetterShell>;
  }
  const g = gym.data!;
  const c = climb.data!;
  const colors = g.colors;
  const color = colors.find((x) => x.id === edit.colorId);
  const set = <K extends keyof ClimbEdit>(k: K, v: ClimbEdit[K]) => setEdit({ ...edit, [k]: v });
  const toggle = (k: 'setterIds' | 'tags', v: string) => set(k, edit[k].includes(v) ? edit[k].filter((x) => x !== v) : [...edit[k], v]);
  const sameSet = [wall.data?.current, wall.data?.pending].find((s) => s?.id === c.setId);
  const others = (sameSet?.climbs ?? []).filter((x) => x.id !== c.id && !x.stripped);

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await saveClimb(c.id, edit);
      await refresh();
      void navigate({ to: wallTo });
    } catch (e) {
      setProblem(e instanceof SetterError && e.status === 409 ? 'stale' : 'failed');
    } finally {
      setBusy(false);
    }
  };
  const reload = async () => {
    setProblem(null);
    await refresh();
    const fresh = await climb.refetch();
    if (fresh.data) setEdit(editOf(fresh.data));
  };

  return (
    <SetterShell
      gym={{ slug: g.slug, name: g.name, role: g.role }}
      title={`${color?.name ?? 'Climb'} ${gradeLabel(edit.grade)}`}
      back={back}
      action={
        <button type="button" className={`${primary} min-h-9 px-4`} disabled={busy || c.stripped} onClick={save}>
          Save
        </button>
      }
    >
      {problem === 'stale' && (
        <div className="flex flex-col gap-2 border-b border-hair bg-tile px-4 py-3 lg:px-8" role="alert">
          <p className="text-[15px]">Someone else saved this climb after you opened it. Your changes weren’t saved, so nothing of theirs was lost.</p>
          <button type="button" className={`${pill} self-start`} onClick={reload}>
            Load their version
          </button>
        </div>
      )}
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
                  return { id: x.id, pin: x.pin, hex: xc?.hex ?? '#888888', hex2: xc?.hex2 ?? null, label: gradeLabel(x.grade) };
                }),
                { id: c.id, pin: edit.pin, hex: color?.hex ?? '#888888', hex2: color?.hex2 ?? null, label: gradeLabel(edit.grade) },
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
              <select className={select} value={edit.colorId ?? ''} onChange={(e) => set('colorId', e.target.value || null)}>
                <option value="">None</option>
                {colors.map((k) => (
                  <option key={k.id} value={k.id}>{k.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Grade">
              <select className={select} value={edit.grade ?? ''} onChange={(e) => set('grade', e.target.value === '' ? null : Number(e.target.value))}>
                <option value="">V?</option>
                {GRADES.map((n) => (
                  <option key={n} value={n}>{gradeLabel(n)}</option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <select className={select} value={edit.status} onChange={(e) => set('status', Number(e.target.value))}>
                {Object.entries(STATUS_NAMES).map(([n, name]) => (
                  <option key={n} value={n}>{name}</option>
                ))}
              </select>
            </Field>
            <Field label="Date set">
              <input className={input} type="date" value={toDay(edit.dateSet)} onChange={(e) => set('dateSet', fromDay(e.target.value))} />
            </Field>
          </div>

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

          {(['terrain', 'holds', 'movement'] as const).map((strand) => (
            <fieldset key={strand} className="flex flex-col gap-2">
              <legend className="pb-1 text-[15px] font-semibold capitalize">{strand}</legend>
              <div className="flex flex-wrap gap-2">
                {DNA_SKILLS[strand].map((t) => (
                  <button key={t} type="button" className={`${chip} capitalize`} aria-pressed={edit.tags.includes(t)} onClick={() => toggle('tags', t)}>
                    {tagLabel(t)}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}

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
        </div>
      </div>
    </SetterShell>
  );
}
