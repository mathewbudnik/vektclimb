// /setter/$gym/settings (admins): the gym's name, timezone, address and default rotation.
import { useParams } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { TIMEZONES, type AdminGymSettings } from '@vekt/shared';
import { SetterError, useRefreshSetter, useSetterGym } from '../api';
import { saveGymSettings, useGymSettings } from '../apiAdmin';
import { Btn, caption, input, select } from '../fields';
import { BottomAction } from '../../design/foot';
import { Note, SetterShell } from '../SetterShell';

/** The zones to offer: the usual list, plus the gym's own if it isn't on it. */
export const zoneChoices = (current: string): string[] => (TIMEZONES.includes(current as (typeof TIMEZONES)[number]) ? [...TIMEZONES] : [current, ...TIMEZONES]);

function Form({ slug, start }: { slug: string; start: AdminGymSettings }) {
  const refresh = useRefreshSetter();
  const [s, setS] = useState(start);
  const [saved, setSaved] = useState(start);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const zoneMoved = s.timezone !== saved.timezone;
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
      setNote({ ok: false, text: err instanceof SetterError && err.code === 'invalid' ? 'Check the name and the rotation (1 to 104 weeks).' : 'That didn’t save. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id={formId} onSubmit={submit} className="flex flex-col gap-4 px-4 py-4 lg:max-w-xl lg:px-8">
      <label className={`flex flex-col gap-1.5 ${caption}`}>
        Gym name
        <input className={input} required maxLength={40} value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} />
      </label>
      <label className={`flex flex-col gap-1.5 ${caption}`}>
        Address
        <input className={input} maxLength={200} value={s.address ?? ''} onChange={(e) => setS({ ...s, address: e.target.value })} placeholder="Street, city" />
      </label>
      <label className={`flex flex-col gap-1.5 ${caption}`}>
        Timezone
        <select className={select} value={s.timezone} onChange={(e) => setS({ ...s, timezone: e.target.value })}>
          {zoneChoices(saved.timezone).map((z) => (
            <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </label>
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

export function GymSettingsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const isAdmin = gym.data?.role === 'admin';
  const settings = useGymSettings(slug, isAdmin);
  if (gym.isPending) return <SetterShell title="Gym settings"><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title="Gym settings"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!isAdmin) return <SetterShell gym={shell} title="Gym settings"><Note>Only admins can change the gym’s settings.</Note></SetterShell>;
  if (!settings.data) return <SetterShell gym={shell} title="Gym settings"><Note>{settings.isError ? 'The settings didn’t load. Try again.' : 'Loading…'}</Note></SetterShell>;
  return (
    <SetterShell gym={shell} title="Gym settings">
      <Form slug={slug} start={settings.data} />
    </SetterShell>
  );
}
