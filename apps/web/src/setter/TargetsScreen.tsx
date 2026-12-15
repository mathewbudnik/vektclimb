// /setter/$gym/targets (a head setter edits; any setter reads): the gym's target grade spread, and each wall's rotation, stretch size and optional own spread.
// A spread is a weight per grade; the plan and the board scale it to the day's size and say where the plan misses it.
import { useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { expected, MAX_BOULDER_GRADE, ROPE_GRADES, type GradeTargets, type WallKind } from '@vekt/shared';
import { RemixIcon } from '../design/remixIcons';
import { call, useRefreshSetter, useSetterDay, useSetterDue, useSetterGym, useTargets, wallLabel, type TargetsView } from './api';
import { kindOf, useSetterRopes } from './apiRopes';
import { gradeLabel as gradeLabelBy } from './grades';
import { Btn, Field, caption, input, rowLight, rows, sectionTitle, StepButton, switchInput } from './fields';
import { Note, SetterShell } from './SetterShell';
import { Sheet } from './Sheet';
import { GymCurve } from './GymCurve';
import { SpreadChart } from './SpreadChart';
import { defaultWeeks, spreadOf, standingNow, targetsOf, type Standing } from './targets';

const field = `${input} tabular-nums`;
/** A pretend gym of this many climbs, for the preview. */
const PREVIEW = 40;

type Weights = Record<string, number>;
const weightsOf = (t: GradeTargets | null): Weights => ({ ...(t ?? {}) });
const same = (a: GradeTargets | null, b: GradeTargets | null) => JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());

/** V0 to V10 or the gym's top grade if higher, then any higher grade that already has a weight. A rope wall: every route grade. */
function Steppers({ weights, onChange, label, maxGrade, kind = 'boulder' }: { weights: Weights; onChange: (next: Weights) => void; label: string; maxGrade: number; kind?: WallKind }) {
  const top = Math.max(10, maxGrade);
  const high = Object.keys(weights).filter((g) => Number(g) > top && weights[g]).sort((a, b) => Number(a) - Number(b));
  // A target spread's keys stop at "17" (GradeTargetsSchema, round 2), so a rope wall's spread runs 5.Intro to 5.12c for now.
  const grades = kind === 'rope' ? ROPE_GRADES.slice(0, MAX_BOULDER_GRADE + 1).map((_, g) => String(g)) : [...Array.from({ length: top + 1 }, (_, g) => String(g)), ...high];
  const gradeLabel = (g: number) => gradeLabelBy(g, kind);
  const set = (g: string, n: number) => onChange({ ...weights, [g]: Math.max(0, Math.min(99, n)) });
  return (
    <ul className={`max-w-md ${rows}`} aria-label={label}>
      {grades.map((g) => (
        <li key={g} className="flex min-h-[56px] items-center gap-2 px-4 py-1.5">
          <span className="min-w-0 flex-1 text-[16px] font-semibold">{gradeLabel(Number(g))}</span>
          <StepButton dir="less" label={`Less ${gradeLabel(Number(g))}`} disabled={!weights[g]} onClick={() => set(g, (weights[g] ?? 0) - 1)} />
          <input
            aria-label={`${gradeLabel(Number(g))} weight`}
            className={`${input} !w-14 px-0 text-center tabular-nums`}
            inputMode="numeric"
            value={weights[g] || ''}
            placeholder="0"
            onChange={(e) => set(g, Number(e.target.value.replace(/\D/g, '')) || 0)}
          />
          <StepButton dir="more" label={`More ${gradeLabel(Number(g))}`} onClick={() => set(g, (weights[g] ?? 0) + 1)} />
        </li>
      ))}
    </ul>
  );
}

/** The rotation a wall without its own uses. Saves on its own: a wall's form or the spread is never sent with it. */
function DefaultRotation({ slug, saved }: { slug: string; saved: number }) {
  const refresh = useRefreshSetter();
  const [text, setText] = useState(String(saved));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const weeks = defaultWeeks(text);
  const save = async () => {
    if (weeks == null) return;
    setBusy(true);
    setFailed(false);
    try {
      await call('PUT', `/gyms/${slug}/settings`, { staleWeeks: weeks });
      await refresh();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  return (
    <section aria-label="Default rotation" className="flex flex-col gap-3">
      <div>
        <h2 className={sectionTitle}>Default rotation</h2>
        <p className="mt-1 text-[13px] text-fg-muted">How many weeks a wall usually stays up, when it has no rotation of its own. Sets turn orange at half of it and red at all of it.</p>
      </div>
      <div className="flex items-end gap-3">
        <label className={`flex flex-col gap-1.5 ${caption}`}>
          Weeks
          <input aria-label="Default rotation in weeks" className={`${field} !w-28`} inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <Btn disabled={busy || weeks == null || weeks === saved} onClick={() => void save()}>
          Save default
        </Btn>
      </div>
      {text.trim() !== '' && weeks == null && <p className="text-[13px] text-fg-muted">Whole weeks, 1 to 520.</p>}
      {failed && <p className="text-[15px] text-ink-vermilion-text" role="alert">That didn’t save. Try again.</p>}
    </section>
  );
}

function GymTargets({ slug, saved, maxGrade, standing }: { slug: string; saved: GradeTargets | null; maxGrade: number; standing: Standing }) {
  const refresh = useRefreshSetter();
  const [weights, setWeights] = useState(() => weightsOf(saved));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const next = targetsOf(weights);
  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await call('PUT', `/gyms/${slug}/targets`, { targets: next });
      await refresh();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  return (
    <section aria-label="Gym curve" className="flex flex-col gap-4">
      <div>
        <h2 className={sectionTitle}>Gym curve</h2>
        <p className="mt-1 text-[13px] text-fg-muted">How many climbs each grade should get, relative to the others. 2 at V3 and 1 at V4 means twice as many V3s. Leave everything at 0 for no target.</p>
      </div>
      <CurveNow standing={standing} targets={next} />
      {!targetsOf(weightsOf(saved)) && typeof standing === 'object' && standing !== null && Object.keys(standing).length > 0 && (
        <div>
          <Btn onClick={() => setWeights(spreadOf(standing))}>Use today’s spread</Btn>
          <p className="mt-1.5 text-[13px] text-fg-muted">Fills the weights below from the boulders up now. Nothing changes until you save.</p>
        </div>
      )}
      <Steppers weights={weights} onChange={setWeights} label="Gym spread" maxGrade={maxGrade} />
      <div>
        <p className="mb-1 text-[13px] text-fg-muted">A {PREVIEW}-climb gym would have</p>
        <SpreadChart planned={expected(next, PREVIEW) ?? {}} />
      </div>
      {failed && <p className="text-[15px] text-ink-vermilion-text" role="alert">That didn’t save. Try again.</p>}
      <div>
        <Btn kind="fill" disabled={busy || same(next, saved)} onClick={save}>
          Save gym spread
        </Btn>
      </div>
    </section>
  );
}

/** A wall's line on the Targets page: its rotation, stretch and spread in a few words. */
function wallSummary(w: TargetsView['walls'][number], gymDefault: number, kind: WallKind): string {
  const weeks = w.rotationWeeks == null ? `${gymDefault} weeks (the gym’s)` : w.rotationWeeks === 0 ? 'Not rotated' : `${w.rotationWeeks} ${w.rotationWeeks === 1 ? 'week' : 'weeks'}`;
  return [weeks, kind === 'rope' ? 'two routes per setter' : `stretch ${w.stretchSize}`, w.targets ? 'own spread' : null].filter(Boolean).join(' · ');
}

function WallRow({ slug, wall, gymDefault, onOpen }: { slug: string; wall: TargetsView['walls'][number]; gymDefault: number; onOpen: () => void }) {
  const kind = kindOf(useSetterRopes(slug).data, wall.id);
  const name = wallLabel(slug, wall.name);
  return (
    <li>
      <button type="button" aria-label={`Edit ${name}`} onClick={onOpen} {...rowLight} className="vekt-glass-row flex min-h-[60px] w-full cursor-pointer items-center gap-3 px-4 py-2 text-left">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px]">{name}</span>
          <span className="block truncate text-[13px] text-fg-muted">{wallSummary(wall, gymDefault, kind)}</span>
        </span>
        <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-[#6F6E76]" />
      </button>
    </li>
  );
}

function WallTargets({ slug, wall, gymDefault, gym, maxGrade, onSaved }: { slug: string; wall: TargetsView['walls'][number]; gymDefault: number; gym: GradeTargets | null; maxGrade: number; onSaved: () => void }) {
  const refresh = useRefreshSetter();
  // A rope wall's hand is always two routes (set with its anchors on the wall screen), so its stretch size isn't edited here.
  const kind = kindOf(useSetterRopes(slug).data, wall.id);
  const [rotation, setRotation] = useState(wall.rotationWeeks == null ? '' : String(wall.rotationWeeks));
  const [stretch, setStretch] = useState(String(wall.stretchSize));
  const [own, setOwn] = useState(!!wall.targets);
  const [weights, setWeights] = useState(() => weightsOf(wall.targets));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const rotationWeeks = rotation.trim() === '' ? null : Number(rotation);
  const stretchSize = Number(stretch);
  const valid =
    (rotationWeeks == null || (Number.isInteger(rotationWeeks) && rotationWeeks >= 0 && rotationWeeks <= 520)) &&
    Number.isInteger(stretchSize) &&
    stretchSize >= 1 &&
    stretchSize <= 12;
  const gradeTargets = own ? targetsOf(weights) : null;
  const dirty = rotationWeeks !== wall.rotationWeeks || stretchSize !== wall.stretchSize || !same(gradeTargets, wall.targets);
  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await call('PUT', `/walls/${wall.id}/settings`, { rotationWeeks, stretchSize, gradeTargets });
      await refresh();
      onSaved();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  const name = wallLabel(slug, wall.name);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Rotation in weeks">
          <input className={field} inputMode="numeric" value={rotation} placeholder={String(gymDefault)} onChange={(e) => setRotation(e.target.value)} />
        </Field>
        {kind === 'rope' ? (
          <p className={`flex flex-col gap-1.5 ${caption}`}>
            Routes per setter
            <span className="flex min-h-11 items-center text-[15px] font-normal text-fg">2, on one anchor or two</span>
          </p>
        ) : (
          <Field label="Stretch size">
            <input className={field} inputMode="numeric" value={stretch} onChange={(e) => setStretch(e.target.value)} />
          </Field>
        )}
      </div>
      <p className="text-[13px] text-fg-muted">Rotation: empty uses the gym’s {gymDefault} weeks, 0 means not rotated.{kind === 'rope' ? '' : ' Stretch: climbs reset in one go, 1 to 12.'}</p>
      <label className="flex min-h-[50px] cursor-pointer items-center gap-3 rounded-[14px] bg-white/[0.06] px-4 text-[16px]">
        <span className="min-w-0 flex-1">
          Own spread
          {!own && <span className="block text-[13px] text-fg-muted">{gym ? 'Follows the gym’s' : 'No target set'}</span>}
        </span>
        <input type="checkbox" className={switchInput} checked={own} onChange={(e) => setOwn(e.target.checked)} />
      </label>
      {own && <Steppers weights={weights} onChange={setWeights} label={`${name} spread`} maxGrade={maxGrade} kind={kind} />}
      {failed && <p className="text-[15px] text-ink-vermilion-text" role="alert">That didn’t save. Try again.</p>}
      <Btn kind="fill" className="w-full" disabled={busy || !valid || !dirty} onClick={save}>
        Save {name}
      </Btn>
    </div>
  );
}

/** What a setter who isn't a head setter sees: the same numbers, nothing to change. */
function ReadOnlyTargets({ slug, t, standing }: { slug: string; t: TargetsView; standing: Standing }) {
  const ropes = useSetterRopes(slug).data;
  const rotation = (weeks: number | null) => (weeks == null ? `the gym’s ${t.staleWeeks} weeks` : weeks === 0 ? 'not rotated' : `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`);
  return (
    <div className="flex flex-col gap-8 px-4 py-5 lg:max-w-[980px] lg:px-8">
      <p className="text-[15px] text-fg-muted">Only a head setter can change these.</p>
      <section aria-label="Default rotation">
        <h2 className={sectionTitle}>Default rotation</h2>
        <p className="mt-1 text-[15px]">{t.staleWeeks} {t.staleWeeks === 1 ? 'week' : 'weeks'}</p>
      </section>
      <section aria-label="Gym curve" className="flex flex-col gap-2">
        <h2 className={sectionTitle}>Gym curve</h2>
        <CurveNow standing={standing} targets={t.gym} />
        {t.gym ? (
          <>
            <p className="text-[13px] text-fg-muted">A {PREVIEW}-climb gym would have</p>
            <SpreadChart planned={expected(t.gym, PREVIEW) ?? {}} />
          </>
        ) : (
          <p className="text-[15px] text-fg-muted">No target set.</p>
        )}
      </section>
      <section aria-label="Walls" className="flex flex-col gap-3">
        <h2 className={sectionTitle}>Walls</h2>
        <ul className={rows}>
          {t.walls.map((w) => (
            <li key={w.id} className="flex flex-col gap-2 px-4 py-3">
              <h3 className="text-[16px] font-semibold">{wallLabel(slug, w.name)}</h3>
              <p className="text-[15px] text-fg-muted">Rotation: {rotation(w.rotationWeeks)}. {kindOf(ropes, w.id) === 'rope' ? 'Two routes per setter.' : `Stretch size ${w.stretchSize}.`}</p>
              {w.targets ? <SpreadChart planned={expected(w.targets, PREVIEW) ?? {}} kind={kindOf(ropes, w.id)} /> : <p className="text-[15px] text-fg-muted">{t.gym ? 'Follows the gym’s spread.' : 'No target set.'}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The boulders up now against the targets, under the Gym curve heading. */
function CurveNow({ standing, targets }: { standing: Standing; targets: GradeTargets | null }) {
  return (
    <div>
      <p className="mb-1 text-[13px] text-fg-muted">Up now{targets ? ', with a tick where the curve says each grade should be' : ''}</p>
      {standing === 'plastic' ? (
        <p className="text-[15px] text-fg-muted">This gym’s climbs still come from Plastic, so the climbs up now show here once it moves to VEKT.</p>
      ) : standing === 'failed' ? (
        <p className="text-[15px] text-fg-muted">Couldn’t load the climbs up now.</p>
      ) : standing ? (
        <GymCurve standing={standing} targets={targets} />
      ) : (
        <p className="text-[15px] text-fg-muted">Loading the climbs up now…</p>
      )}
    </div>
  );
}

export function TargetsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const admin = gym.data?.role === 'admin';
  const targets = useTargets(slug);
  const [editing, setEditing] = useState<string | null>(null); // the wall whose form is open in a sheet
  // Standing: the boulders up now at their VEKT grade, from today's day read in the gym's zone.
  const due = useSetterDue(slug);
  const day = useSetterDay(slug, due.data?.today ?? '', { poll: false });
  const ropes = useSetterRopes(slug);
  const standing = standingNow({ runByVekt: gym.data?.runByVekt ?? true, failed: due.isError || day.isError, day: day.data, ropes });
  const title = 'Targets';
  if (gym.isPending || targets.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!targets.data) return <SetterShell gym={shell} title={title}><Note>The targets didn’t load. Reload and try again.</Note></SetterShell>;
  const t = targets.data;
  if (!admin) return <SetterShell gym={shell} title={title}><ReadOnlyTargets slug={slug} t={t} standing={standing} /></SetterShell>;
  const maxGrade = Math.max(0, ...g.colors.map((k) => k.gradeEnd ?? 0));
  const open = editing ? t.walls.find((w) => w.id === editing) : undefined;
  // Each form is keyed on its own saved values: a save resets that form only, and unsaved edits in the others stay.
  return (
    <SetterShell gym={shell} title={title}>
      <div className="flex flex-col gap-8 px-4 py-5 lg:max-w-[980px] lg:px-8">
        <DefaultRotation key={t.staleWeeks} slug={slug} saved={t.staleWeeks} />
        <GymTargets key={JSON.stringify(t.gym)} slug={slug} saved={t.gym} maxGrade={maxGrade} standing={standing} />
        <section aria-label="Walls" className="flex flex-col gap-3">
          <h2 className={sectionTitle}>Walls</h2>
          <ul className={rows}>
            {t.walls.map((w) => (
              <WallRow key={w.id} slug={slug} wall={w} gymDefault={t.staleWeeks} onOpen={() => setEditing(w.id)} />
            ))}
          </ul>
        </section>
      </div>
      {open && (
        <Sheet label={wallLabel(slug, open.name)} onClose={() => setEditing(null)}>
          <h2 className="type-title">{wallLabel(slug, open.name)}</h2>
          <WallTargets key={JSON.stringify(open)} slug={slug} wall={open} gymDefault={t.staleWeeks} gym={t.gym} maxGrade={maxGrade} onSaved={() => setEditing(null)} />
        </Sheet>
      )}
    </SetterShell>
  );
}
