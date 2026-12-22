// /setter/$gym/settings (admins): the gym's name, timezone, address and default rotation; at its foot the owner picks who
// runs the gym, VEKT or Plastic.
import { useParams } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { TIMEZONES } from '@vekt/shared';
import { SetterError, useRefreshSetter, useSetterGym } from '../api';
import { adoptGym, handBackGym, saveGymSettings, useGymSettings, type GymSettings } from '../apiAdmin';
import { Btn, caption, input, sectionTitle, select } from '../fields';
import { usePlasticAccess } from '../plastic/apiPlastic';
import { BottomAction } from '../../design/foot';
import { Note, SetterShell } from '../SetterShell';

/** The zones to offer: the usual list, plus the gym's own if it isn't on it. */
export const zoneChoices = (current: string): string[] => (TIMEZONES.includes(current as (typeof TIMEZONES)[number]) ? [...TIMEZONES] : [current, ...TIMEZONES]);

/** The name and the time zone (which moves every climber's day and week) are the owner's: a head setter sees them as text. */
export function SettingsForm({ slug, start }: { slug: string; start: GymSettings }) {
  const refresh = useRefreshSetter();
  const [s, setS] = useState(start);
  const [saved, setSaved] = useState(start);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const owner = start.owner === true;
  const zoneMoved = owner && s.timezone !== saved.timezone;
  const formId = useId();
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      const next = await saveGymSettings(slug, { ...s, name: s.name.trim(), address: s.address?.trim() || null });
      setS(next);
      setSaved(next);
      await refresh();
      setNote({ ok: true, text: 'Saved.' });
    } catch (err) {
      const code = err instanceof SetterError ? err.code : '';
      setNote({ ok: false, text: code === 'invalid' ? 'Check the name and the rotation (1 to 104 weeks).' : code === 'owner_only' ? 'Only the owner can change the gym’s name or time zone. Reload to see them as saved.' : 'That didn’t save. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id={formId} onSubmit={submit} className="flex flex-col gap-4 px-4 py-4 lg:max-w-xl lg:px-8">
      {owner ? (
        <label className={`flex flex-col gap-1.5 ${caption}`}>
          Gym name
          <input className={input} required maxLength={40} value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} />
        </label>
      ) : (
        <div className={`flex flex-col gap-1.5 ${caption}`}>
          Gym name
          <span className="text-[16px] font-normal text-fg">{s.name}</span>
        </div>
      )}
      <label className={`flex flex-col gap-1.5 ${caption}`}>
        Address
        <input className={input} maxLength={200} value={s.address ?? ''} onChange={(e) => setS({ ...s, address: e.target.value })} placeholder="Street, city" />
      </label>
      {owner ? (
        <label className={`flex flex-col gap-1.5 ${caption}`}>
          Timezone
          <select className={select} value={s.timezone} onChange={(e) => setS({ ...s, timezone: e.target.value })}>
            {zoneChoices(saved.timezone).map((z) => (
              <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </label>
      ) : (
        <div className={`flex flex-col gap-1.5 ${caption}`}>
          Timezone
          <span className="text-[16px] font-normal text-fg">{s.timezone.replace(/_/g, ' ')}</span>
        </div>
      )}
      {zoneMoved && (
        <p className="rounded-[14px] bg-white/[0.06] p-4 text-[15px]" role="note">
          Changing the timezone moves which day existing sets fall on: a set made at 11 pm can land on the day before or after. Plans, the calendar and Home all follow the new zone.
        </p>
      )}
      <label className={`flex flex-col gap-1.5 ${caption}`}>
        Default rotation, in weeks
        <input className={`${input} !w-32`} type="number" inputMode="numeric" min={1} max={104} required value={s.staleWeeks} onChange={(e) => setS({ ...s, staleWeeks: Number(e.target.value) })} />
        <span className="text-[13px] font-normal text-fg-muted">How long a wall usually stays up, unless it has its own rotation in Targets. Sets turn orange at half of it and red at all of it.</span>
      </label>
      {note && <p className={`text-[15px] ${note.ok ? '' : 'text-ink-vermilion-text'}`} role={note.ok ? 'status' : 'alert'}>{note.text}</p>}
      <BottomAction>
        <Btn kind="fill" type="submit" form={formId} className="w-full" disabled={busy || !dirty || !s.name.trim()}>
          Save settings
        </Btn>
      </BottomAction>
    </form>
  );
}

/** Why a hand-back was refused: areas still being set hold climbs the sync would leave hidden. */
export const openAreasLine = (n: number) => `Put back or publish ${n} open area${n === 1 ? '' : 's'} first.`;

/**
 * Who runs the gym, VEKT or Plastic: the owner's switch, each way behind one confirm. Shown only where the owner-only
 * Plastic probe answers; anyone else gets a 404 from it and sees nothing.
 */
export function WhoRuns({ slug, name }: { slug: string; name: string }) {
  const access = usePlasticAccess(slug);
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!access.data) return null;
  const vekt = access.data.runByVekt;
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await (vekt ? handBackGym(slug) : adoptGym(slug));
      setConfirm(false);
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      if (code === 'adopted') setConfirm(false); // run in VEKT already: a second press
      else if (code === 'open_jobs') setError(openAreasLine(e instanceof SetterError ? (e.count ?? 0) : 0));
      else if (code === 'owner_only') setError('Only the owner can change who runs the gym.');
      else setError('That didn’t go through. Reload and try again.');
    } finally {
      await Promise.all([qc.invalidateQueries({ queryKey: ['setter'] }), qc.invalidateQueries({ queryKey: ['gym', slug] })]);
      setBusy(false);
    }
  };
  return (
    <section className="flex flex-col gap-3 px-4 pb-6 lg:max-w-xl lg:px-8" aria-label="Who runs this gym">
      <h2 className={sectionTitle}>Who runs this gym</h2>
      <p className="text-[15px] text-fg-muted">{vekt ? `${name}’s climbs are set in VEKT. The Plastic sync is off for this gym.` : `${name}’s climbs come from Plastic.`}</p>
      {confirm ? (
        <div className="flex flex-wrap items-center gap-2" role="alert">
          <p className="w-full text-[15px]">
            {vekt ? 'Climbs set in VEKT that aren’t in Plastic come off the climber map at the next read.' : 'Running the gym in VEKT copies today’s climbs over and stops the Plastic sync for this gym.'}
          </p>
          <Btn kind={vekt ? 'danger' : 'fill'} disabled={busy} onClick={() => void go()}>
            {vekt ? 'Yes, hand back' : 'Yes, run it in VEKT'}
          </Btn>
          <Btn onClick={() => setConfirm(false)}>Keep</Btn>
        </div>
      ) : (
        <Btn kind={vekt ? 'danger' : 'glass'} className="self-start" onClick={() => setConfirm(true)}>
          {vekt ? 'Hand back to Plastic' : 'Run this gym in VEKT'}
        </Btn>
      )}
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </section>
  );
}

export function GymSettingsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const isAdmin = gym.data?.role === 'admin';
  const settings = useGymSettings(slug, isAdmin);
  if (gym.isPending) return <SetterShell column="lg:max-w-xl" title="Gym settings"><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell column="lg:max-w-xl" title="Gym settings"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!isAdmin) return <SetterShell column="lg:max-w-xl" gym={shell} title="Gym settings"><Note>Only admins can change the gym’s settings.</Note></SetterShell>;
  if (!settings.data) return <SetterShell column="lg:max-w-xl" gym={shell} title="Gym settings"><Note>{settings.isError ? 'The settings didn’t load. Try again.' : 'Loading…'}</Note></SetterShell>;
  return (
    <SetterShell column="lg:max-w-xl" gym={shell} title="Gym settings">
      <SettingsForm slug={slug} start={settings.data} />
      <WhoRuns slug={slug} name={g.name} />
    </SetterShell>
  );
}
