// /setter/$gym/climber-view (admins): what climbers see. Hide grades on a new set for its first days (or always), set
// separately for boulders and for ropes as in Plastic, and hide setter names. Setter names are not shown to climbers
// anywhere yet; the switch keeps them off printed tags and any climber screen that shows them later.
import { useParams } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { HIDE_GRADES_ALWAYS, type ClimberView, type WallKind } from '@vekt/shared';
import { useSetterGym } from '../api';
import { DATA_KEYS, saveClimberView, useClimberView } from '../apiData';
import { Btn, CheckRow, Field, Rows, caption, input, sectionTitle, switchInput } from '../fields';
import { BottomAction } from '../../design/foot';
import { Note, SetterShell } from '../SetterShell';

type Mode = 'off' | 'days' | 'always';
const modeOf = (days: number): Mode => (days === HIDE_GRADES_ALWAYS ? 'always' : days > 0 ? 'days' : 'off');
const NOUN: Record<WallKind, { one: string; many: string }> = { boulder: { one: 'boulder', many: 'boulders' }, rope: { one: 'route', many: 'routes' } };

/** The sentence under a setting, saying what climbers will see for that kind of climb. */
export function hideGradesLine(days: number, kind: WallKind): string {
  const { one, many } = NOUN[kind];
  if (days === HIDE_GRADES_ALWAYS) return `Climbers never see ${one} grades on the map. Every ${one} is listed as ungraded.`;
  if (days <= 0) return `Climbers see every ${one} grade as soon as a set is up.`;
  return `On the climber map, a new set's ${many} are listed as ungraded for its first ${days === 1 ? 'day' : `${days} days`}, then their grades from day ${days + 1}.`;
}

/** One kind's choice: show, hide for some days, or always hide. */
function useHide(start: number) {
  const [mode, setMode] = useState<Mode>(modeOf(start));
  const [days, setDays] = useState(start > 0 ? start : 7);
  const value = mode === 'always' ? HIDE_GRADES_ALWAYS : mode === 'days' ? days : 0;
  const valid = mode !== 'days' || (Number.isInteger(days) && days >= 1 && days <= 60);
  return { mode, setMode, days, setDays, value, valid };
}

function HideGrades({ kind, label, hide }: { kind: WallKind; label: string; hide: ReturnType<typeof useHide> }) {
  const { mode, setMode, days, setDays, value, valid } = hide;
  return (
    <div className="flex flex-col gap-3">
      <h3 className={`px-1 ${caption}`}>{label}</h3>
      <Rows name={`Hide ${NOUN[kind].one} grades`}>
        <CheckRow title="Show" checked={mode === 'off'} onTap={() => setMode('off')} />
        <CheckRow title="Hide for a few days" checked={mode === 'days'} onTap={() => setMode('days')} />
        <CheckRow title="Always hide" checked={mode === 'always'} onTap={() => setMode('always')} />
      </Rows>
      {mode === 'days' && (
        <div className="sm:max-w-[12rem]">
          <Field label="Days">
            <input type="number" inputMode="numeric" min={1} max={60} className={input} value={Number.isNaN(days) ? '' : days} onChange={(e) => setDays(e.target.valueAsNumber)} />
          </Field>
        </div>
      )}
      <p className="text-[15px] text-fg-muted">{valid ? hideGradesLine(value, kind) : 'Pick 1 to 60 days.'}</p>
    </div>
  );
}

function Form({ slug, start }: { slug: string; start: ClimberView }) {
  const qc = useQueryClient();
  const boulders = useHide(start.hideGradesDays);
  const ropes = useHide(start.hideGradesDaysRope);
  const [hideSetters, setHideSetters] = useState(start.hideSetters);
  const [saved, setSaved] = useState(start);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const next: ClimberView = { hideGradesDays: boulders.value, hideGradesDaysRope: ropes.value, hideSetters };
  const formId = useId();
  const valid = boulders.valid && ropes.valid;
  const dirty = JSON.stringify(next) !== JSON.stringify(saved);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      const r = await saveClimberView(slug, next);
      qc.setQueryData(DATA_KEYS.view(slug), r);
      setSaved(r.view);
      setNote({ ok: true, text: 'Saved. The climber map follows within a minute.' });
    } catch {
      setNote({ ok: false, text: 'That didn’t save. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id={formId} onSubmit={submit} className="flex flex-col gap-6 px-4 py-5 lg:max-w-xl lg:px-8">
      <fieldset className="flex flex-col gap-5">
        <legend className={`mb-1 ${sectionTitle}`}>Grades on new sets</legend>
        <HideGrades kind="boulder" label="Boulders" hide={boulders} />
        <HideGrades kind="rope" label="Ropes" hide={ropes} />
        <p className="text-[14px] text-fg-muted">Setters still see every grade. Points for a send still follow the set grade.</p>
      </fieldset>
      <fieldset className="flex flex-col gap-3">
        <legend className={`mb-1 ${sectionTitle}`}>Setter names</legend>
        <label className="flex min-h-[50px] cursor-pointer items-center justify-between gap-3 rounded-[14px] bg-white/[0.06] px-4 text-[16px]">
          Hide setter names from climbers
          <input type="checkbox" role="switch" className={switchInput} checked={hideSetters} onChange={(e) => setHideSetters(e.target.checked)} />
        </label>
        <p className="text-[14px] text-fg-muted">Climbers don’t see setter names anywhere today. With this on, printed tags leave them off too, whatever the Cards screen is set to.</p>
      </fieldset>
      <BottomAction>
        <Btn kind="fill" type="submit" form={formId} className="w-full" disabled={busy || !dirty || !valid}>
          Save
        </Btn>
      </BottomAction>
      {note && (
        <p className={`text-[15px] ${note.ok ? 'text-fg-muted' : 'text-ink-vermilion-text'}`} role={note.ok ? 'status' : 'alert'}>
          {note.text}
        </p>
      )}
    </form>
  );
}

export function ClimberViewSettings() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const view = useClimberView(slug);
  const title = 'What climbers see';
  if (gym.isPending || view.isPending) return <SetterShell column="lg:max-w-xl" title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell column="lg:max-w-xl" title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = { slug: gym.data.slug, name: gym.data.name, role: gym.data.role };
  if (gym.data.role !== 'admin') return <SetterShell column="lg:max-w-xl" gym={shell} title={title}><Note>Only admins can change what climbers see.</Note></SetterShell>;
  if (!view.data) return <SetterShell column="lg:max-w-xl" gym={shell} title={title}><Note>The settings didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell column="lg:max-w-xl" gym={shell} title={title}>
      <Form slug={slug} start={view.data.view} />
    </SetterShell>
  );
}
